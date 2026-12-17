import { describe, expect, it } from "vitest";
import { humanize, percent, rupees } from "./format";

describe("rupees", () => {
  it("uses Indian digit grouping and drops zero paise", () => {
    expect(rupees(12_990_000)).toBe("₹1,29,900");
    expect(rupees(6_550)).toBe("₹65.50");
  });
});

describe("percent and humanize", () => {
  it("shows no-data distinctly from zero", () => {
    expect(percent(null)).toBe("–");
    expect(percent(0)).toBe("0%");
    expect(percent(0.256, 1)).toBe("25.6%");
  });

  it("humanizes enum values", () => {
    expect(humanize("AWAITING_CUSTOMER")).toBe("Awaiting customer");
    expect(humanize("verification.sent")).toBe("Verification sent");
  });
});
