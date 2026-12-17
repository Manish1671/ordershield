import { DEFAULT_RULES } from "@ordershield/shared";
import { describe, expect, it } from "vitest";
import { describeAction, describeCondition } from "./rule-text";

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
    ).toBe("risk score ≥ 65 and (state is one of Bihar, Assam or not payment method is PREPAID)");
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
