import { z } from "zod";
import type { PAYMENT_METHODS } from "./orders";
import type { RISK_BANDS } from "./order-views";

/**
 * The rules engine: each brand writes rules like
 *   "if risk.score >= 70 and order.paymentMethod = COD then REQUIRE_VERIFICATION + OFFER_PREPAID".
 * Conditions are a JSON tree (all / any / not / comparisons) over a fixed set of order facts,
 * validated here and evaluated by the pure `evaluateRules` below (used by the worker and by the
 * dashboard's "test this rule" dry run).
 */

export const RULE_FIELDS = {
  "risk.score": "number",
  "risk.band": "string",
  "risk.reasons": "list",
  "order.amountRupees": "number",
  "order.paymentMethod": "string",
  "order.itemCount": "number",
  "address.qualityScore": "number",
  "address.pincode": "string",
  "address.state": "string",
  "address.city": "string",
  "customer.priorOrders": "number",
  "customer.priorDelivered": "number",
  "customer.priorRto": "number",
} as const;
export type RuleField = keyof typeof RULE_FIELDS;

export const RULE_OPERATORS = [
  "eq",
  "neq",
  "gt",
  "gte",
  "lt",
  "lte",
  "in",
  "notIn",
  "contains",
  "startsWith",
] as const;
export type RuleOperator = (typeof RULE_OPERATORS)[number];

const scalar = z.union([z.string().max(200), z.number()]);

export const ComparisonSchema = z
  .object({
    field: z.enum(Object.keys(RULE_FIELDS) as [RuleField, ...RuleField[]]),
    op: z.enum(RULE_OPERATORS),
    value: z.union([scalar, z.array(scalar).max(500)]),
  })
  .superRefine((c, ctx) => {
    const kind = RULE_FIELDS[c.field];
    const isList = Array.isArray(c.value);
    if ((c.op === "in" || c.op === "notIn") !== isList) {
      ctx.addIssue({
        code: "custom",
        message: `${c.op} needs ${isList ? "a single value" : "a list"}`,
      });
    }
    if (
      ["gt", "gte", "lt", "lte"].includes(c.op) &&
      (kind !== "number" || typeof c.value !== "number")
    ) {
      ctx.addIssue({ code: "custom", message: `${c.op} compares numbers; ${c.field} is ${kind}` });
    }
    if (c.op === "contains" && kind !== "list") {
      ctx.addIssue({
        code: "custom",
        message: `contains works on list fields; ${c.field} is ${kind}`,
      });
    }
    if (c.op === "startsWith" && kind !== "string") {
      ctx.addIssue({ code: "custom", message: `startsWith works on text fields` });
    }
  });
export type Comparison = z.infer<typeof ComparisonSchema>;

export type RuleCondition =
  { all: RuleCondition[] } | { any: RuleCondition[] } | { not: RuleCondition } | Comparison;

export const RuleConditionSchema: z.ZodType<RuleCondition, RuleCondition> = z.lazy(() =>
  z.union([
    z.object({ all: z.array(RuleConditionSchema).min(1).max(50) }).strict(),
    z.object({ any: z.array(RuleConditionSchema).min(1).max(50) }).strict(),
    z.object({ not: RuleConditionSchema }).strict(),
    ComparisonSchema,
  ]),
);

export const VERIFICATION_CHANNELS = ["WHATSAPP", "SMS", "EMAIL"] as const;
export type VerificationChannel = (typeof VERIFICATION_CHANNELS)[number];

export const RuleActionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("REQUIRE_VERIFICATION"),
    /** Overrides the brand's default channel. */
    channel: z.enum(VERIFICATION_CHANNELS).optional(),
  }),
  z.object({
    type: z.literal("OFFER_PREPAID"),
    discountType: z.enum(["PERCENT", "FLAT"]),
    /** Percent (1-50) or flat rupees. */
    value: z.number().positive().max(100_000),
    /** Cap for percent discounts, in rupees. */
    maxDiscountRupees: z.number().positive().max(100_000).optional(),
  }),
  z.object({ type: z.literal("REQUEST_ADDRESS_FIX") }),
  z.object({ type: z.literal("HOLD"), reason: z.string().max(200).optional() }),
  z.object({ type: z.literal("AUTO_CANCEL"), reason: z.string().max(200).optional() }),
  z.object({ type: z.literal("FLAG"), note: z.string().max(200).optional() }),
]);
export type RuleAction = z.infer<typeof RuleActionSchema>;
export type RuleActionType = RuleAction["type"];

