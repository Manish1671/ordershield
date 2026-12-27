import { Inject, Injectable, Logger } from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import type { TenantPrisma } from "@ordershield/db";
import {
  type BrandSettings,
  JOBS,
  parseBrandSettings,
  QUEUES,
  type VerificationChannel,
  type VerificationJob,
} from "@ordershield/shared";
import type { Queue } from "bullmq";
import { WORKER_CONFIG, type WorkerConfig } from "../config";
import { TENANT_PRISMA } from "../db/db.module";
import { MESSAGE_PROVIDERS, type ProviderRegistry } from "../messaging/providers";
import { verificationMessage } from "../messaging/templates";
import { tokenHash, verificationToken, verificationUrl } from "./links";

/** The client inside a tenant-scoped `$transaction` callback. */
export type TenantTransaction = Parameters<Parameters<TenantPrisma["$transaction"]>[0]>[0];

export interface NewVerification {
  orderId: string;
  actionId: string | null;
  channel: VerificationChannel | null;
  requiresAddressFix: boolean;
  prepaidDiscountPaise: number | null;
}

const OPEN = ["PENDING", "SENT"] as const;

/** Job id of a verification's first message; the sweeper looks for it. */
export const sendJobId = (verificationId: string): string => `send-${verificationId}`;

/**
 * Customer verification lifecycle on the worker side: create the request, send the first
 * message, schedule reminders and expiry. The customer's answer is handled by the api's public
 * endpoints. All methods run inside the order's tenant context.
 */
@Injectable()
export class VerificationService {
  private readonly logger = new Logger(VerificationService.name);

  constructor(
    @Inject(TENANT_PRISMA) private readonly db: TenantPrisma,
    @Inject(WORKER_CONFIG) private readonly config: WorkerConfig,
    @Inject(MESSAGE_PROVIDERS) private readonly providers: ProviderRegistry,
    @InjectQueue(QUEUES.messages) private readonly messages: Queue,
  ) {}

  /**
   * Saves the verification. Pass the transaction that moves the order to AWAITING_CUSTOMER, so an
   * order can never wait on a verification that does not exist. Call `schedule` after the commit.
   */
  async create(tx: TenantTransaction, brandId: string, input: NewVerification): Promise<string> {
    const settings = await this.settings(tx);
    const verification = await tx.verification.create({
      data: {
        brandId,
        orderId: input.orderId,
        actionId: input.actionId,
        channel: input.channel ?? settings.verificationChannel,
        // Placeholder until the id exists; replaced right below with the hash of the real token.
        tokenHash: `pending-${input.orderId}-${Date.now()}`,
        requiresAddressFix: input.requiresAddressFix,
        prepaidDiscountPaise: input.prepaidDiscountPaise,
        expiresAt: new Date(Date.now() + settings.expiryHours * 3_600_000),
      },
      select: { id: true },
    });
    const token = verificationToken(this.config.LINK_SIGNING_SECRET, verification.id);
    await tx.verification.update({
      where: { id: verification.id },
      data: { tokenHash: tokenHash(token) },
    });
    return verification.id;
  }

  /**
   * Queues the first message, reminders and expiry, all or none of them. Job ids are fixed, so
   * calling it again only adds what is missing.
   */
  async schedule(verificationId: string): Promise<void> {
    const { brandId, expiresAt } = await this.db.verification.findUniqueOrThrow({
      where: { id: verificationId },
      select: { brandId: true, expiresAt: true },
    });
    const { reminderMinutes } = await this.settings(this.db);
    const untilExpiry = Math.max(0, expiresAt.getTime() - Date.now());
    const data: VerificationJob = { brandId, verificationId };
    await this.messages.addBulk([
      { name: JOBS.sendVerification, data, opts: { jobId: sendJobId(verificationId) } },
      ...reminderMinutes
        .map((minutes, i) => ({
          name: JOBS.sendReminder,
          data,
          opts: { jobId: `reminder-${verificationId}-${i + 1}`, delay: minutes * 60_000 },
        }))
        .filter((job) => job.opts.delay < untilExpiry),
      {
        name: JOBS.expireVerification,
        data,
        opts: { jobId: `expire-${verificationId}`, delay: untilExpiry },
      },
    ]);
  }

  private async settings(db: Pick<TenantTransaction, "brand">): Promise<BrandSettings> {
    const brand = await db.brand.findFirstOrThrow({ select: { settings: true } });
    return parseBrandSettings(brand.settings);
  }

