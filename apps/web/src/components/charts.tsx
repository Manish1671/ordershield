"use client";

import type { DailyPoint, PincodeRegion } from "@ordershield/shared";
import { useState } from "react";
import { percent } from "../lib/format";

const BAND_COLORS = { high: "#dc2626", medium: "#f59e0b", low: "#10b981", unscored: "#cbd5e1" };

/** Daily orders as stacked bars by risk band (unscored on top). */
export function DailyChart({ points }: { points: DailyPoint[] }) {
  const [hover, setHover] = useState<DailyPoint | null>(null);
  const max = Math.max(1, ...points.map((p) => p.total));
  const width = 720;
  const height = 180;
  const gap = 2;
  const bar = Math.max(2, width / Math.max(points.length, 1) - gap);
  const y = (n: number) => (n / max) * (height - 4);
  return (
    <div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-48 w-full"
        role="img"
        aria-label="Orders per day by risk band"
      >
        {points.map((p, i) => {
          const x = i * (bar + gap);
          const unscored = p.total - p.low - p.medium - p.high;
          let base = height;
          const segments = [
            { n: p.low, color: BAND_COLORS.low },
            { n: p.medium, color: BAND_COLORS.medium },
            { n: p.high, color: BAND_COLORS.high },
            { n: unscored, color: BAND_COLORS.unscored },
          ];
          return (
            <g key={p.date} onMouseEnter={() => setHover(p)} onMouseLeave={() => setHover(null)}>
              <rect x={x} y={0} width={bar} height={height} fill="transparent" />
              {segments.map((s, j) => {
                if (s.n === 0) return null;
                const h = y(s.n);
                base -= h;
                return <rect key={j} x={x} y={base} width={bar} height={h} fill={s.color} rx={1} />;
              })}
            </g>
          );
        })}
      </svg>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span className="flex gap-3">
          <Legend color={BAND_COLORS.low} label="Low" />
          <Legend color={BAND_COLORS.medium} label="Medium" />
          <Legend color={BAND_COLORS.high} label="High" />
          <Legend color={BAND_COLORS.unscored} label="Not scored" />
        </span>
        <span className="tabular-nums">
          {hover
            ? `${hover.date}: ${hover.total} orders (${hover.cod} COD, ${hover.high} high risk)`
            : `${points[0]?.date ?? ""} → ${points.at(-1)?.date ?? ""}`}
        </span>
      </div>
    </div>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1">
      <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: color }} />
      {label}
    </span>
  );
}

/** Horizontal share bar with label and count. */
export function ShareBar(props: { label: string; value: number; total: number; color: string }) {
  const share = props.total > 0 ? props.value / props.total : 0;
  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="w-28 shrink-0 text-slate-600">{props.label}</span>
      <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100">
        <span
          className="block h-full rounded-full"
          style={{ width: `${share * 100}%`, background: props.color }}
        />
      </span>
      <span className="w-20 shrink-0 text-right tabular-nums text-slate-700">
        {props.value}{" "}
        <span className="text-slate-400">({percent(props.total ? share : null)})</span>
      </span>
    </div>
  );
}

type HeatMetric = "highRisk" | "rtoRate" | "orders";

/**
 * PIN-region heatmap: one tile per 3-digit PIN prefix, grouped by state, shaded by the chosen
 * metric. A tile with no data for the metric (e.g. no outcomes yet) is hatched, not shaded as 0.
 */
export function PincodeHeatmap({ regions }: { regions: PincodeRegion[] }) {
  const [metric, setMetric] = useState<HeatMetric>("highRisk");
  const value = (r: PincodeRegion): number | null =>
    metric === "orders" ? r.orders : metric === "highRisk" ? r.highRisk / r.orders : r.rtoRate;
  const maxOrders = Math.max(1, ...regions.map((r) => r.orders));
  const intensity = (r: PincodeRegion) => {
    const v = value(r);
    if (v === null) return null;
    return metric === "orders" ? v / maxOrders : v;
  };
  const byState = new Map<string, PincodeRegion[]>();
  for (const r of regions) byState.set(r.state, [...(byState.get(r.state) ?? []), r]);
  const states = [...byState.entries()].sort(
    (a, b) => b[1].reduce((n, r) => n + r.orders, 0) - a[1].reduce((n, r) => n + r.orders, 0),
  );
  const label = { highRisk: "High-risk share", rtoRate: "RTO rate", orders: "Order volume" }[
    metric
  ];

  return (
    <div>
      <div className="mb-4 flex gap-1 text-xs">
        {(["highRisk", "rtoRate", "orders"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMetric(m)}
            className={`rounded-md px-2.5 py-1 ${metric === m ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700"}`}
          >
            {{ highRisk: "High-risk share", rtoRate: "RTO rate", orders: "Volume" }[m]}
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-3">
        {states.map(([state, list]) => (
          <div key={state} className="flex flex-wrap items-center gap-1.5">
            <span className="w-36 shrink-0 truncate text-xs text-slate-600" title={state}>
              {state}
            </span>
            {list.map((r) => {
              const t = intensity(r);
              const v = value(r);
              return (
                <span
                  key={r.prefix}
                  title={`PIN ${r.prefix}xxx · ${r.orders} orders · ${r.highRisk} high risk · RTO ${percent(r.rtoRate)} (${r.rto}/${r.rto + r.delivered} shipped)`}
                  className="flex h-11 w-14 flex-col items-center justify-center rounded text-[11px] font-medium leading-tight tabular-nums"
                  style={
                    t === null
                      ? {
                          background:
                            "repeating-linear-gradient(45deg,#f1f5f9,#f1f5f9 4px,#e2e8f0 4px,#e2e8f0 8px)",
                          color: "#64748b",
                        }
                      : {
                          background: `rgba(220, 38, 38, ${0.08 + t * 0.85})`,
                          color: t > 0.5 ? "white" : "#7f1d1d",
                        }
                  }
                >
                  <span className="text-[9px] font-normal opacity-70">{r.prefix}</span>
                  {metric === "orders" ? r.orders : v === null ? "–" : percent(v)}
                </span>
              );
            })}
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-slate-500">
        Shading: {label.toLowerCase()} per 3-digit PIN region. Hatched = no data yet (for RTO rate,
        no delivered or returned orders recorded). Hover a tile for details.
      </p>
    </div>
  );
}