export const RuleInputSchema = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(500).nullish(),
  priority: z.number().int().min(0).max(10_000).default(100),
  enabled: z.boolean().default(true),
  stopOnMatch: z.boolean().default(false),
  conditions: RuleConditionSchema,
  actions: z.array(RuleActionSchema).min(1).max(10),
});
export type RuleInput = z.input<typeof RuleInputSchema>;
export type ParsedRuleInput = z.output<typeof RuleInputSchema>;

export const RuleUpdateSchema = RuleInputSchema.partial();

export interface RuleDto extends ParsedRuleInput {
  id: string;
  createdAt: string;
  updatedAt: string;
}

/** The facts a rule can test, built from an order and its latest risk assessment. */
export interface RuleFacts {
  "risk.score": number;
  "risk.band": (typeof RISK_BANDS)[number];
  "risk.reasons": string[];
  "order.amountRupees": number;
  "order.paymentMethod": (typeof PAYMENT_METHODS)[number];
  "order.itemCount": number;
  "address.qualityScore": number;
  "address.pincode": string;
  "address.state": string;
  "address.city": string;
  "customer.priorOrders": number;
  "customer.priorDelivered": number;
  "customer.priorRto": number;
}

const norm = (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase() : v);

function compare(c: Comparison, facts: RuleFacts): boolean {
  const actual = facts[c.field];
  const expected = c.value;
  switch (c.op) {
    case "eq":
      return norm(actual) === norm(expected);
    case "neq":
      return norm(actual) !== norm(expected);
    case "gt":
      return typeof actual === "number" && actual > (expected as number);
    case "gte":
      return typeof actual === "number" && actual >= (expected as number);
    case "lt":
      return typeof actual === "number" && actual < (expected as number);
    case "lte":
      return typeof actual === "number" && actual <= (expected as number);
    case "in":
      return (expected as unknown[]).map(norm).includes(norm(actual));
    case "notIn":
      return !(expected as unknown[]).map(norm).includes(norm(actual));
    case "contains":
      return Array.isArray(actual) && actual.map(norm).includes(norm(expected));
    case "startsWith":
      return (
        typeof actual === "string" &&
        actual.toLowerCase().startsWith(String(expected).toLowerCase())
      );
  }
}

export function matches(condition: RuleCondition, facts: RuleFacts): boolean {
  if ("all" in condition) return condition.all.every((c) => matches(c, facts));
  if ("any" in condition) return condition.any.some((c) => matches(c, facts));
  if ("not" in condition) return !matches(condition.not, facts);
  return compare(condition, facts);
}

export interface EvaluableRule {
  id: string;
  name: string;
  priority: number;
  enabled: boolean;
  stopOnMatch: boolean;
  conditions: RuleCondition;
  actions: RuleAction[];
}

export type OrderDecision = "APPROVE" | "AWAIT_CUSTOMER" | "HOLD" | "CANCEL";

export interface PlannedAction {
  action: RuleAction;
  ruleId: string;
  /** False when another action overrides it (e.g. a hold suppresses customer messages). */
  execute: boolean;
  skipReason?: string;
}

export interface RulesEvaluation {
  matchedRuleIds: string[];
  actions: PlannedAction[];
  decision: OrderDecision;
}

const CUSTOMER_ACTIONS: ReadonlySet<RuleActionType> = new Set([
  "REQUIRE_VERIFICATION",
  "OFFER_PREPAID",
  "REQUEST_ADDRESS_FIX",
]);

/**
 * Runs enabled rules in priority order (lowest first), collecting actions. The first rule to ask
 * for an action type decides its parameters. Then resolves the order's fate:
 * AUTO_CANCEL > HOLD > customer actions (verify / prepaid offer / address fix) > approve.
 * Suppressed actions are kept with execute=false so the timeline shows what was overridden.
 */
