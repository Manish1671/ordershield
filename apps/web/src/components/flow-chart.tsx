"use client";

import type { FlowRoute } from "@ordershield/shared";
import { useState } from "react";
import { count, percent } from "../lib/format";
import { type FlowNode, layoutFlow } from "../lib/flow";
import { Swatch, useWidth } from "./charts";

const COLOR: Record<FlowRoute["band"], string> = {
  LOW: "var(--low)",
  MEDIUM: "var(--medium)",
  HIGH: "var(--high)",
  UNSCORED: "var(--unscored)",
};

const NAME: Record<FlowNode["key"], string> = {
  LOW: "Low risk",
  MEDIUM: "Medium risk",
  HIGH: "High risk",
  UNSCORED: "Not scored",
  CLEARED: "Cleared to ship",
  ASKED: "Customer asked",
  HELD: "Held for you",
  DELIVERED: "Delivered",
  OPEN: "No result yet",
  CANCELLED: "Cancelled",
  RTO: "Returned",
};

/** Shorter names for phones, where three columns share a narrow row. */
const SHORT: Partial<typeof NAME> = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
  CLEARED: "Cleared",
  ASKED: "Asked",
  HELD: "Held",
  OPEN: "Open",
};

const COLUMN_TITLES = ["Scored", "What happened next", "Where it is now"];

const HEIGHT = 330;
const NODE = 10;

const passes = (route: FlowRoute, key: FlowNode["key"]) =>
  route.band === key || route.step === key || route.result === key;

/**
 * Every order in the period as a ribbon: how it scored, what OrderShield did, where it is now.
 * Point at a stop (or focus it) to follow only the orders that pass through it.
 */
export function FlowChart({ routes, table = false }: { routes: FlowRoute[]; table?: boolean }) {
  const [ref, width] = useWidth();
  const [active, setActive] = useState<FlowNode["key"] | null>(null);
  const total = routes.reduce((n, r) => n + r.orders, 0);

  if (table) return <FlowTable routes={routes} total={total} />;

  const { nodes, ribbons } = layoutFlow(routes, {
    width,
    height: HEIGHT,
    nodeWidth: NODE,
    gap: 30,
  });
  const picked = active && nodes.find((n) => n.key === active);
  const inside = active ? routes.filter((r) => passes(r, active)) : [];
  const split = (["LOW", "MEDIUM", "HIGH", "UNSCORED"] as const)
    .map((band) => ({
      band,
      n: inside.filter((r) => r.band === band).reduce((n, r) => n + r.orders, 0),
    }))
    .filter((s) => s.n > 0);

  return (
    <div>
      <div className="mb-3 grid grid-cols-3 text-[13px] text-ink-3" aria-hidden="true">
        {COLUMN_TITLES.map((t, i) => (
          <span key={t} className={["", "text-center", "text-right"][i]}>
            {i === 1 ? (
              <>
                <span className="max-sm:hidden">{t}</span>
                <span className="sm:hidden">Next step</span>
              </>
            ) : (
              t
            )}
          </span>
        ))}
      </div>
      <div
        ref={ref}
        className="relative"
        style={{ height: HEIGHT }}
        onMouseLeave={() => setActive(null)}
      >
        {width > 0 && (
          <>
            <svg width={width} height={HEIGHT} aria-hidden="true" className="flow-reveal">
              {ribbons.map(({ route, path }) => (
                <path
                  key={`${route.band}${route.step}${route.result}`}
                  d={path}
                  fill={COLOR[route.band]}
                  className="transition-opacity duration-200"
                  opacity={active === null ? 0.42 : passes(route, active) ? 0.75 : 0.08}
                />
              ))}
              {nodes.map((n) => (
                <rect
                  key={n.key}
                  x={n.x}
                  y={n.y}
                  width={NODE}
                  height={Math.max(2, n.height)}
                  rx={2}
                  fill={n.column === 0 ? COLOR[n.key as FlowRoute["band"]] : "var(--ink)"}
                />
              ))}
            </svg>
            <ul>
              {nodes.map((n) => (
                <li
                  key={n.key}
                  className={`absolute ${["", "-translate-x-1/2", "-translate-x-full"][n.column]}`}
                  style={{
                    top: n.y + n.height / 2 - 14,
                    left: [NODE + 6, width / 2, width - NODE - 6][n.column],
                  }}
                >
                  <button
                    type="button"
                    onMouseEnter={() => setActive(n.key)}
                    onFocus={() => setActive(n.key)}
                    onBlur={() => setActive(null)}
                    className="flex h-7 items-center gap-1 whitespace-nowrap rounded-md bg-surface/85 px-1 text-[11px] sm:gap-1.5 sm:px-2 sm:text-[13px]"
                  >
                    <span className="max-sm:hidden">{NAME[n.key]}</span>
                    <span className="sm:hidden">{SHORT[n.key] ?? NAME[n.key]}</span>
                    <span className="font-semibold tabular-nums">{count(n.orders)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      <p
        className="mt-4 flex min-h-11 flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-inset px-4 py-2.5 text-sm text-ink-2"
        aria-live="polite"
      >
        {picked ? (
          <>
            <span>
              <span className="font-medium text-ink">{NAME[picked.key]}:</span>{" "}
              {count(picked.orders)} of {count(total)} orders ({percent(picked.orders / total)})
            </span>
            {picked.column > 0 &&
              split.map((s) => (
                <span key={s.band} className="inline-flex items-center gap-1.5 tabular-nums">
                  <Swatch color={COLOR[s.band]} />
                  {count(s.n)} {NAME[s.band].toLowerCase()}
                </span>
              ))}
          </>
        ) : (
          "Point at a stop to follow the orders that pass through it."
        )}
      </p>
    </div>
  );
}

function FlowTable({ routes, total }: { routes: FlowRoute[]; total: number }) {
  return (
    <div className="max-h-[24rem] overflow-auto rounded-xl border border-line">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-inset text-left text-xs text-ink-3">
          <tr className="[&>th]:px-3 [&>th]:py-2 [&>th]:font-medium">
            {COLUMN_TITLES.map((t) => (
              <th key={t}>{t}</th>
            ))}
            <th className="text-right!">Orders</th>
            <th className="text-right!">Share</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line [&_td]:px-3 [&_td]:py-2">
          {[...routes]
            .sort((a, b) => b.orders - a.orders)
            .map((r) => (
              <tr key={`${r.band}${r.step}${r.result}`}>
                <td>{NAME[r.band]}</td>
                <td>{NAME[r.step]}</td>
                <td>{NAME[r.result]}</td>
                <td className="text-right tabular-nums">{count(r.orders)}</td>
                <td className="text-right tabular-nums">{percent(r.orders / total, 1)}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}
