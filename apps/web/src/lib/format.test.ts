import { describe, expect, it } from "vitest";
import { rupees } from "./format";

describe("rupees", () => {
  it("uses Indian digit grouping and drops zero paise", () => {
    expect(rupees(12_990_000)).toBe("₹1,29,900");
    expect(rupees(6_550)).toBe("₹65.50");
  });
});