export function evaluateRules(rules: EvaluableRule[], facts: RuleFacts): RulesEvaluation {
  const ordered = [...rules]
    .filter((r) => r.enabled)
    .sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id));
  const matchedRuleIds: string[] = [];
  const byType = new Map<RuleActionType, PlannedAction>();

  for (const rule of ordered) {
    if (!matches(rule.conditions, facts)) continue;
    matchedRuleIds.push(rule.id);
    for (const action of rule.actions) {
      if (!byType.has(action.type))
        byType.set(action.type, { action, ruleId: rule.id, execute: true });
    }
    if (rule.stopOnMatch) break;
  }

  const actions = [...byType.values()];
  const has = (t: RuleActionType) => byType.has(t);
  let decision: OrderDecision = "APPROVE";
  if (has("AUTO_CANCEL")) decision = "CANCEL";
  else if (has("HOLD")) decision = "HOLD";
  else if (actions.some((a) => CUSTOMER_ACTIONS.has(a.action.type))) decision = "AWAIT_CUSTOMER";

  for (const planned of actions) {
    const t = planned.action.type;
    if (decision === "CANCEL" && t !== "AUTO_CANCEL" && t !== "FLAG") {
      Object.assign(planned, { execute: false, skipReason: "Order auto-cancelled by a rule" });
    } else if (decision === "HOLD" && CUSTOMER_ACTIONS.has(t)) {
      Object.assign(planned, { execute: false, skipReason: "Order held for merchant review" });
    } else if (t === "OFFER_PREPAID" && facts["order.paymentMethod"] !== "COD") {
      Object.assign(planned, { execute: false, skipReason: "Order is already prepaid" });
    }
  }
  // A prepaid offer alone on a prepaid order leaves nothing to ask the customer.
  if (
    decision === "AWAIT_CUSTOMER" &&
    !actions.some((a) => a.execute && CUSTOMER_ACTIONS.has(a.action.type))
  ) {
    decision = "APPROVE";
  }
  return { matchedRuleIds, actions, decision };
}

/** Discount in paise for a prepaid offer on an order of `amountPaise`. */
export function prepaidDiscountPaise(
  action: Extract<RuleAction, { type: "OFFER_PREPAID" }>,
  amountPaise: number,
): number {
  const raw =
    action.discountType === "FLAT"
      ? Math.round(action.value * 100)
      : Math.round((amountPaise * Math.min(action.value, 50)) / 100);
  const capped =
    action.maxDiscountRupees !== undefined
      ? Math.min(raw, Math.round(action.maxDiscountRupees * 100))
      : raw;
  // Never discount the whole order; online payment needs at least ₹1.
  return Math.max(0, Math.min(capped, amountPaise - 100));
}

/**
 * Starting rules for a new brand. The thresholds are editable defaults chosen as a reasonable
 * starting point, not values derived from data; brands tune them in the dashboard.
 */
export const DEFAULT_RULES: RuleInput[] = [
  {
    name: "Fake-looking phone: hold for review",
    description: "Repeated or sequential digits rarely belong to a real buyer.",
    priority: 5,
    conditions: { field: "risk.reasons", op: "contains", value: "PHONE_SUSPICIOUS" },
    actions: [
      { type: "HOLD", reason: "Phone number looks fake" },
      { type: "FLAG", note: "Check phone" },
    ],
  },
  {
    name: "High-risk COD: verify and offer prepaid",
    description: "Ask the customer to confirm and offer a discount to pay online.",
    priority: 10,
    conditions: {
      all: [
        { field: "risk.score", op: "gte", value: 65 },
        { field: "order.paymentMethod", op: "eq", value: "COD" },
      ],
    },
    actions: [
      { type: "REQUIRE_VERIFICATION" },
      { type: "OFFER_PREPAID", discountType: "PERCENT", value: 5, maxDiscountRupees: 150 },
    ],
  },
  {
    name: "Weak address: ask the customer to fix it",
    priority: 20,
    conditions: { field: "address.qualityScore", op: "lt", value: 60 },
    actions: [{ type: "REQUEST_ADDRESS_FIX" }],
  },
  {
    name: "Medium-risk COD above ₹1,500: verify",
    priority: 30,
    conditions: {
      all: [
        { field: "risk.band", op: "eq", value: "MEDIUM" },
        { field: "order.paymentMethod", op: "eq", value: "COD" },
        { field: "order.amountRupees", op: "gt", value: 1500 },
      ],
    },
    actions: [{ type: "REQUIRE_VERIFICATION" }],
  },
];
