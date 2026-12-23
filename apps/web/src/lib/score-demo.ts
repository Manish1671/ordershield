import {
  DEFAULT_RULES,
  evaluateRules,
  type RiskBand,
  RuleInputSchema,
  type RulesEvaluation,
} from "@ordershield/shared";

/**
 * The landing page's "score an order" demo. The points are the ones in services/risk scoring.py
 * for the four things a visitor can change; score-demo.test.ts checks every combination against
 * answers recorded from the real service.
 */
export interface DemoOrder {
  payment: "COD" | "PREPAID";
  address: "complete" | "landmark";
  history: "new" | "accepted" | "refused";
  rupees: number;
}

export interface DemoReason {
  code: string;
  message: string;
  weight: number;
}

export interface DemoResult {
  score: number;
  band: RiskBand;
  reasons: DemoReason[];
  /** What the rules every new brand starts with would do. */
  evaluation: RulesEvaluation;
}

/** What the risk service's address check gives the two demo addresses. */
export const ADDRESS_QUALITY = { complete: 95, landmark: 40 } as const;

const STARTING_RULES = DEFAULT_RULES.map((rule, i) => ({
  ...RuleInputSchema.parse(rule),
  id: String(i),
}));

export function scoreDemo(o: DemoOrder): DemoResult {
  const reasons: DemoReason[] = [];
  const add = (code: string, message: string, weight: number) =>
    reasons.push({ code, message, weight });

  if (o.payment === "COD") add("COD", "Cash on delivery", 15);
  else add("PREPAID", "Paid online", -10);
  if (o.rupees >= 6000) add("HIGH_VALUE", "High order value", 15);
  else if (o.rupees >= 3000) add("ELEVATED_VALUE", "Above-average order value", 8);
  if (o.address === "landmark") add("ADDRESS_WEAK", "Address is only a landmark", 12);
  if (o.history === "refused") add("CUSTOMER_PRIOR_RTO", "Refused an earlier order", 20);
  else if (o.history === "accepted") add("CUSTOMER_TRUSTED", "Accepted 2 earlier orders", -20);
  else add("NEW_CUSTOMER", "First order from this customer", 5);

  const score = Math.max(0, Math.min(100, 10 + reasons.reduce((n, r) => n + r.weight, 0)));
  const band = score <= 34 ? "LOW" : score <= 64 ? "MEDIUM" : "HIGH";
  reasons.sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight));

  const evaluation = evaluateRules(STARTING_RULES, {
    "risk.score": score,
    "risk.band": band,
    "risk.reasons": reasons.map((r) => r.code),
    "order.amountRupees": o.rupees,
    "order.paymentMethod": o.payment,
    "order.itemCount": 1,
    "address.qualityScore": ADDRESS_QUALITY[o.address],
    "address.pincode": "800020",
    "address.state": "Bihar",
    "address.city": "Patna",
    "customer.priorOrders": o.history === "new" ? 0 : o.history === "accepted" ? 2 : 1,
    "customer.priorDelivered": o.history === "accepted" ? 2 : 0,
    "customer.priorRto": o.history === "refused" ? 1 : 0,
  });
  return { score, band, reasons, evaluation };
}
