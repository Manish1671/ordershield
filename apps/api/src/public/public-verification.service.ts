import {
  ConflictException,
  GoneException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { type PrismaClient, runInTenant } from "@ordershield/db";
import type { AddressInput, PublicVerificationView } from "@ordershield/shared";
import { sha256 } from "../common/crypto";
import { OrderIngestionService } from "../orders/order-ingestion.service";
import { SYSTEM_PRISMA, TENANT_PRISMA, type TenantPrisma } from "../prisma/prisma";
import { API_RISK_CLIENT, type AddressQualityClient } from "./risk.client";

const OPEN = ["PENDING", "SENT"] as const;
type OpenStatus = (typeof OPEN)[number];

interface Located {
  id: string;
  brandId: string;
  orderId: string;
}

/**
 * The customer's side of a verification, reached through the link in their message. The link
 * token is the only credential: it is looked up by its SHA-256 (system client, before any tenant
 * is known), and everything after runs inside that verification's brand.
 */
@Injectable()
export class PublicVerificationService {
  constructor(
    @Inject(SYSTEM_PRISMA) private readonly system: PrismaClient,
    @Inject(TENANT_PRISMA) private readonly db: TenantPrisma,
    @Inject(API_RISK_CLIENT) private readonly risk: AddressQualityClient,
    @Inject(OrderIngestionService) private readonly ingestion: OrderIngestionService,
  ) {}

  private async locate(token: string): Promise<Located> {
    if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) throw new NotFoundException("Link not found");
    const v = await this.system.verification.findUnique({
      where: { tokenHash: sha256(token) },
      select: { id: true, brandId: true, orderId: true },
    });
    if (!v) throw new NotFoundException("Link not found");
    return v;
  }

  async view(token: string): Promise<PublicVerificationView> {
    const loc = await this.locate(token);
    return runInTenant(loc.brandId, async () => {
      const v = await this.db.verification.findUniqueOrThrow({
        where: { id: loc.id },
        include: {
          order: {
            include: {
              brand: { select: { name: true } },
              items: { select: { name: true, quantity: true, unitPricePaise: true } },
              shippingAddress: true,
              payments: { where: { status: "PAID" }, select: { amountPaise: true }, take: 1 },
            },
          },
        },
      });
      const a = v.order.shippingAddress;
      const address: AddressInput = {
        name: a.name ?? undefined,
        line1: a.line1,
        line2: a.line2 ?? undefined,
        landmark: a.landmark ?? undefined,
        city: a.city,
        state: a.state,
        pincode: a.pincode,
      };
      const open = OPEN.includes(v.status as OpenStatus) && v.expiresAt > new Date();
      const quality = open && v.requiresAddressFix ? await this.risk.addressQuality(address) : null;
      return {
        status:
          v.order.payments.length > 0
            ? "PAID"
            : open
              ? "OPEN"
              : v.status === "PENDING" || v.status === "SENT" || v.status === "FAILED"
                ? "EXPIRED"
                : (v.status as PublicVerificationView["status"]),
        brandName: v.order.brand.name,
        orderNumber: v.order.orderNumber ?? v.order.externalId,
        amountPaise: v.order.amountPaise,
        paymentMethod: v.order.paymentMethod,
        placedAt: v.order.placedAt.toISOString(),
        items: v.order.items,
        address,
        requiresAddressFix: v.requiresAddressFix,
        addressIssues: (quality?.issues ?? []).map(({ code, message, suggestion }) => ({
          code,
          message,
          suggestion,
        })),
        prepaidDiscountPaise: v.order.paymentMethod === "COD" ? v.prepaidDiscountPaise : null,
        paidPaise: v.order.payments[0]?.amountPaise ?? null,
        expiresAt: v.expiresAt.toISOString(),
      };
    });
  }

  /** Runs `fn` on an open verification (in its tenant), or explains why it cannot be answered. */
  async withOpenVerification<T>(
    token: string,
    fn: (loc: Located & { requiresAddressFix: boolean }) => Promise<T>,
  ): Promise<T> {
    const loc = await this.locate(token);
    return runInTenant(loc.brandId, async () => {
      const v = await this.db.verification.findUniqueOrThrow({
        where: { id: loc.id },
        select: { status: true, expiresAt: true, requiresAddressFix: true },
      });
      if (!OPEN.includes(v.status as OpenStatus)) {
        if (v.status === "EXPIRED") throw new GoneException("This link has expired");
        throw new ConflictException("This order was already answered");
      }
      if (v.expiresAt <= new Date()) throw new GoneException("This link has expired");
      return fn({ ...loc, requiresAddressFix: v.requiresAddressFix });
    });
  }

  async confirm(token: string): Promise<PublicVerificationView> {
    await this.withOpenVerification(token, async (loc) => {
      if (loc.requiresAddressFix) {
        throw new ConflictException("Please complete your address before confirming");
      }
      await this.close(loc, "CONFIRMED", "CONFIRMED", "verification.confirmed", {});
    });
    return this.view(token);
  }

  async cancel(token: string, reason?: string): Promise<PublicVerificationView> {
    await this.withOpenVerification(token, (loc) =>
      this.close(loc, "CANCELLED", "CANCELLED", "verification.cancelled", {
        reason: reason ?? null,
      }),
    );
    return this.view(token);
  }

  /**
   * Saves a corrected address (a new Address row; the old one stays in history). Normally that
   * also confirms the order; when a pay-online offer is open the link stays open so the customer
   * can still choose between cash on delivery and paying online.
   */
  async updateAddress(token: string, input: AddressInput): Promise<PublicVerificationView> {
    await this.withOpenVerification(token, async (loc) => {
      const order = await this.db.order.findUniqueOrThrow({
        where: { id: loc.orderId },
        select: { customerId: true, shippingAddressId: true, paymentMethod: true },
      });
      const { prepaidDiscountPaise } = await this.db.verification.findUniqueOrThrow({
        where: { id: loc.id },
        select: { prepaidDiscountPaise: true },
      });
      const keepOpen = prepaidDiscountPaise !== null && order.paymentMethod === "COD";
      await this.db.$transaction(async (tx) => {
        const address = await tx.address.create({
          data: {
            brandId: loc.brandId,
            customerId: order.customerId,
            name: input.name ?? null,
            line1: input.line1,
            line2: input.line2 ?? null,
            landmark: input.landmark ?? null,
            city: input.city,
            state: input.state,
            pincode: input.pincode,
          },
          select: { id: true },
        });
        await tx.order.update({
          where: { id: loc.orderId },
          data: { shippingAddressId: address.id },
        });
        await tx.orderEvent.create({
          data: {
            brandId: loc.brandId,
            orderId: loc.orderId,
            type: "address.updated",
            actorType: "CUSTOMER",
            payload: { previousAddressId: order.shippingAddressId, addressId: address.id },
          },
        });
        if (keepOpen) {
          await tx.verification.update({
            where: { id: loc.id },
            data: { requiresAddressFix: false },
          });
          await tx.orderAction.updateMany({
            where: { orderId: loc.orderId, status: "IN_PROGRESS", type: "REQUEST_ADDRESS_FIX" },
            data: { status: "COMPLETED", executedAt: new Date() },
          });
        }
      });
      if (!keepOpen) {
        await this.close(loc, "ADDRESS_UPDATED", "CONFIRMED", "verification.address_updated", {});
      }
      await this.ingestion.enqueueScoring(loc.orderId, "address.updated");
    });
    return this.view(token);
  }

  /** Records the customer's answer atomically; loses gracefully to a concurrent answer/expiry. */
  private async close(
    loc: Located,
    verificationStatus: "CONFIRMED" | "CANCELLED" | "ADDRESS_UPDATED",
    orderStatus: "CONFIRMED" | "CANCELLED",
    eventType: string,
    payload: Record<string, unknown>,
  ): Promise<void> {
    await this.db.$transaction(async (tx) => {
      const updated = await tx.verification.updateMany({
        where: { id: loc.id, status: { in: [...OPEN] } },
        data: { status: verificationStatus, respondedAt: new Date() },
      });
      if (updated.count === 0) throw new ConflictException("This order was already answered");
      await tx.order.updateMany({
        where: { id: loc.orderId, status: "AWAITING_CUSTOMER" },
        data: { status: orderStatus },
      });
      // Verification and address-fix actions are done; a prepaid offer that was not taken up is not.
      await tx.orderAction.updateMany({
        where: {
          orderId: loc.orderId,
          status: "IN_PROGRESS",
          type: { in: ["REQUIRE_VERIFICATION", "REQUEST_ADDRESS_FIX"] },
        },
        data: { status: "COMPLETED", executedAt: new Date() },
      });
      await tx.orderAction.updateMany({
        where: { orderId: loc.orderId, status: "IN_PROGRESS", type: "OFFER_PREPAID" },
        data: {
          status: "SKIPPED",
          error:
            orderStatus === "CANCELLED"
              ? "Order cancelled by customer"
              : "Customer kept cash on delivery",
        },
      });
      await tx.orderEvent.create({
        data: {
          brandId: loc.brandId,
          orderId: loc.orderId,
          type: eventType,
          actorType: "CUSTOMER",
          payload: { verificationId: loc.id, ...payload },
        },
      });
    });
  }
}
