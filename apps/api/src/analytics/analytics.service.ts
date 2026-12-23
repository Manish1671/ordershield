import { Inject, Injectable } from "@nestjs/common";
import {
  type AnalyticsOverview,
  type DailyPoint,
  type FlowRoute,
  istDay,
  ORDER_STATUSES,
  type OrderStatus,
  parseBrandSettings,
  type PincodeHeatmap,
  type PincodeRegion,
  ratio,
} from "@ordershield/shared";
import { TENANT_PRISMA, type TenantPrisma } from "../prisma/prisma";

const DAY_MS = 86_400_000;

/**
 * Brand analytics over a rolling window. Orders in the window are aggregated in memory, which is
 * fine for the volumes a single brand sees per window; move to SQL rollups if that changes.
 * Every number here is counted from stored rows; nothing is estimated except `savings`, which
 * needs the brand's own RTO cost.
 */
@Injectable()
export class AnalyticsService {
  constructor(@Inject(TENANT_PRISMA) private readonly db: TenantPrisma) {}

  private range(days: number) {
    const to = new Date();
    const from = new Date(to.getTime() - days * DAY_MS);
    return { from, to, days };
  }

  private windowOrders(from: Date) {
    return this.db.order.findMany({
      where: { placedAt: { gte: from } },
      select: {
        amountPaise: true,
        paymentMethod: true,
        status: true,
        riskBand: true,
        riskScore: true,
        placedAt: true,
        shippingAddress: { select: { state: true, pincode: true } },
        outcome: { select: { status: true } },
        // Only whether there is one: did a rule hold the order, was the customer asked.
        actions: { where: { type: "HOLD" }, select: { id: true }, take: 1 },
        verifications: { where: { status: { not: "PENDING" } }, select: { id: true }, take: 1 },
      },
    });
  }

