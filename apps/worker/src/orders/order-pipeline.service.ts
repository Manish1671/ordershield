import { Inject, Injectable, Logger } from "@nestjs/common";
import type { Prisma, TenantPrisma } from "@ordershield/db";
import {
  type EvaluableRule,
  evaluateRules,
  prepaidDiscountPaise,
  type RiskScoreRequest,
  type RuleAction,
  RuleActionSchema,
  RuleConditionSchema,
  type RuleFacts,
  type RulesEvaluation,
} from "@ordershield/shared";
import { z } from "zod";
import { TENANT_PRISMA } from "../db/db.module";
import { VerificationService } from "../verification/verification.service";
import { type ScoredOrder, ScoringService } from "./scoring.service";

const DECISION_STATUS = {
  APPROVE: "APPROVED",
  AWAIT_CUSTOMER: "AWAITING_CUSTOMER",
  HOLD: "ON_HOLD",
  CANCEL: "CANCELLED",
} as const;

const CUSTOMER_ACTIONS = new Set(["REQUIRE_VERIFICATION", "OFFER_PREPAID", "REQUEST_ADDRESS_FIX"]);

export interface PipelineResult {
  scored: ScoredOrder | null;
  evaluation: RulesEvaluation | null;
  verificationId: string | null;
}

export function factsFrom(request: RiskScoreRequest, scored: ScoredOrder): RuleFacts {
  return {
    "risk.score": scored.risk.score,
    "risk.band": scored.risk.band,
    "risk.reasons": scored.risk.reasons.map((r) => r.code),
    "order.amountRupees": request.order.amountPaise / 100,
    "order.paymentMethod": request.order.paymentMethod,
    "order.itemCount": request.order.itemCount,
    "address.qualityScore": scored.risk.addressQuality.score,
    "address.pincode": request.address.pincode,
    "address.state": request.address.state,
    "address.city": request.address.city,
    "customer.priorOrders": request.customer.priorOrders,
    "customer.priorDelivered": request.customer.priorDelivered,
    "customer.priorRto": request.customer.priorRto,
  };
}

/**
 * The automated decision for a new order: score it, run the brand's rules, record the actions,
 * move the order to its next status and, if the customer must act, start a verification.
 * Rules run once, on the first scoring; later rescoring (e.g. after an address fix) only
 * refreshes the risk.
 */
@Injectable()
export class OrderPipeline {
  private readonly logger = new Logger(OrderPipeline.name);

  constructor(
    @Inject(TENANT_PRISMA) private readonly db: TenantPrisma,
    @Inject(ScoringService) private readonly scoring: ScoringService,
    @Inject(VerificationService) private readonly verifications: VerificationService,
  ) {}

  async run(orderId: string, trigger: string): Promise<PipelineResult> {
    const request = await this.scoring.buildRequest(orderId);
    const scored = request ? await this.scoring.score(orderId, trigger, request) : null;
    if (!request || !scored) return { scored: null, evaluation: null, verificationId: null };

    const order = await this.db.order.findUniqueOrThrow({
      where: { id: orderId },
      select: { id: true, brandId: true, status: true, amountPaise: true },
    });
    if (order.status !== "RECEIVED") return { scored, evaluation: null, verificationId: null };

    const rules = await this.loadRules();
    const evaluation = evaluateRules(rules, factsFrom(request, scored));
    const verificationId = await this.apply(order, evaluation);
    this.logger.log(
      `Order ${orderId}: score ${scored.risk.score} (${scored.risk.band}) -> ${evaluation.decision}`,
    );
    return { scored, evaluation, verificationId };
  }

  private async loadRules(): Promise<EvaluableRule[]> {
    const rows = await this.db.rule.findMany({ where: { enabled: true } });
    const rules: EvaluableRule[] = [];
    for (const row of rows) {
      const conditions = RuleConditionSchema.safeParse(row.conditions);
      const actions = z.array(RuleActionSchema).safeParse(row.actions);
      if (!conditions.success || !actions.success) {
        this.logger.error(`Rule ${row.id} is invalid and was skipped`);
        continue;
      }
      rules.push({ ...row, conditions: conditions.data, actions: actions.data });
    }
    return rules;
  }

  private async apply(
    order: { id: string; brandId: string; amountPaise: number },
    evaluation: RulesEvaluation,
  ): Promise<string | null> {
    const status = DECISION_STATUS[evaluation.decision];
    const prepaid = evaluation.actions.find(
      (a): a is typeof a & { action: Extract<RuleAction, { type: "OFFER_PREPAID" }> } =>
        a.execute && a.action.type === "OFFER_PREPAID",
    );
    const discount = prepaid ? prepaidDiscountPaise(prepaid.action, order.amountPaise) : null;

    const verificationId = await this.db.$transaction(async (tx) => {
      // Another worker may have handled this order concurrently: only proceed from RECEIVED.
      const moved = await tx.order.updateMany({
        where: { id: order.id, status: "RECEIVED" },
        data: { status },
      });
      if (moved.count === 0) return null;

      let firstCustomerActionId: string | null = null;
      for (const planned of evaluation.actions) {
        const { action } = planned;
        const isCustomer = CUSTOMER_ACTIONS.has(action.type);
        const params: Prisma.InputJsonValue = {
          ...action,
          ...(action.type === "OFFER_PREPAID" && discount !== null
            ? { discountPaise: discount }
            : {}),
        };
        const row = await tx.orderAction.create({
          data: {
            brandId: order.brandId,
            orderId: order.id,
            ruleId: planned.ruleId,
            type: action.type,
            status: !planned.execute ? "SKIPPED" : isCustomer ? "IN_PROGRESS" : "COMPLETED",
            params,
            error: planned.skipReason ?? null,
            executedAt: planned.execute ? new Date() : null,
          },
          select: { id: true },
        });
        if (planned.execute && isCustomer && !firstCustomerActionId) firstCustomerActionId = row.id;
      }
      await tx.orderEvent.create({
        data: {
          brandId: order.brandId,
          orderId: order.id,
          type: "rules.evaluated",
          actorType: "SYSTEM",
          payload: {
            decision: evaluation.decision,
            status,
            matchedRuleIds: evaluation.matchedRuleIds,
            actions: evaluation.actions.map((a) => ({
              type: a.action.type,
              execute: a.execute,
              ...(a.skipReason ? { skipReason: a.skipReason } : {}),
            })),
          },
        },
      });

      if (evaluation.decision !== "AWAIT_CUSTOMER") return null;
      const verify = evaluation.actions.find(
        (a) => a.execute && a.action.type === "REQUIRE_VERIFICATION",
      );
      return this.verifications.create(tx, order.brandId, {
        orderId: order.id,
        actionId: firstCustomerActionId,
        channel:
          verify?.action.type === "REQUIRE_VERIFICATION" ? (verify.action.channel ?? null) : null,
        requiresAddressFix: evaluation.actions.some(
          (a) => a.execute && a.action.type === "REQUEST_ADDRESS_FIX",
        ),
        prepaidDiscountPaise: discount,
      });
    });

    if (verificationId) await this.schedule(verificationId);
    return verificationId;
  }

  /**
   * The decision is already saved, so a queue failure must not fail (and re-score) the order: the
   * verification stays PENDING and the sweeper queues its messages later.
   */
  private async schedule(verificationId: string): Promise<void> {
    try {
      await this.verifications.schedule(verificationId);
    } catch (error) {
      this.logger.error(`Could not queue messages for ${verificationId}: ${String(error)}`);
    }
  }
}
