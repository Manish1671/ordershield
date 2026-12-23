import type { PincodeRegion } from "@ordershield/shared";
import { STATE_TILES, stateCode, type StateTile } from "./india";

/** Fewer delivered or returned orders than this and an RTO rate is mostly noise. */
export const MIN_OUTCOMES = 5;

export type MapMetric = "highRisk" | "rtoRate" | "orders";

type Counts = Pick<PincodeRegion, "orders" | "cod" | "highRisk" | "delivered" | "rto">;

export interface StateSummary extends Counts {
  code: string;
  name: string;
  /** The state's PIN regions, busiest first. */
  regions: PincodeRegion[];
}

/** The value a place is shaded by, or null when there is too little data to say. */
export function metricValue(metric: MapMetric, c: Counts): number | null {
  if (metric === "orders") return c.orders || null;
  if (metric === "highRisk") return c.orders ? c.highRisk / c.orders : null;
  const shipped = c.delivered + c.rto;
  return shipped >= MIN_OUTCOMES ? c.rto / shipped : null;
}

/** Adds PIN regions up by state. `unplaced` counts orders whose state name is not recognised. */
export function byState(regions: PincodeRegion[]): {
  states: Map<string, StateSummary>;
  unplaced: number;
} {
  const tiles = new Map<string, StateTile>(STATE_TILES.map((t) => [t.code, t]));
  const states = new Map<string, StateSummary>();
  let unplaced = 0;
  for (const r of regions) {
    const tile = tiles.get(stateCode(r.state) ?? "");
    if (!tile) {
      unplaced += r.orders;
      continue;
    }
    const s = states.get(tile.code) ?? {
      code: tile.code,
      name: tile.name,
      orders: 0,
      cod: 0,
      highRisk: 0,
      delivered: 0,
      rto: 0,
      regions: [],
    };
    for (const key of ["orders", "cod", "highRisk", "delivered", "rto"] as const) s[key] += r[key];
    s.regions.push(r);
    states.set(tile.code, s);
  }
  for (const s of states.values()) s.regions.sort((a, b) => b.orders - a.orders);
  return { states, unplaced };
}