  /** Sends the first message or a reminder, unless the customer already answered. */
  async send(verificationId: string, purpose: "verification" | "reminder"): Promise<string | null> {
    const v = await this.db.verification.findUnique({
      where: { id: verificationId },
      include: {
        order: { include: { customer: true, brand: { select: { name: true } } } },
      },
    });
    if (!v || !OPEN.includes(v.status as (typeof OPEN)[number]) || v.expiresAt <= new Date()) {
      return null; // answered, expired or gone: nothing to send
    }
    const { order } = v;
    const token = verificationToken(this.config.LINK_SIGNING_SECRET, v.id);
    const content = verificationMessage({
      purpose,
      brandName: order.brand.name,
      customerName: order.customer.name,
      orderNumber: order.orderNumber ?? order.externalId,
      amountPaise: order.amountPaise,
      paymentMethod: order.paymentMethod,
      requiresAddressFix: v.requiresAddressFix,
      prepaidDiscountPaise: v.prepaidDiscountPaise,
      link: verificationUrl(this.config.PUBLIC_WEB_URL, token),
      expiresAt: v.expiresAt,
    });
    // Email needs an address; without one, fall back to SMS.
    const channel: VerificationChannel =
      v.channel === "EMAIL" && !order.customer.email ? "SMS" : v.channel;
    const recipient =
      channel === "EMAIL" ? (order.customer.email as string) : order.customer.phoneE164;
    const provider = this.providers[channel];

    const message = await this.db.message.create({
      data: {
        brandId: v.brandId,
        orderId: order.id,
        verificationId: v.id,
        channel,
        recipient,
        purpose,
        subject: content.subject,
        body: content.body,
        provider: provider.name,
      },
      select: { id: true },
    });
    try {
      const { providerMessageId } = await provider.send({
        channel,
        to: recipient,
        subject: content.subject,
        body: content.body,
      });
      const now = new Date();
      await this.db.message.update({
        where: { id: message.id },
        data: { status: "SENT", sentAt: now, providerMessageId },
      });
      await this.db.verification.update({
        where: { id: v.id },
        data: {
          status: "SENT",
          lastSentAt: now,
          ...(purpose === "reminder" ? { remindersSent: { increment: 1 } } : {}),
        },
      });
      await this.db.orderEvent.create({
        data: {
          brandId: v.brandId,
          orderId: order.id,
          type: purpose === "reminder" ? "verification.reminder_sent" : "verification.sent",
          actorType: "SYSTEM",
          payload: {
            verificationId: v.id,
            channel,
            provider: provider.name,
            messageId: message.id,
          },
        },
      });
    } catch (error) {
      await this.db.message.update({
        where: { id: message.id },
        data: { status: "FAILED", error: String(error).slice(0, 500) },
      });
      throw error; // BullMQ retries with backoff
    }
    return message.id;
  }

  /** Expires an unanswered verification and applies the brand's onExpiry policy to the order. */
  async expire(verificationId: string): Promise<boolean> {
    const v = await this.db.verification.findUnique({
      where: { id: verificationId },
      select: { id: true, brandId: true, orderId: true, status: true },
    });
    if (!v || !OPEN.includes(v.status as (typeof OPEN)[number])) return false;
    const { onExpiry } = await this.settings(this.db);
    const orderStatus =
      onExpiry === "CANCEL" ? "CANCELLED" : onExpiry === "APPROVE" ? "APPROVED" : "ON_HOLD";

    await this.db.$transaction(async (tx) => {
      // Only expire if still open (the customer may have answered a moment ago).
      const updated = await tx.verification.updateMany({
        where: { id: v.id, status: { in: [...OPEN] } },
        data: { status: "EXPIRED" },
      });
      if (updated.count === 0) return;
      await tx.order.updateMany({
        where: { id: v.orderId, status: "AWAITING_CUSTOMER" },
        data: { status: orderStatus },
      });
      await tx.orderAction.updateMany({
        where: { orderId: v.orderId, status: { in: ["PENDING", "IN_PROGRESS"] } },
        data: { status: "FAILED", error: "Customer did not respond before the link expired" },
      });
      await tx.orderEvent.create({
        data: {
          brandId: v.brandId,
          orderId: v.orderId,
          type: "verification.expired",
          actorType: "SYSTEM",
          payload: { verificationId: v.id, onExpiry, orderStatus },
        },
      });
    });
    this.logger.log(`Verification ${v.id} expired; order ${v.orderId} -> ${orderStatus}`);
    return true;
  }
}
