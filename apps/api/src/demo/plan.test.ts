import { describe, expect, it } from "vitest";
import { fillPlan } from "./plan";

const now = new Date("2026-12-24T12:00:00Z");
const ago = (hours: number) => new Date(now.getTime() - hours * 3_600_000);

describe("fillPlan", () => {
  it("fills the whole window for a new brand, or one left alone for months", () => {
    expect(fillPlan(null, now)).toEqual({ count: 600, days: 30 });
    expect(fillPlan(ago(24 * 90), now)).toEqual({ count: 600, days: 30 });
  });

  it("adds only the missing days", () => {
    expect(fillPlan(ago(48), now)).toEqual({ count: 40, days: 2 });
  });

  it("does nothing when the orders are recent", () => {
    expect(fillPlan(ago(2), now)).toBeNull();
    expect(fillPlan(ago(-1), now)).toBeNull();
  });
});
