import { ConflictException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "@ordershield/db";
import type {
  OutcomeResult,
  ReadyToShipQuery,
  ReadyToShipResponse,
  RecordOutcome,
} from "@ordershield/shared";
import { outcomesRecorded } from "../observability/metrics";
import { TENANT_PRISMA, type TenantPrisma } from "../prisma/prisma";

type Actor = { type: "USER" | "API_KEY"; id: string };

/** Statuses of orders that were cleared to ship, so a delivery outcome can follow. */
const SHIPPABLE = ["APPROVED", "CONFIRMED"] as const;

/**
 * Delivery outcomes (delivered / RTO). They are the labels for analytics (RTO rate) and for the
 * ML model, and they feed back into scoring through customer and PIN-code history.
 */
@Injectable()
export class OutcomesService {
  constructor(@Inject(TENANT_PRISMA) private readonly db: TenantPrisma) {}

  async record(
    where: Prisma.OrderWhereInput,
    input: RecordOutcome,
    actor: Actor,
    brandId: string,
  ): Promise<OutcomeResult> {
    return this.db.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where,
        select: { id: true, status: true, outcome: { select: { status: true } } },
      });
      if (!order) throw new NotFoundException("Order not found");
      if (!(SHIPPABLE as readonly string[]).includes(order.status)) {
        throw new ConflictException(
          `Order is ${order.status.toLowerCase()}; only approved or confirmed orders ship`,
        );
      }
      const previous = order.outcome?.status ?? null;
      if (previous === input.status) {
        return { orderId: order.id, status: input.status, changed: false };
      }
      const occurredAt = input.occurredAt ? new Date(input.occurredAt) : new Date();
      const data = {
        status: input.status,
        reason: input.reason ?? null,
        source: actor.type === "USER" ? "merchant" : "integration",
        occurredAt,
      };
      await tx.outcome.upsert({
        where: { orderId_brandId: { orderId: order.id, brandId } },
        create: { brandId, orderId: order.id, ...data },
        update: data,
      });
      await tx.orderEvent.create({
        data: {
          brandId,
          orderId: order.id,
          type: previous ? "outcome.corrected" : "outcome.recorded",
          actorType: actor.type,
          actorId: actor.id,
          payload: { status: input.status, previous, reason: input.reason ?? null },
        },
      });
      outcomesRecorded.inc({ status: input.status, source: data.source });
      return { orderId: order.id, status: input.status, changed: true };
    });
  }

  /** Orders cleared to ship without an outcome, oldest first (a fulfilment/courier pull). */
  async readyToShip(query: ReadyToShipQuery): Promise<ReadyToShipResponse> {
    const rows = await this.db.order.findMany({
      where: {
        status: { in: [...SHIPPABLE] },
        outcome: { is: null },
        ...(query.cursor ? { id: { gt: query.cursor } } : {}),
      },
      orderBy: { id: "asc" },
      take: query.limit + 1,
      select: {
        id: true,
        storeId: true,
        externalId: true,
        status: true,
        paymentMethod: true,
        amountPaise: true,
        placedAt: true,
        shippingAddress: { select: { pincode: true } },
        _count: { select: { events: { where: { type: "address.updated" } } } },
      },
    });
    const page = rows.slice(0, query.limit);
    return {
      items: page.map((o) => ({
        id: o.id,
        storeId: o.storeId,
        externalId: o.externalId,
        status: o.status,
        paymentMethod: o.paymentMethod,
        amountPaise: o.amountPaise,
        placedAt: o.placedAt.toISOString(),
        pincode: o.shippingAddress.pincode,
        addressUpdated: o._count.events > 0,
      })),
      nextCursor: rows.length > query.limit ? (page.at(-1)?.id ?? null) : null,
    };
  }
}
