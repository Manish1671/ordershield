import type { RuleCondition } from "@ordershield/shared";
import { describe, expect, it } from "vitest";
import { conditionParts, conditionPicture } from "./rule-picture";

const risk: RuleCondition = { field: "risk.score", op: "gte", value: 65 };
const cod: RuleCondition = { field: "order.paymentMethod", op: "eq", value: "COD" };
const fakePhone: RuleCondition = {
  field: "risk.reasons",
  op: "contains",
  value: "PHONE_SUSPICIOUS",
};

describe("rule pictures", () => {
  it("splits a group into parts with the word between them", () => {
    expect(conditionParts({ all: [risk, cod] })).toEqual({ joiner: "and", parts: [risk, cod] });
    expect(conditionParts({ any: [risk, cod] }).joiner).toBe("or");
  });

  it("keeps a single condition, or a negated group, in one piece", () => {
    const negated: RuleCondition = { not: { all: [risk, cod] } };
    expect(conditionParts(risk)).toEqual({ joiner: null, parts: [risk] });
    expect(conditionParts({ all: [risk] }).joiner).toBeNull();
    expect(conditionParts(negated).parts).toEqual([negated]);
  });

  it("draws what the condition looks at", () => {
    expect(conditionPicture(risk)).toBe("scale");
    expect(conditionPicture(fakePhone)).toBe("phone");
    expect(conditionPicture({ any: [cod, risk] })).toBe("cash");
    expect(conditionPicture({ not: { field: "address.state", op: "eq", value: "Bihar" } })).toBe(
      "map",
    );
  });
});