  async overview(days: number): Promise<AnalyticsOverview> {
    const { from, to } = this.range(days);
    const [orders, verifications, offered, paid, brand] = await Promise.all([
      this.windowOrders(from),
      this.db.verification.groupBy({
        by: ["status"],
        where: { createdAt: { gte: from } },
        _count: { _all: true },
      }),
      this.db.verification.count({
        where: { createdAt: { gte: from }, prepaidDiscountPaise: { not: null } },
      }),
      this.db.payment.aggregate({
        where: { status: "PAID", paidAt: { gte: from } },
        _count: { _all: true },
        _sum: { amountPaise: true, discountPaise: true },
      }),
      this.db.brand.findFirstOrThrow({ select: { settings: true } }),
    ]);

    const statuses = Object.fromEntries(ORDER_STATUSES.map((s) => [s, 0])) as Record<
      OrderStatus,
      number
    >;
    const riskBands = { LOW: 0, MEDIUM: 0, HIGH: 0, UNSCORED: 0 };
    const daily = new Map<string, DailyPoint>();
    for (let t = from.getTime(); t <= to.getTime() + DAY_MS; t += DAY_MS) {
      const date = istDay(new Date(t));
      if (date <= istDay(to))
        daily.set(date, { date, total: 0, cod: 0, low: 0, medium: 0, high: 0 });
    }
    const flow = new Map<string, FlowRoute>();
    let cod = 0;
    let amountPaise = 0;
    let codAmountPaise = 0;
    let delivered = 0;
    let rto = 0;
    let cancelledOutcome = 0;
    let codDelivered = 0;
    let codRto = 0;
    let riskyCancelledBeforeShip = 0;

    for (const o of orders) {
      statuses[o.status] += 1;
      riskBands[o.riskBand ?? "UNSCORED"] += 1;
      amountPaise += o.amountPaise;
      const isCod = o.paymentMethod === "COD";
      if (isCod) {
        cod += 1;
        codAmountPaise += o.amountPaise;
      }
      const day = daily.get(istDay(o.placedAt));
      if (day) {
        day.total += 1;
        if (isCod) day.cod += 1;
        if (o.riskBand === "LOW") day.low += 1;
        if (o.riskBand === "MEDIUM") day.medium += 1;
        if (o.riskBand === "HIGH") day.high += 1;
      }
      const outcome = o.outcome?.status;
      const route = {
        band: o.riskBand ?? ("UNSCORED" as const),
        step: o.actions.length ? "HELD" : o.verifications.length ? "ASKED" : "CLEARED",
        result:
          outcome === "DELIVERED" || outcome === "RTO"
            ? outcome
            : o.status === "CANCELLED" || outcome === "CANCELLED"
              ? "CANCELLED"
              : "OPEN",
      } satisfies Omit<FlowRoute, "orders">;
      const key = Object.values(route).join();
      flow.set(key, { ...route, orders: (flow.get(key)?.orders ?? 0) + 1 });
      if (outcome === "DELIVERED") {
        delivered += 1;
        if (isCod) codDelivered += 1;
      } else if (outcome === "RTO") {
        rto += 1;
        if (isCod) codRto += 1;
      } else if (outcome === "CANCELLED") {
        cancelledOutcome += 1;
      }
      if (
        o.status === "CANCELLED" &&
        isCod &&
        (o.riskBand === "MEDIUM" || o.riskBand === "HIGH") &&
        outcome !== "DELIVERED" &&
        outcome !== "RTO"
      ) {
        riskyCancelledBeforeShip += 1;
      }
    }

    const v = Object.fromEntries(verifications.map((g) => [g.status, g._count._all]));
    const n = (k: string) => (v[k] as number | undefined) ?? 0;
    const sent = verifications.reduce((sum, g) => sum + g._count._all, 0) - n("PENDING");
    const answered = n("CONFIRMED") + n("ADDRESS_UPDATED") + n("CANCELLED");
    const { rtoCostRupees } = parseBrandSettings(brand.settings);

    return {
      range: { from: from.toISOString(), to: to.toISOString(), days },
      orders: {
        total: orders.length,
        cod,
        prepaid: orders.length - cod,
        amountPaise,
        codAmountPaise,
      },
      riskBands,
      statuses,
      verification: {
        sent,
        confirmed: n("CONFIRMED"),
        addressUpdated: n("ADDRESS_UPDATED"),
        cancelled: n("CANCELLED"),
        expired: n("EXPIRED"),
        open: n("SENT"),
        responseRate: ratio(answered, sent),
      },
      prepaid: {
        offered,
        converted: paid._count._all,
        conversionRate: ratio(paid._count._all, offered),
        collectedPaise: paid._sum.amountPaise ?? 0,
        discountPaise: paid._sum.discountPaise ?? 0,
      },
      outcomes: {
        delivered,
        rto,
        cancelled: cancelledOutcome,
        rtoRate: ratio(rto, delivered + rto),
        codRtoRate: ratio(codRto, codDelivered + codRto),
      },
      savings: {
        rtoCostRupees,
        riskyCancelledBeforeShip,
        estimatedPaise:
          rtoCostRupees === null ? null : riskyCancelledBeforeShip * rtoCostRupees * 100,
        formula:
          "Risky (medium/high) COD orders cancelled before shipping × your RTO cost per order",
      },
      flow: [...flow.values()],
      daily: [...daily.values()],
    };
  }

  async pincodes(days: number): Promise<PincodeHeatmap> {
    const { from, to } = this.range(days);
    const orders = await this.windowOrders(from);
    const regions = new Map<string, PincodeRegion & { scoreSum: number; scored: number }>();
    for (const o of orders) {
      const prefix = o.shippingAddress.pincode.slice(0, 3);
      let r = regions.get(prefix);
      if (!r) {
        r = {
          prefix,
          state: o.shippingAddress.state,
          orders: 0,
          cod: 0,
          highRisk: 0,
          avgScore: null,
          delivered: 0,
          rto: 0,
          rtoRate: null,
          scoreSum: 0,
          scored: 0,
        };
        regions.set(prefix, r);
      }
      r.orders += 1;
      if (o.paymentMethod === "COD") r.cod += 1;
      if (o.riskBand === "HIGH") r.highRisk += 1;
      if (o.riskScore !== null) {
        r.scoreSum += o.riskScore;
        r.scored += 1;
      }
      if (o.outcome?.status === "DELIVERED") r.delivered += 1;
      if (o.outcome?.status === "RTO") r.rto += 1;
    }
    return {
      range: { from: from.toISOString(), to: to.toISOString(), days },
      regions: [...regions.values()]
        .map(({ scoreSum, scored, ...r }) => ({
          ...r,
          avgScore: scored > 0 ? Math.round(scoreSum / scored) : null,
          rtoRate: ratio(r.rto, r.delivered + r.rto),
        }))
        .sort((a, b) => b.orders - a.orders || a.prefix.localeCompare(b.prefix)),
    };
  }
}
