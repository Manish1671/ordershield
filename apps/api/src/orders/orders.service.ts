import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "@ordershield/db";
import type {
  OrderListItem,
  OrderListQuery,
  OrderListResponse,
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
      ...(query.q
        ? {
            OR: [
              { orderNumber: { contains: query.q, mode: "insensitive" } },
              { externalId: { contains: query.q, mode: "insensitive" } },
              { customer: { phoneE164: { contains: query.q } } },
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
