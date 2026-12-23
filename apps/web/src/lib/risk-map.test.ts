import type { PincodeRegion } from "@ordershield/shared";
import { describe, expect, it } from "vitest";
import { STATE_TILES, stateCode } from "./india";
import { byState, metricValue } from "./risk-map";

const region = (over: Partial<PincodeRegion>): PincodeRegion => ({
  prefix: "800",
  state: "Bihar",
  orders: 10,
  cod: 8,
  highRisk: 4,
  avgScore: 50,
  delivered: 2,
  rto: 1,
  rtoRate: 1 / 3,
  ...over,
});

describe("India tile map", () => {
  it("has all 28 states and 8 union territories, each on its own square", () => {
    expect(STATE_TILES).toHaveLength(36);
    expect(new Set(STATE_TILES.map((t) => t.code)).size).toBe(36);
    expect(new Set(STATE_TILES.map((t) => `${t.col},${t.row}`)).size).toBe(36);
    expect(STATE_TILES.every((t) => t.name)).toBe(true);
  });

  it("recognises state names however they are typed", () => {
    expect(stateCode(" west  bengal ")).toBe("WB");
    expect(stateCode("Jammu & Kashmir")).toBe("JK");
    expect(stateCode("Orissa")).toBe("OD");
    expect(stateCode("Atlantis")).toBeNull();
  });
});

describe("byState", () => {
  it("adds up a state's PIN regions and counts what it cannot place", () => {
    const { states, unplaced } = byState([
      region({}),
      region({ prefix: "842", orders: 30, highRisk: 6, delivered: 3, rto: 1 }),
      region({ state: "Atlantis", orders: 7 }),
    ]);
    const bihar = states.get("BR")!;
    expect(bihar).toMatchObject({ orders: 40, highRisk: 10, delivered: 5, rto: 2 });
    expect(bihar.regions.map((r) => r.prefix)).toEqual(["842", "800"]);
    expect(unplaced).toBe(7);
    expect(metricValue("highRisk", bihar)).toBe(0.25);
    expect(metricValue("rtoRate", bihar)).toBeCloseTo(2 / 7);
  });

  it("gives no RTO rate for a handful of deliveries", () => {
    expect(metricValue("rtoRate", region({}))).toBeNull();
  });
});
