import { DEFAULT_RULES } from "@ordershield/shared";
import { describe, expect, it } from "vitest";
import { REASON_CODES } from "./rule-form";
import { describeAction, describeCondition, describeValue } from "./rule-text";

describe("rule text", () => {
  it("reads nested conditions", () => {
    expect(
      describeCondition({
        all: [
          { field: "risk.score", op: "gte", value: 65 },
          {
            any: [
              { field: "address.state", op: "in", value: ["Bihar", "Assam"] },
              { not: { field: "order.paymentMethod", op: "eq", value: "PREPAID" } },
            ],
          },
        ],
      }),
    ).toBe(
      "risk score is at least 65 and (state is one of Bihar, Assam or not payment is prepaid)",
    );
  });

  it("puts codes and amounts in words", () => {
    expect(
      describeCondition({ field: "risk.reasons", op: "contains", value: "PHONE_SUSPICIOUS" }),
    ).toBe("risk reasons include a fake-looking phone");
    expect(describeCondition({ field: "order.amountRupees", op: "gt", value: 1500 })).toBe(
      "order value is over ₹1,500",
    );
    expect(describeCondition({ field: "customer.priorRto", op: "gte", value: 2 })).toBe(
      "earlier returns are at least 2",
    );
  });

  it("has words for every risk reason the form offers", () => {
    for (const code of REASON_CODES) expect(describeValue("risk.reasons", code)).not.toBe(code);
  });

  it("describes every default rule's actions", () => {
    for (const rule of DEFAULT_RULES) {
      for (const action of rule.actions) expect(describeAction(action).length).toBeGreaterThan(3);
    }
    expect(
      describeAction({
        type: "OFFER_PREPAID",
        discountType: "PERCENT",
        value: 5,
        maxDiscountRupees: 150,
      }),
    ).toBe("Offer 5% off to pay online (max ₹150)");
  });
});
