import { Inject, Injectable, Logger } from "@nestjs/common";
import type { Prisma, TenantPrisma } from "@ordershield/db";
import type { OutcomeCounts, RiskScoreRequest, RiskScoreResponse } from "@ordershield/shared";
import { TENANT_PRISMA } from "../db/db.module";
import { RISK_CLIENT, type RiskClient } from "../risk/risk.client";

export interface ScoredOrder {
  orderId: string;
  assessmentId: string;
  risk: RiskScoreResponse;
}

function counts(rows: { status: string; _count: { _all: number } }[]): OutcomeCounts & {
  cancelled: number;
} {
  const by = Object.fromEntries(rows.map((r) => [r.status, r._count._all]));
  return { delivered: by.DELIVERED ?? 0, rto: by.RTO ?? 0, cancelled: by.CANCELLED ?? 0 };
}

/**
 * Builds the risk request for an order from the brand's own history, calls the risk service and
 * records the result. Must run inside the order's tenant context.
 */
@Injectable()
export class ScoringService {
  private readonly logger = new Logger(ScoringService.name);

  constructor(
    @Inject(TENANT_PRISMA) private readonly db: TenantPrisma,
    @Inject(RISK_CLIENT) private readonly risk: RiskClient,
  ) {}

  async buildRequest(orderId: string): Promise<RiskScoreRequest | null> {
    const order = await this.db.order.findUnique({
      where: { id: orderId },
      include: { customer: true, shippingAddress: true, _count: { select: { items: true } } },
    });
    if (!order) return null;
    const notThis: Prisma.OrderWhereInput = { id: { not: order.id } };

    const [priorOrders, priorCancelledOrders, customerOutcomes, pincodeOutcomes, brandOutcomes] =
      await Promise.all([
        this.db.order.count({ where: { customerId: order.customerId, ...notThis } }),
        this.db.order.count({
          where: { customerId: order.customerId, status: "CANCELLED", ...notThis },
        }),
        this.db.outcome.groupBy({
          by: ["status"],
          where: { order: { customerId: order.customerId, ...notThis } },
          _count: { _all: true },
        }),
        this.db.outcome.groupBy({
          by: ["status"],
          where: {
            order: { shippingAddress: { pincode: order.shippingAddress.pincode }, ...notThis },
          },
          _count: { _all: true },
        }),
        this.db.outcome.groupBy({ by: ["status"], _count: { _all: true } }),
      ]);
    const customer = counts(customerOutcomes);
    const pincode = counts(pincodeOutcomes);
    const brand = counts(brandOutcomes);
    const a = order.shippingAddress;

    return {
      order: {
        amountPaise: order.amountPaise,
        paymentMethod: order.paymentMethod,
        itemCount: Math.max(1, order._count.items),
        placedAt: order.placedAt.toISOString(),
      },
      customer: {
        phoneE164: order.customer.phoneE164,
        name: order.customer.name,
        email: order.customer.email,
        priorOrders,
        priorDelivered: customer.delivered,
        priorRto: customer.rto,
        priorCancelled: Math.max(priorCancelledOrders, customer.cancelled),
      },
      address: {
        line1: a.line1,
        line2: a.line2,
        landmark: a.landmark,
        city: a.city,
        state: a.state,
        pincode: a.pincode,
      },
      pincodeStats: { delivered: pincode.delivered, rto: pincode.rto },
      brandStats: { delivered: brand.delivered, rto: brand.rto },
    };
  }

  /**
   * Scores the order and stores the assessment; returns null if the order no longer exists.
   * Pass `prebuilt` when the caller already built the request, to avoid querying history twice.
   */
  async score(
    orderId: string,
    trigger: string,
    prebuilt?: RiskScoreRequest,
  ): Promise<ScoredOrder | null> {
    const request = prebuilt ?? (await this.buildRequest(orderId));
    if (!request) {
      this.logger.warn(`Order ${orderId} not found; skipping scoring`);
      return null;
    }
    const risk = await this.risk.score(request);

    const assessmentId = await this.db.$transaction(async (tx) => {
      const order = await tx.order.update({
        where: { id: orderId },
        data: { riskScore: risk.score, riskBand: risk.band },
        select: { brandId: true, shippingAddressId: true },
      });
      await tx.address.update({
        where: { id: order.shippingAddressId },
        data: { qualityScore: risk.addressQuality.score },
      });
      const assessment = await tx.riskAssessment.create({
        data: {
          brandId: order.brandId,
          orderId,
          score: risk.score,
          band: risk.band,
          reasons: risk.reasons,
          features: {
            ...risk.features,
            addressIssues: risk.addressQuality.issues.map((i) => i.code),
          },
          modelVersion: risk.modelVersion,
        },
        select: { id: true },
      });
      await tx.orderEvent.create({
        data: {
          brandId: order.brandId,
          orderId,
          type: "risk.scored",
          actorType: "SYSTEM",
          payload: {
            score: risk.score,
            band: risk.band,
            modelVersion: risk.modelVersion,
            trigger,
            topReasons: risk.reasons.slice(0, 3).map((r) => r.code),
          },
        },
      });
      return assessment.id;
    });
    return { orderId, assessmentId, risk };
  }
}
