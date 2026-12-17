import { describe, expect, it } from "vitest";
import {
  DEFAULT_RULES,
  type EvaluableRule,
  evaluateRules,
  matches,
  prepaidDiscountPaise,
  type RuleFacts,
  RuleInputSchema,
} from "./rules";

const facts = (over: Partial<RuleFacts> = {}): RuleFacts => ({
  "risk.score": 40,
  "risk.band": "MEDIUM",
  "risk.reasons": ["COD", "NEW_CUSTOMER"],
  "order.amountRupees": 1299,
  "order.paymentMethod": "COD",
  "order.itemCount": 1,
  "address.qualityScore": 90,
  "address.pincode": "800001",
  "address.state": "Bihar",
  "address.city": "Patna",
  "customer.priorOrders": 0,
  "customer.priorDelivered": 0,
  "customer.priorRto": 0,
  ...over,
});

const defaults = (): EvaluableRule[] =>
  DEFAULT_RULES.map((r, i) => {
    const parsed = RuleInputSchema.parse(r);
    return { ...parsed, id: `r${i}` };
  });

describe("rule conditions", () => {
  it("evaluates comparisons, all/any/not, case-insensitively for text", () => {
    const f = facts();
    expect(matches({ field: "risk.score", op: "gte", value: 40 }, f)).toBe(true);
    expect(matches({ field: "address.state", op: "eq", value: "bihar" }, f)).toBe(true);
    expect(matches({ field: "address.pincode", op: "startsWith", value: "80" }, f)).toBe(true);
    expect(matches({ field: "address.city", op: "in", value: ["Patna", "Gaya"] }, f)).toBe(true);
    expect(matches({ field: "risk.reasons", op: "contains", value: "cod" }, f)).toBe(true);
    expect(
      matches(
        {
          all: [
            { field: "risk.score", op: "gt", value: 30 },
            {
              any: [
                { field: "order.amountRupees", op: "gt", value: 5000 },
                { not: { field: "order.paymentMethod", op: "eq", value: "PREPAID" } },
              ],
            },
          ],
        },
        f,
      ),
    ).toBe(true);
  });

  it("rejects ill-typed rules at validation time", () => {
    const bad = (conditions: unknown) =>
      RuleInputSchema.safeParse({ name: "x", conditions, actions: [{ type: "FLAG" }] }).success;
    expect(bad({ field: "risk.band", op: "gt", value: 3 })).toBe(false);
    expect(bad({ field: "risk.score", op: "in", value: 3 })).toBe(false);
    expect(bad({ field: "address.city", op: "contains", value: "x" })).toBe(false);
    expect(bad({ field: "nope", op: "eq", value: 1 })).toBe(false);
    expect(bad({ all: [] })).toBe(false);
    expect(bad({ field: "risk.score", op: "gte", value: 70 })).toBe(true);
  });

  it("default rules are valid", () => {
    expect(defaults()).toHaveLength(DEFAULT_RULES.length);
  });
});

describe("evaluateRules", () => {
  it("approves a low-risk order", () => {
    const r = evaluateRules(defaults(), facts({ "risk.score": 10, "risk.band": "LOW" }));
    expect(r.decision).toBe("APPROVE");
    expect(r.actions).toEqual([]);
  });

  it("high-risk COD gets verification + prepaid offer", () => {
    const r = evaluateRules(defaults(), facts({ "risk.score": 80, "risk.band": "HIGH" }));
    expect(r.decision).toBe("AWAIT_CUSTOMER");
    expect(r.actions.map((a) => a.action.type).sort()).toEqual([
      "OFFER_PREPAID",
      "REQUIRE_VERIFICATION",
    ]);
  });

  it("collects actions across rules; first rule decides params", () => {
    const r = evaluateRules(
      defaults(),
      facts({ "risk.score": 80, "risk.band": "HIGH", "address.qualityScore": 30 }),
    );
    expect(r.matchedRuleIds).toEqual(["r1", "r2"]);
    expect(r.actions.map((a) => a.action.type)).toContain("REQUEST_ADDRESS_FIX");
  });

  it("hold overrides customer actions but keeps them visible as skipped", () => {
    const r = evaluateRules(
      defaults(),
      facts({ "risk.score": 90, "risk.band": "HIGH", "risk.reasons": ["PHONE_SUSPICIOUS"] }),
    );
    expect(r.decision).toBe("HOLD");
    const verify = r.actions.find((a) => a.action.type === "REQUIRE_VERIFICATION");
    expect(verify?.execute).toBe(false);
    expect(r.actions.find((a) => a.action.type === "FLAG")?.execute).toBe(true);
  });

  it("auto-cancel beats hold; stopOnMatch stops later rules; disabled rules never run", () => {
    const rules: EvaluableRule[] = [
      {
        id: "a",
        name: "a",
        priority: 1,
        enabled: true,
        stopOnMatch: true,
        conditions: { field: "risk.score", op: "gte", value: 0 },
        actions: [{ type: "AUTO_CANCEL" }, { type: "HOLD" }],
      },
      {
        id: "b",
        name: "b",
        priority: 2,
        enabled: true,
        stopOnMatch: false,
        conditions: { field: "risk.score", op: "gte", value: 0 },
        actions: [{ type: "FLAG" }],
      },
      {
        id: "c",
        name: "c",
        priority: 0,
        enabled: false,
        stopOnMatch: false,
        conditions: { field: "risk.score", op: "gte", value: 0 },
        actions: [{ type: "REQUIRE_VERIFICATION" }],
      },
    ];
    const r = evaluateRules(rules, facts());
    expect(r.decision).toBe("CANCEL");
    expect(r.matchedRuleIds).toEqual(["a"]);
  });

  it("a prepaid offer on a prepaid order is skipped and the order approved", () => {
    const rules: EvaluableRule[] = [
      {
        id: "a",
        name: "a",
        priority: 1,
        enabled: true,
        stopOnMatch: false,
        conditions: { field: "risk.score", op: "gte", value: 0 },
        actions: [{ type: "OFFER_PREPAID", discountType: "FLAT", value: 50 }],
      },
    ];
    const r = evaluateRules(rules, facts({ "order.paymentMethod": "PREPAID" }));
    expect(r.decision).toBe("APPROVE");
    expect(r.actions[0]?.execute).toBe(false);
  });
});

describe("prepaidDiscountPaise", () => {
  it("applies percent with cap, flat, and never the whole amount", () => {
    expect(
      prepaidDiscountPaise({ type: "OFFER_PREPAID", discountType: "PERCENT", value: 5 }, 200_000),
    ).toBe(10_000);
    expect(
      prepaidDiscountPaise(
        { type: "OFFER_PREPAID", discountType: "PERCENT", value: 5, maxDiscountRupees: 50 },
        200_000,
      ),
    ).toBe(5_000);
    expect(
      prepaidDiscountPaise({ type: "OFFER_PREPAID", discountType: "FLAT", value: 75 }, 50_000),
    ).toBe(7_500);
    expect(
      prepaidDiscountPaise({ type: "OFFER_PREPAID", discountType: "FLAT", value: 999 }, 50_000),
    ).toBe(49_900);
  });
});
