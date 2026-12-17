import { describe, expect, it } from "vitest";
import { istDay, ratio } from "./analytics";

describe("analytics helpers", () => {
  it("buckets by Indian calendar day", () => {
    expect(istDay(new Date("2026-12-16T18:29:59Z"))).toBe("2026-12-16");
    expect(istDay(new Date("2026-12-16T18:30:00Z"))).toBe("2026-12-17");
  });

  it("ratio is null without a denominator", () => {
    expect(ratio(0, 0)).toBeNull();
    expect(ratio(1, 4)).toBe(0.25);
  });
});
