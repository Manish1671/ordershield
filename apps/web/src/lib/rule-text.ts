import {
  type Comparison,
  RULE_FIELDS,
  type RuleAction,
  type RuleCondition,
} from "@ordershield/shared";

/** Operators and fields as people read them; the rule form uses the same words. */
export const OPS: Record<string, string> = {
  eq: "is",
  neq: "is not",
  gt: "is over",
  gte: "is at least",
  lt: "is under",
  lte: "is at most",
  in: "is one of",
  notIn: "is not one of",
  contains: "include",
  startsWith: "starts with",
};

export const FIELDS: Record<string, string> = {
  "risk.score": "risk score",
  "risk.band": "risk",
  "risk.reasons": "risk reasons",
  "order.amountRupees": "order value",
  "order.paymentMethod": "payment",
  "order.itemCount": "number of items",
  "address.qualityScore": "address quality",
  "address.pincode": "PIN code",
  "address.state": "state",
  "address.city": "city",
  "customer.priorOrders": "earlier orders",
  "customer.priorDelivered": "earlier deliveries",
  "customer.priorRto": "earlier returns",
};

/** Fields whose name is plural, for "earlier orders are at least 2". */
const PLURAL = new Set(["customer.priorOrders", "customer.priorDelivered", "customer.priorRto"]);

/** Fixed values in words. */
const VALUES: Record<string, string> = {
  COD: "COD",
  PREPAID: "prepaid",
  LOW: "low",
  MEDIUM: "medium",
  HIGH: "high",
  PHONE_SUSPICIOUS: "a fake-looking phone",
  NAME_SUSPICIOUS: "a placeholder name",
  ADDRESS_POOR: "a very poor address",
  ADDRESS_WEAK: "an incomplete address",
  PINCODE_STATE_MISMATCH: "a PIN code from another state",
  PINCODE_HIGH_RTO: "a PIN code with many returns",
  PINCODE_ELEVATED_RTO: "a PIN code with more returns than usual",
  CUSTOMER_PRIOR_RTO: "an earlier return by this customer",
  CUSTOMER_CANCELS: "a customer who often cancels",
  NEW_CUSTOMER: "a first-time customer",
  HIGH_VALUE: "a high order value",
  ELEVATED_VALUE: "an above-average order value",
  ODD_HOUR: "an order placed after midnight",
};

/** A rule value as people read it: "medium", "₹1,500", "a fake-looking phone". */
export function describeValue(field: string, value: string | number): string {
  if (field === "order.amountRupees") return `₹${Number(value).toLocaleString("en-IN")}`;
  const fixed = RULE_FIELDS[field as Comparison["field"]] !== "number" && VALUES[String(value)];
  return fixed || String(value);
}

/** Plain-English reading of a condition, e.g. "risk score is at least 65 and payment is COD". */
export function describeCondition(c: RuleCondition, nested = false): string {
  if ("all" in c || "any" in c) {
    const list = "all" in c ? c.all : c.any;
    const joined = list.map((x) => describeCondition(x, true)).join("all" in c ? " and " : " or ");
    return nested && list.length > 1 ? `(${joined})` : joined;
  }
  if ("not" in c) return `not ${describeCondition(c.not, true)}`;
  const values = Array.isArray(c.value) ? c.value : [c.value];
  const op = OPS[c.op] ?? c.op;
  return [
    FIELDS[c.field] ?? c.field,
    PLURAL.has(c.field) ? op.replace(/^is/, "are") : op,
    values.map((v) => describeValue(c.field, v)).join(", "),
  ].join(" ");
}

const CHANNELS = { WHATSAPP: "WhatsApp", SMS: "SMS", EMAIL: "email" } as const;

export function describeAction(a: RuleAction): string {
  switch (a.type) {
    case "REQUIRE_VERIFICATION":
      return `Ask the customer to confirm${a.channel ? ` by ${CHANNELS[a.channel]}` : ""}`;
    case "OFFER_PREPAID":
      return a.discountType === "PERCENT"
        ? `Offer ${a.value}% off to pay online${a.maxDiscountRupees ? ` (max ₹${a.maxDiscountRupees})` : ""}`
        : `Offer ₹${a.value} off to pay online`;
    case "REQUEST_ADDRESS_FIX":
      return "Ask the customer to fix the address";
    case "HOLD":
      return `Hold for review${a.reason ? `: ${a.reason}` : ""}`;
    case "AUTO_CANCEL":
      return `Cancel automatically${a.reason ? `: ${a.reason}` : ""}`;
    case "FLAG":
      return `Flag${a.note ? `: ${a.note}` : ""}`;
  }
}
