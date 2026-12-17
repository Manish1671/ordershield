import type { RuleAction, RuleCondition } from "@ordershield/shared";

const OPS: Record<string, string> = {
  eq: "is",
  neq: "is not",
  gt: ">",
  gte: "≥",
  lt: "<",
  lte: "≤",
  in: "is one of",
  notIn: "is not one of",
  contains: "includes",
  startsWith: "starts with",
};

const FIELDS: Record<string, string> = {
  "risk.score": "risk score",
  "risk.band": "risk band",
  "risk.reasons": "risk reasons",
  "order.amountRupees": "order value (₹)",
  "order.paymentMethod": "payment method",
  "order.itemCount": "item count",
  "address.qualityScore": "address quality",
  "address.pincode": "PIN code",
  "address.state": "state",
  "address.city": "city",
  "customer.priorOrders": "customer's prior orders",
  "customer.priorDelivered": "customer's prior deliveries",
  "customer.priorRto": "customer's prior RTOs",
};

/** Plain-English reading of a condition tree, e.g. "risk score ≥ 65 and payment method is COD". */
export function describeCondition(c: RuleCondition, nested = false): string {
  if ("all" in c || "any" in c) {
    const list = "all" in c ? c.all : c.any;
    const joined = list.map((x) => describeCondition(x, true)).join("all" in c ? " and " : " or ");
    return nested && list.length > 1 ? `(${joined})` : joined;
  }
  if ("not" in c) return `not ${describeCondition(c.not, true)}`;
  const value = Array.isArray(c.value) ? c.value.join(", ") : String(c.value);
  return `${FIELDS[c.field] ?? c.field} ${OPS[c.op] ?? c.op} ${value}`;
}

export function describeAction(a: RuleAction): string {
  switch (a.type) {
    case "REQUIRE_VERIFICATION":
      return `Verify with customer${a.channel ? ` (${a.channel.toLowerCase()})` : ""}`;
    case "OFFER_PREPAID":
      return a.discountType === "PERCENT"
        ? `Offer ${a.value}% off to pay online${a.maxDiscountRupees ? ` (max ₹${a.maxDiscountRupees})` : ""}`
        : `Offer ₹${a.value} off to pay online`;
    case "REQUEST_ADDRESS_FIX":
      return "Ask customer to fix address";
    case "HOLD":
      return `Hold for review${a.reason ? `: ${a.reason}` : ""}`;
    case "AUTO_CANCEL":
      return `Cancel automatically${a.reason ? `: ${a.reason}` : ""}`;
    case "FLAG":
      return `Flag${a.note ? `: ${a.note}` : ""}`;
  }
}
