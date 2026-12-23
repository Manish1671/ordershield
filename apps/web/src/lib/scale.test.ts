import { describe, expect, it } from "vitest";
import { niceTicks, shade } from "./scale";

describe("niceTicks", () => {
  it("covers the maximum with round whole steps", () => {
    expect(niceTicks(87)).toEqual([0, 50, 100]);
    expect(niceTicks(40)).toEqual([0, 10, 20, 30, 40]);
    expect(niceTicks(3)).toEqual([0, 1, 2, 3]);
  });

  it("still draws an axis when there is nothing to plot", () => {
    expect(niceTicks(0)).toEqual([0]);
  });
});

describe("shade", () => {
  it("splits the range into equal steps", () => {
    expect(shade(0, 0.5)).toBe(1);
    expect(shade(0.25, 0.5)).toBe(3);
    expect(shade(0.5, 0.5)).toBe(5);
  });

  it("handles a range with no spread", () => {
    expect(shade(0, 0)).toBe(1);
  });
});
