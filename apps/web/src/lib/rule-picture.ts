import type { Comparison, RuleAction, RuleCondition } from "@ordershield/shared";

/** The small drawings on a rule card (see components/rule-art.tsx). */
export type Picture =
  | "scale"
  | "phone"
  | "money"
  | "cash"
  | "door"
  | "map"
  | "person"
  | "booth"
  | "coupon"
  | "missing"
  | "barrier"
  | "returned"
  | "flag";

/** The parts of a condition that stand side by side on the card, and the word between them. */
export function conditionParts(c: RuleCondition): {
  joiner: "and" | "or" | null;
  parts: RuleCondition[];
} {
  if ("all" in c && c.all.length > 1) return { joiner: "and", parts: c.all };
  if ("any" in c && c.any.length > 1) return { joiner: "or", parts: c.any };
  return { joiner: null, parts: [c] };
}

function firstComparison(c: RuleCondition): Comparison | null {
  if ("not" in c) return firstComparison(c.not);
  if ("all" in c) return c.all[0] ? firstComparison(c.all[0]) : null;
  if ("any" in c) return c.any[0] ? firstComparison(c.any[0]) : null;
  return c;
}

/** What a condition looks at. A nested group shows its first comparison. */
export function conditionPicture(c: RuleCondition): Picture {
  const first = firstComparison(c);
  if (!first) return "scale";
  switch (first.field) {
    case "risk.reasons": {
      const reason = String(first.value);
      if (reason.startsWith("PHONE")) return "phone";
      if (reason.startsWith("ADDRESS")) return "door";
      if (reason.startsWith("PINCODE")) return "map";
      if (reason.includes("CUSTOMER") || reason.startsWith("NAME")) return "person";
      return reason.endsWith("VALUE") ? "money" : "scale";
    }
    case "order.amountRupees":
    case "order.itemCount":
      return "money";
    case "order.paymentMethod":
      return "cash";
    case "address.qualityScore":
      return "door";
    case "address.pincode":
    case "address.state":
    case "address.city":
      return "map";
    case "customer.priorOrders":
    case "customer.priorDelivered":
    case "customer.priorRto":
      return "person";
    default:
      return "scale";
  }
}

const ACTIONS: Record<RuleAction["type"], Picture> = {
  REQUIRE_VERIFICATION: "booth",
  OFFER_PREPAID: "coupon",
  REQUEST_ADDRESS_FIX: "missing",
  HOLD: "barrier",
  AUTO_CANCEL: "returned",
  FLAG: "flag",
};
export const actionPicture = (a: RuleAction): Picture => ACTIONS[a.type];
