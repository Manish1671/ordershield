import type { FlowResult, FlowRoute, FlowStep } from "@ordershield/shared";

export type FlowBand = FlowRoute["band"];

/** The three columns of the chart, each with its nodes from top to bottom. */
const COLUMNS = [
  { of: (r: FlowRoute) => r.band as string, order: ["LOW", "MEDIUM", "HIGH", "UNSCORED"] },
  { of: (r: FlowRoute) => r.step as string, order: ["CLEARED", "ASKED", "HELD"] },
  { of: (r: FlowRoute) => r.result as string, order: ["DELIVERED", "OPEN", "CANCELLED", "RTO"] },
] as const;

export interface FlowNode {
  key: FlowBand | FlowStep | FlowResult;
  column: 0 | 1 | 2;
  x: number;
  y: number;
  height: number;
  orders: number;
}

export interface FlowRibbon {
  route: FlowRoute;
  path: string;
}

/**
 * Positions for the order flow chart. Every route is one ribbon that keeps its thickness from the
 * first column to the last, so equal heights always mean equal numbers of orders.
 */
export function layoutFlow(
  routes: FlowRoute[],
  box: { width: number; height: number; nodeWidth: number; gap: number },
): { nodes: FlowNode[]; ribbons: FlowRibbon[] } {
  const total = routes.reduce((n, r) => n + r.orders, 0);
  if (total === 0) return { nodes: [], ribbons: [] };

  const columns = COLUMNS.map((c) => c.order.filter((key) => routes.some((r) => c.of(r) === key)));
  const most = Math.max(...columns.map((c) => c.length));
  const scale = (box.height - box.gap * (most - 1)) / total;
  const rank = (r: FlowRoute) =>
    COLUMNS.reduce((n, c) => n * 10 + (c.order as readonly string[]).indexOf(c.of(r)), 0);
  const sorted = [...routes].sort((a, b) => rank(a) - rank(b));

  const nodes: FlowNode[] = [];
  /** Top of each route's ribbon in each column. */
  const tops = new Map<FlowRoute, number[]>(sorted.map((r) => [r, []]));
  columns.forEach((keys, i) => {
    const used = total * scale + box.gap * (keys.length - 1);
    let y = (box.height - used) / 2;
    for (const key of keys) {
      const members = sorted.filter((r) => COLUMNS[i]!.of(r) === key);
      const orders = members.reduce((n, r) => n + r.orders, 0);
      nodes.push({
        key: key as FlowNode["key"],
        column: i as FlowNode["column"],
        x: (i * (box.width - box.nodeWidth)) / 2,
        y,
        height: orders * scale,
        orders,
      });
      let top = y;
      for (const r of members) {
        tops.get(r)!.push(top);
        top += r.orders * scale;
      }
      y += orders * scale + box.gap;
    }
  });

  const step = (box.width - box.nodeWidth) / 2;
  const ribbons = sorted.map((route) => {
    const h = route.orders * scale;
    const [a, b, c] = tops.get(route) as [number, number, number];
    const segment = (from: number, to: number, column: number) => {
      const x0 = column * step + box.nodeWidth;
      const x1 = (column + 1) * step;
      const mid = (x0 + x1) / 2;
      return `M${x0},${from}C${mid},${from} ${mid},${to} ${x1},${to}V${to + h}C${mid},${to + h} ${mid},${from + h} ${x0},${from + h}Z`;
    };
    return { route, path: segment(a, b, 0) + segment(b, c, 1) };
  });
  return { nodes, ribbons };
}
