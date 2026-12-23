import { DEFAULT_RULES, RuleConditionSchema } from "@ordershield/shared";
import { describe, expect, it } from "vitest";
import { changeField, incomplete, toCondition, toForm } from "./rule-form";

describe("rule form", () => {
  it("opens every default rule and saves it back to the same meaning", () => {
    for (const rule of DEFAULT_RULES) {
      const form = toForm(rule.conditions);
      expect(form, rule.name).not.toBeNull();
      const back = toCondition(form!);
      expect(RuleConditionSchema.safeParse(back).success, rule.name).toBe(true);
      // A single comparison comes back as a list of one, which means the same.
      expect(back).toEqual(
        "field" in rule.conditions ? { all: [rule.conditions] } : rule.conditions,
      );
    }
  });

  it("leaves nested conditions to the JSON editor", () => {
    expect(toForm({ all: [{ any: [{ field: "risk.score", op: "gt", value: 5 }] }] })).toBeNull();
    expect(toForm({ not: { field: "risk.score", op: "gt", value: 5 } })).toBeNull();
  });

  it("reads comma-separated lists as text, so PIN codes keep their shape", () => {
    expect(
      toCondition({
        join: "any",
        rows: [{ field: "address.pincode", op: "in", value: "800001, 110001," }],
      }),
    ).toEqual({ any: [{ field: "address.pincode", op: "in", value: ["800001", "110001"] }] });
  });

  it("never turns an empty number into zero", () => {
    const form = {
      join: "all" as const,
      rows: [{ field: "risk.score" as const, op: "gte" as const, value: " " }],
    };
    expect(incomplete(form)).toBe(true);
    expect(RuleConditionSchema.safeParse(toCondition(form)).success).toBe(false);
  });

  it("resets the operator and value when the field changes kind", () => {
    const row = { field: "risk.score" as const, op: "gte" as const, value: "65" };
    expect(changeField(row, "order.amountRupees")).toMatchObject({ op: "gte", value: "65" });
    expect(changeField(row, "risk.band")).toEqual({ field: "risk.band", op: "eq", value: "LOW" });
  });
});
