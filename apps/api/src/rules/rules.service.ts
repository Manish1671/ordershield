import { BadRequestException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { requireTenantId } from "@ordershield/db";
import {
  type EvaluableRule,
  evaluateRules,
  type ParsedRuleInput,
  type RuleAction,
  RuleActionSchema,
  type RuleCondition,
  RuleConditionSchema,
  type RuleDto,
  type RuleFacts,
  type RulesEvaluation,
} from "@ordershield/shared";
import { z } from "zod";
import { TENANT_PRISMA, type TenantPrisma } from "../prisma/prisma";

type RuleRow = {
  id: string;
  name: string;
  description: string | null;
  priority: number;
  enabled: boolean;
  stopOnMatch: boolean;
  conditions: unknown;
  actions: unknown;
  createdAt: Date;
  updatedAt: Date;
};

function toDto(row: RuleRow): RuleDto {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    priority: row.priority,
    enabled: row.enabled,
    stopOnMatch: row.stopOnMatch,
    conditions: RuleConditionSchema.parse(row.conditions),
    actions: z.array(RuleActionSchema).parse(row.actions),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class RulesService {
  constructor(@Inject(TENANT_PRISMA) private readonly db: TenantPrisma) {}

  async list(): Promise<RuleDto[]> {
    const rows = await this.db.rule.findMany({
      orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
    });
    return rows.map(toDto);
  }

  async get(id: string): Promise<RuleDto> {
    const row = await this.db.rule.findUnique({ where: { id } });
    if (!row) throw new NotFoundException("Rule not found");
    return toDto(row);
  }

  async create(input: ParsedRuleInput): Promise<RuleDto> {
    const row = await this.db.rule.create({
      data: {
        brandId: requireTenantId(),
        name: input.name,
        description: input.description ?? null,
        priority: input.priority,
        enabled: input.enabled,
        stopOnMatch: input.stopOnMatch,
        conditions: input.conditions as object,
        actions: input.actions as object[],
      },
    });
    return toDto(row);
  }

  async update(id: string, input: Partial<ParsedRuleInput>): Promise<RuleDto> {
    await this.get(id);
    const row = await this.db.rule.update({
      where: { id },
      data: {
        ...input,
        ...(input.conditions ? { conditions: input.conditions as object } : {}),
        ...(input.actions ? { actions: input.actions as object[] } : {}),
      },
    });
    return toDto(row);
  }

  async remove(id: string): Promise<void> {
    await this.get(id);
    await this.db.rule.delete({ where: { id } });
  }

  /**
   * Dry run: evaluates the brand's rules (or a draft rule set) against an order's current facts
   * without changing anything.
   */
  async test(
    orderId: string,
    draft?: { conditions: RuleCondition; actions: RuleAction[] },
  ): Promise<{
    facts: RuleFacts;
    evaluation: RulesEvaluation;
  }> {
    const order = await this.db.order.findUnique({
      where: { id: orderId },
      include: {
        shippingAddress: true,
        riskAssessments: { orderBy: { createdAt: "desc" }, take: 1 },
        _count: { select: { items: true } },
      },
    });
    if (!order) throw new NotFoundException("Order not found");
    const assessment = order.riskAssessments[0];
    if (!assessment) throw new BadRequestException("Order has not been scored yet");
    const features = (assessment.features ?? {}) as Record<string, unknown>;
    const num = (key: string) =>
      typeof features[key] === "number" ? (features[key] as number) : 0;
    const reasons = z
      .array(z.object({ code: z.string() }))
      .catch([])
      .parse(assessment.reasons);

    const facts: RuleFacts = {
      "risk.score": assessment.score,
      "risk.band": assessment.band,
      "risk.reasons": reasons.map((r) => r.code),
      "order.amountRupees": order.amountPaise / 100,
      "order.paymentMethod": order.paymentMethod,
      "order.itemCount": order._count.items,
      "address.qualityScore": order.shippingAddress.qualityScore ?? num("address_quality"),
      "address.pincode": order.shippingAddress.pincode,
      "address.state": order.shippingAddress.state,
      "address.city": order.shippingAddress.city,
      "customer.priorOrders": num("customer_prior_orders"),
      "customer.priorDelivered": num("customer_prior_delivered"),
      "customer.priorRto": num("customer_prior_rto"),
    };
    const rules: EvaluableRule[] = draft
      ? [{ id: "draft", name: "Draft", priority: 0, enabled: true, stopOnMatch: false, ...draft }]
      : (await this.list()).map((r) => ({ ...r }));
    return { facts, evaluation: evaluateRules(rules, facts) };
  }
}
