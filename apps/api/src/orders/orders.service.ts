import { ConflictException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "@ordershield/db";
import type {
  OrderListItem,
  OrderListQuery,
  OrderListResponse,
  ReviewOrder,
  RiskBand,
} from "@ordershield/shared";
import { TENANT_PRISMA, type TenantPrisma } from "../prisma/prisma";

const listInclude = {
  customer: { select: { id: true, name: true, phoneE164: true } },
  shippingAddress: { select: { city: true, pincode: true } },
  outcome: { select: { status: true } },
} as const;

type ListRow = Prisma.OrderGetPayload<{ include: typeof listInclude }>;

/** Read side of orders for the dashboard. Everything goes through the tenant-scoped client. */
@Injectable()
export class OrdersService {
  constructor(@Inject(TENANT_PRISMA) private readonly db: TenantPrisma) {}

  async list(query: OrderListQuery): Promise<OrderListResponse> {
    const where: Prisma.OrderWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.paymentMethod ? { paymentMethod: query.paymentMethod } : {}),
      ...(query.riskBand ? { riskBand: query.riskBand } : {}),
      ...(query.storeId ? { storeId: query.storeId } : {}),
      ...(query.state
        ? { shippingAddress: { state: { equals: query.state, mode: "insensitive" } } }
        : {}),
      ...(query.q
        ? {
            OR: [
              { orderNumber: { contains: query.q, mode: "insensitive" } },
              { externalId: { contains: query.q, mode: "insensitive" } },
              { customer: { phoneE164: { contains: query.q } } },
              { customer: { name: { contains: query.q, mode: "insensitive" } } },
            ],
          }
        : {}),
    };
    // Keyset pagination on (createdAt desc, id desc): stable while new orders arrive.
    const rows = await this.db.order.findMany({
      where,
      include: listInclude,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    });
    const page = rows.slice(0, query.limit);
    return {
      items: page.map(toListItem),
      nextCursor: rows.length > query.limit ? (page.at(-1)?.id ?? null) : null,
    };
  }

  async detail(id: string) {
    const order = await this.db.order.findUnique({
      where: { id },
      include: {
        store: { select: { id: true, name: true, platform: true } },
        customer: { select: { id: true, name: true, email: true, phoneE164: true } },
        shippingAddress: true,
        items: true,
        riskAssessments: { orderBy: { createdAt: "desc" } },
        actions: { orderBy: { createdAt: "asc" } },
        verifications: {
          orderBy: { createdAt: "asc" },
          omit: { tokenHash: true },
        },
        events: { orderBy: { createdAt: "asc" } },
        outcome: true,
        payments: { orderBy: { createdAt: "asc" } },
      },
    });
    if (!order) throw new NotFoundException("Order not found");
    const history = await this.db.order.groupBy({
      by: ["status"],
      where: { customerId: order.customerId, id: { not: order.id } },
      _count: { _all: true },
    });
    const outcomes = await this.db.outcome.groupBy({
      by: ["status"],
      where: { order: { customerId: order.customerId }, orderId: { not: order.id } },
      _count: { _all: true },
    });
    return {
      ...order,
      customerHistory: {
        otherOrders: history.reduce((n, h) => n + h._count._all, 0),
        outcomes: Object.fromEntries(outcomes.map((o) => [o.status, o._count._all])),
      },
    };
  }

  /**
   * A merchant releases or cancels an order that is on hold or still waiting on the customer.
   * Any open verification link stops working, so the customer cannot overturn the decision.
   */
  async review(id: string, actor: { userId: string; brandId: string }, input: ReviewOrder) {
    const approve = input.decision === "APPROVE";
    const now = new Date();
    await this.db.$transaction(async (tx) => {
      const updated = await tx.order.updateMany({
        where: { id, status: { in: ["ON_HOLD", "AWAITING_CUSTOMER"] } },
        data: { status: approve ? "CONFIRMED" : "CANCELLED" },
      });
      if (updated.count === 0) {
        const exists = await tx.order.count({ where: { id } });
        if (!exists) throw new NotFoundException("Order not found");
        throw new ConflictException("Only orders on hold or awaiting the customer can be reviewed");
      }
      await tx.verification.updateMany({
        where: { orderId: id, status: { in: ["PENDING", "SENT"] } },
        data: { status: "EXPIRED" },
      });
      await tx.orderAction.updateMany({
        where: {
          orderId: id,
          status: { in: ["PENDING", "IN_PROGRESS"] },
          type: { in: ["HOLD", "FLAG"] },
        },
        data: { status: "COMPLETED", executedAt: now },
      });
      await tx.orderAction.updateMany({
        where: { orderId: id, status: { in: ["PENDING", "IN_PROGRESS"] } },
        data: { status: "SKIPPED", error: "Merchant reviewed the order" },
      });
      await tx.orderEvent.create({
        data: {
          brandId: actor.brandId,
          orderId: id,
          type: approve ? "merchant.approved" : "merchant.cancelled",
          actorType: "USER",
          actorId: actor.userId,
          payload: { note: input.note ?? null },
        },
      });
    });
    return this.detail(id);
  }
}

function toListItem(row: ListRow): OrderListItem {
  return {
    id: row.id,
    externalId: row.externalId,
    orderNumber: row.orderNumber,
    amountPaise: row.amountPaise,
    paymentMethod: row.paymentMethod,
    status: row.status,
    placedAt: row.placedAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    customer: row.customer,
    city: row.shippingAddress.city,
    pincode: row.shippingAddress.pincode,
    risk:
      row.riskScore !== null && row.riskBand !== null
        ? { score: row.riskScore, band: row.riskBand as RiskBand }
        : null,
    outcome: row.outcome?.status ?? null,
  };
}
