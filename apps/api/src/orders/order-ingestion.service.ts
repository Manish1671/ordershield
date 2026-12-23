import { Inject, Injectable, Logger } from "@nestjs/common";
import { requireTenantId } from "@ordershield/db";
import {
  JOBS,
  type OrderIngestResult,
  type ParsedOrderWebhookPayload,
  type ScoreOrderJob,
} from "@ordershield/shared";
import type { Queue } from "bullmq";
import { uniqueViolationTarget } from "../common/prisma-errors";
import { TENANT_PRISMA, type TenantPrisma } from "../prisma/prisma";
import { ORDERS_QUEUE } from "../queue/queue.module";

export interface IngestActor {
  type: "API_KEY" | "USER" | "STORE";
  id: string;
}

/** How long a webhook waits for Redis before leaving the order to the worker's sweeper. */
const ENQUEUE_TIMEOUT_MS = 1000;

/**
 * Turns a validated store payload into Customer + Address + Order + items + an
 * `order.received` event, atomically, then queues the order for scoring.
 *
 * Idempotent on (storeId, externalId): a redelivered webhook returns the existing order and
 * changes nothing, including under concurrent redelivery (the unique index decides the race).
 */
@Injectable()
export class OrderIngestionService {
  private readonly logger = new Logger(OrderIngestionService.name);

  constructor(
    @Inject(TENANT_PRISMA) private readonly db: TenantPrisma,
    @Inject(ORDERS_QUEUE) private readonly ordersQueue: Queue,
  ) {}

  async ingest(
    storeId: string,
    payload: ParsedOrderWebhookPayload,
    actor: IngestActor,
  ): Promise<OrderIngestResult> {
    const existing = await this.findExisting(storeId, payload.externalId);
    if (existing) return { orderId: existing, duplicate: true };

    let orderId: string | undefined;
    for (let attempt = 1; !orderId; attempt++) {
      try {
        orderId = await this.createOrder(storeId, payload, actor);
      } catch (error) {
        const target = uniqueViolationTarget(error);
        // A concurrent delivery of the same order won the race: answer as a redelivery.
        if (target?.includes("externalId")) {
          const winner = await this.findExisting(storeId, payload.externalId);
          if (winner) return { orderId: winner, duplicate: true };
        }
        // Two first orders from one new customer raced on (brandId, phoneE164): the customer
        // exists now, so a retry takes the update path of the upsert.
        if (!target?.includes("phoneE164") || attempt >= 3) throw error;
      }
    }

    await this.enqueueScoring(orderId);
    return { orderId, duplicate: false };
  }

  private async findExisting(storeId: string, externalId: string): Promise<string | null> {
    const row = await this.db.order.findUnique({
      where: { storeId_externalId: { storeId, externalId } },
      select: { id: true },
    });
    return row?.id ?? null;
  }

  private async createOrder(
    storeId: string,
    p: ParsedOrderWebhookPayload,
    actor: IngestActor,
  ): Promise<string> {
    const brandId = requireTenantId();
    return this.db.$transaction(async (tx) => {
      const customer = await tx.customer.upsert({
        where: { brandId_phoneE164: { brandId, phoneE164: p.customer.phone } },
        create: {
          brandId,
          phoneE164: p.customer.phone,
          email: p.customer.email ?? null,
          name: p.customer.name ?? null,
        },
        // Keep the latest contact details the store sent; never blank out what we had.
        update: {
          ...(p.customer.email ? { email: p.customer.email } : {}),
          ...(p.customer.name ? { name: p.customer.name } : {}),
        },
        select: { id: true },
      });
      const a = p.shippingAddress;
      const address = await tx.address.create({
        data: {
          brandId,
          customerId: customer.id,
          name: a.name ?? null,
          line1: a.line1,
          line2: a.line2 ?? null,
          landmark: a.landmark ?? null,
          city: a.city,
          state: a.state,
          pincode: a.pincode,
        },
        select: { id: true },
      });
      const order = await tx.order.create({
        data: {
          brandId,
          storeId,
          customerId: customer.id,
          shippingAddressId: address.id,
          externalId: p.externalId,
          orderNumber: p.orderNumber ?? null,
          amountPaise: p.amountPaise,
          currency: p.currency,
          paymentMethod: p.paymentMethod,
          placedAt: new Date(p.placedAt),
          items: {
            create: p.items.map((i) => ({
              sku: i.sku ?? null,
              name: i.name,
              quantity: i.quantity,
              unitPricePaise: i.unitPricePaise,
            })),
          },
          events: {
            create: {
              type: "order.received",
              actorType: actor.type,
              actorId: actor.id,
              payload: { storeId, externalId: p.externalId },
            },
          },
        },
        select: { id: true },
      });
      return order.id;
    });
  }

  /**
   * Queues scoring. The first scoring of an order has a fixed job id, so a retried ingest cannot
   * queue it twice. If Redis is down the order is still saved (status RECEIVED) and the worker's
   * sweeper picks it up later. The wait is bounded because BullMQ otherwise holds the call until
   * Redis returns, and the store's webhook with it; a late add is harmless (same job id).
   */
  async enqueueScoring(orderId: string, trigger = "order.received"): Promise<void> {
    const job: ScoreOrderJob = { brandId: requireTenantId(), orderId, trigger };
    let timer: NodeJS.Timeout | undefined;
    try {
      const added = this.ordersQueue.add(JOBS.scoreOrder, job, {
        jobId:
          trigger === "order.received"
            ? `score-${orderId}`
            : `score-${orderId}-${trigger}-${Date.now()}`,
      });
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("queue unavailable")), ENQUEUE_TIMEOUT_MS);
      });
      await Promise.race([added, timeout]);
    } catch (error) {
      this.logger.error(`Could not queue scoring for order ${orderId}: ${String(error)}`);
    } finally {
      clearTimeout(timer);
    }
  }
}
