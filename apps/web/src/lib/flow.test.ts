import type { FlowRoute } from "@ordershield/shared";
import { describe, expect, it } from "vitest";
import { layoutFlow } from "./flow";

const routes: FlowRoute[] = [
  { band: "HIGH", step: "HELD", result: "CANCELLED", orders: 10 },
  { band: "LOW", step: "CLEARED", result: "DELIVERED", orders: 60 },
  { band: "MEDIUM", step: "ASKED", result: "DELIVERED", orders: 25 },
  { band: "MEDIUM", step: "ASKED", result: "RTO", orders: 5 },
];
const box = { width: 600, height: 300, nodeWidth: 10, gap: 20 };

describe("layoutFlow", () => {
  const { nodes, ribbons } = layoutFlow(routes, box);

  it("counts every order once in each column", () => {
    for (const column of [0, 1, 2]) {
      const list = nodes.filter((n) => n.column === column);
      expect(list.reduce((sum, n) => sum + n.orders, 0)).toBe(100);
    }
  });

  it("draws equal counts at equal height, inside the box and without overlap", () => {
    const scale = nodes[0]!.height / nodes[0]!.orders;
    for (const n of nodes) expect(n.height / n.orders).toBeCloseTo(scale);
    for (const column of [0, 1, 2]) {
      const list = nodes.filter((n) => n.column === column);
      expect(list[0]!.y).toBeGreaterThanOrEqual(0);
      expect(list.at(-1)!.y + list.at(-1)!.height).toBeLessThanOrEqual(box.height + 0.001);
      list.slice(1).forEach((n, i) => {
        expect(n.y).toBeCloseTo(list[i]!.y + list[i]!.height + box.gap);
      });
    }
  });

  it("orders nodes by meaning, not by size, and draws one ribbon per route", () => {
    expect(nodes.filter((n) => n.column === 0).map((n) => n.key)).toEqual([
      "LOW",
      "MEDIUM",
      "HIGH",
    ]);
    expect(ribbons).toHaveLength(4);
  });

  it("is empty without orders", () => {
    expect(layoutFlow([], box)).toEqual({ nodes: [], ribbons: [] });
  });
});
