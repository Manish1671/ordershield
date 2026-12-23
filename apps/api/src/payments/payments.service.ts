import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { type PrismaClient, runInTenant } from "@ordershield/db";
import type {
  ConfirmPayment,
  PaymentIntentView,
  PublicVerificationView,
} from "@ordershield/shared";
import { SYSTEM_PRISMA, TENANT_PRISMA, type TenantPrisma } from "../prisma/prisma";
import { PublicVerificationService } from "../public/public-verification.service";
import { MockPaymentProvider, PAYMENT_PROVIDER, type PaymentProvider } from "./payment-provider";
import { paymentsCompleted } from "../observability/metrics";

/**
 * The COD -> prepaid nudge: a customer with a prepaid offer pays the discounted amount online.
 * A payment is confirmed either by the checkout's signed callback or by the provider's webhook,
 * whichever arrives first; marking it paid is idempotent.
 */
@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    @Inject(SYSTEM_PRISMA) private readonly system: PrismaClient,
    @Inject(TENANT_PRISMA) private readonly db: TenantPrisma,
    @Inject(PAYMENT_PROVIDER) private readonly provider: PaymentProvider,
    @Inject(PublicVerificationService) private readonly verifications: PublicVerificationService,
  ) {}

  /** Creates (or reuses) a provider order for the discounted amount. */
  async start(token: string): Promise<PaymentIntentView> {
    return this.verifications.withOpenVerification(token, async (loc) => {
      if (loc.requiresAddressFix) {
        throw new ConflictException("Please complete your address before paying");
      }
      const v = await this.db.verification.findUniqueOrThrow({
        where: { id: loc.id },
        include: { order: { include: { brand: { select: { name: true } } } } },
      });
      const { order } = v;
      if (order.paymentMethod !== "COD" || v.prepaidDiscountPaise === null) {
        throw new BadRequestException("No online payment offer for this order");
      }
      const discountPaise = v.prepaidDiscountPaise;
      const amountPaise = order.amountPaise - discountPaise;
      const view = (providerOrderId: string): PaymentIntentView => ({
        provider: this.provider.name,
        keyId: this.provider.publicKey,
        providerOrderId,
        amountPaise,
        discountPaise,
        currency: "INR",
        brandName: order.brand.name,
        orderNumber: order.orderNumber ?? order.externalId,
      });

      const existing = await this.db.payment.findFirst({
        where: {
          verificationId: v.id,
          status: "CREATED",
          provider: this.provider.name,
          amountPaise,
        },
        orderBy: { createdAt: "desc" },
      });
      if (existing) return view(existing.providerOrderId);

      const { providerOrderId } = await this.provider.createOrder({
        amountPaise,
        receipt: `os_${order.id}`,
        notes: { orderId: order.id, orderNumber: order.orderNumber ?? order.externalId },
      });
      await this.db.payment.create({
        data: {
          brandId: v.brandId,
          orderId: order.id,
          verificationId: v.id,
          provider: this.provider.name,
          providerOrderId,
          amountPaise,
          discountPaise,
        },
      });
      await this.db.orderEvent.create({
        data: {
          brandId: v.brandId,
          orderId: order.id,
          type: "payment.started",
          actorType: "CUSTOMER",
          payload: { provider: this.provider.name, providerOrderId, amountPaise, discountPaise },
        },
      });
      return view(providerOrderId);
    });
  }

  /** The checkout's success callback: verify the signature, then mark paid. */
  async confirm(token: string, body: ConfirmPayment): Promise<PublicVerificationView> {
    const ok = this.provider.verifyCheckout(
      body.providerOrderId,
      body.providerPaymentId,
      body.signature,
    );
    if (!ok) throw new BadRequestException("Payment signature is invalid");
    await this.assertBelongsToToken(token, body.providerOrderId);
    await this.markPaid(body.providerOrderId, body.providerPaymentId, "checkout");
    return this.verifications.view(token);
  }

  /** Mock checkout (development only): completes or fails a mock payment. */
  async completeMock(
    token: string,
    providerOrderId: string,
    outcome: "success" | "failure",
  ): Promise<PublicVerificationView> {
    if (!(this.provider instanceof MockPaymentProvider)) throw new NotFoundException();
    await this.assertBelongsToToken(token, providerOrderId);
    if (outcome === "failure") {
      await this.markFailed(providerOrderId, "Mock payment declined");
      return this.verifications.view(token);
    }
    const providerPaymentId = `pay_mock_${Date.now()}`;
    return this.confirm(token, {
      providerOrderId,
      providerPaymentId,
      signature: this.provider.sign(providerOrderId, providerPaymentId),
    });
  }

  /** Razorpay webhook: payment.captured / order.paid mark paid; payment.failed records it. */
  async handleWebhook(rawBody: Buffer | undefined, signature: string | undefined): Promise<void> {
    if (!rawBody || !this.provider.verifyWebhook(rawBody, signature)) {
      throw new BadRequestException("Invalid webhook signature");
    }
    const event = JSON.parse(rawBody.toString("utf8")) as {
      event?: string;
      payload?: {
        payment?: { entity?: { id?: string; order_id?: string; error_description?: string } };
      };
    };
    const payment = event.payload?.payment?.entity;
    if (!payment?.order_id || !payment.id) return;
    if (event.event === "payment.captured" || event.event === "order.paid") {
      await this.markPaid(payment.order_id, payment.id, "webhook");
    } else if (event.event === "payment.failed") {
      await this.markFailed(payment.order_id, payment.error_description ?? "Payment failed");
    }
  }

  private async assertBelongsToToken(token: string, providerOrderId: string): Promise<void> {
    await this.verifications
      .withOpenVerification(token, async (loc) => {
        const payment = await this.db.payment.findUnique({ where: { providerOrderId } });
        if (!payment || payment.verificationId !== loc.id)
          throw new NotFoundException("Payment not found");
      })
      .catch(async (error: unknown) => {
        // A second confirm for an already-paid order is fine (idempotent); anything else is not.
        const paid = await this.system.payment.findUnique({ where: { providerOrderId } });
        if (paid?.status !== "PAID") throw error;
      });
  }

  /** Idempotent: the first caller (checkout or webhook) records the payment; others no-op. */
  async markPaid(
    providerOrderId: string,
    providerPaymentId: string,
    via: string,
  ): Promise<boolean> {
    const found = await this.system.payment.findUnique({
      where: { providerOrderId },
      select: { id: true, brandId: true },
    });
    if (!found) {
      this.logger.warn(`Payment for unknown provider order ${providerOrderId}`);
      return false;
    }
    const paid = await runInTenant(found.brandId, () =>
      this.db.$transaction(async (tx) => {
        const updated = await tx.payment.updateMany({
          where: { id: found.id, status: { not: "PAID" } },
          data: { status: "PAID", providerPaymentId, paidAt: new Date() },
        });
        if (updated.count === 0) return false;
        const payment = await tx.payment.findUniqueOrThrow({ where: { id: found.id } });
        await tx.order.update({
          where: { id: payment.orderId },
          data: { paymentMethod: "PREPAID", status: "CONFIRMED" },
        });
        if (payment.verificationId) {
          await tx.verification.updateMany({
            where: { id: payment.verificationId, status: { in: ["PENDING", "SENT", "EXPIRED"] } },
            data: { status: "CONFIRMED", respondedAt: new Date() },
          });
        }
        await tx.orderAction.updateMany({
          where: {
            orderId: payment.orderId,
            status: { in: ["IN_PROGRESS", "SKIPPED", "FAILED"] },
            type: "OFFER_PREPAID",
          },
          data: { status: "COMPLETED", executedAt: new Date(), error: null },
        });
        await tx.orderAction.updateMany({
          where: { orderId: payment.orderId, status: "IN_PROGRESS" },
          data: { status: "COMPLETED", executedAt: new Date() },
        });
        await tx.orderEvent.create({
          data: {
            brandId: payment.brandId,
            orderId: payment.orderId,
            type: "payment.captured",
            actorType: via === "webhook" ? "SYSTEM" : "CUSTOMER",
            payload: {
              provider: payment.provider,
              providerOrderId,
              providerPaymentId,
              amountPaise: payment.amountPaise,
              discountPaise: payment.discountPaise,
              via,
            },
          },
        });
        return true;
      }),
    );
    if (paid) paymentsCompleted.inc({ status: "PAID", provider: this.provider.name });
    return paid;
  }

  private async markFailed(providerOrderId: string, reason: string): Promise<void> {
    const found = await this.system.payment.findUnique({ where: { providerOrderId } });
    if (!found || found.status !== "CREATED") return;
    await runInTenant(found.brandId, async () => {
      await this.db.payment.update({ where: { id: found.id }, data: { status: "FAILED" } });
      paymentsCompleted.inc({ status: "FAILED", provider: this.provider.name });
      await this.db.orderEvent.create({
        data: {
          brandId: found.brandId,
          orderId: found.orderId,
          type: "payment.failed",
          actorType: "SYSTEM",
          payload: { providerOrderId, reason },
        },
      });
    });
  }
}
