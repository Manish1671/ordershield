"use client";

import type { DailyPoint, PincodeRegion, RiskModelInfo } from "@ordershield/shared";
import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { count, percent, shortDate } from "../lib/format";
import { niceTicks, shade } from "../lib/scale";
import { Segmented } from "./ui";

const BANDS = [
  { key: "low", label: "Low risk", color: "var(--low)" },
  { key: "medium", label: "Medium", color: "var(--medium)" },
  { key: "high", label: "High", color: "var(--high)" },
  { key: "unscored", label: "Not scored", color: "var(--unscored)" },
] as const;

/** Width of an element in pixels, so charts draw at real size instead of being stretched. */
function useWidth(): [React.RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => entry && setWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

function Tooltip(props: { x: number; y: number; width: number; children: ReactNode }) {
  const left = Math.min(Math.max(props.x, 96), Math.max(96, props.width - 96));
  return (
    <div
      className="pointer-events-none absolute z-10 w-48 -translate-x-1/2 rounded-xl border border-line bg-surface p-3 text-[13px] shadow-pop"
      style={{ left, top: props.y }}
    >
      {props.children}
    </div>
  );
}

function Swatch({ color }: { color: string }) {
  return (
    <span
      aria-hidden="true"
      className="inline-block size-2.5 shrink-0 rounded-[3px]"
      style={{ background: color }}
    />
  );
}

export function TableToggle({
  table,
  onChange,
}: {
  table: boolean;
  onChange: (t: boolean) => void;
}) {
  return (
    <Segmented
      label="View as"
      value={table ? "table" : "chart"}
      options={[
        { value: "chart", label: "Chart" },
        { value: "table", label: "Table" },
      ]}
      onChange={(v) => onChange(v === "table")}
    />
  );
}

const cell = "px-3 py-2 text-right tabular-nums";

/** Orders per day, stacked by risk band. Hover, or focus and use the arrow keys, for one day. */
export function DailyChart({ points, table = false }: { points: DailyPoint[]; table?: boolean }) {
  const [ref, width] = useWidth();
  const [active, setActive] = useState<number | null>(null);
  const rows = points.map((p) => ({ ...p, unscored: p.total - p.low - p.medium - p.high }));
  const bands = BANDS.filter((b) => b.key !== "unscored" || rows.some((r) => r.unscored > 0));

  if (table) {
    return (
      <div className="max-h-[23rem] overflow-auto rounded-xl border border-line">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-inset text-xs text-ink-3">
            <tr>
              <th className="px-3 py-2 text-left font-medium">Day</th>
              <th className={`${cell} font-medium`}>Orders</th>
              {bands.map((b) => (
                <th key={b.key} className={`${cell} font-medium`}>
                  {b.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {[...rows].reverse().map((r) => (
              <tr key={r.date}>
                <td className="px-3 py-2">{shortDate(r.date)}</td>
                <td className={cell}>{r.total}</td>
                {bands.map((b) => (
                  <td key={b.key} className={cell}>
                    {r[b.key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  const height = 340;
  const pad = { top: 8, bottom: 26, left: 34 };
  const plotW = Math.max(0, width - pad.left);
  const plotH = height - pad.top - pad.bottom;
  const ticks = niceTicks(Math.max(...rows.map((r) => r.total), 1), 5);
  const max = ticks[ticks.length - 1]!;
  const slot = plotW / Math.max(rows.length, 1);
  const bar = Math.max(2, Math.min(24, slot * 0.68));
  const y = (n: number) => pad.top + plotH - (n / max) * plotH;
  const centre = (i: number) => pad.left + slot * (i + 0.5);
  const labelEvery = Math.max(1, Math.ceil(64 / Math.max(slot, 1)));
  const shown = active === null ? null : rows[active];

  function onKeyDown(event: KeyboardEvent) {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (event.key === "Escape") setActive(null);
    if (!move) return;
    event.preventDefault();
    setActive((i) => Math.min(rows.length - 1, Math.max(0, (i ?? rows.length) + move)));
  }

  return (
    <div>
      <div ref={ref} className="relative" style={{ height }}>
        {width > 0 && (
          <svg
            width={width}
            height={height}
            role="img"
            aria-label="Orders per day by risk band. Use the left and right arrow keys to read each day."
            tabIndex={0}
            onKeyDown={onKeyDown}
            onBlur={() => setActive(null)}
            onMouseLeave={() => setActive(null)}
            className="rounded-lg"
          >
            {ticks.map((t) => (
              <g key={t}>
                <line x1={pad.left} x2={width} y1={y(t)} y2={y(t)} stroke="var(--line)" />
                <text
                  x={pad.left - 8}
                  y={y(t)}
                  textAnchor="end"
                  dominantBaseline="middle"
                  fontSize={12}
                  fill="var(--ink-3)"
                >
                  {t}
                </text>
              </g>
            ))}
            {rows.map((r, i) => {
              let base = y(0);
              const segments = bands.filter((b) => r[b.key] > 0);
              return (
                <g key={r.date} onMouseEnter={() => setActive(i)}>
                  <rect
                    x={pad.left + slot * i}
                    y={pad.top}
                    width={slot}
                    height={plotH}
                    fill={active === i ? "var(--track)" : "transparent"}
                    opacity={0.7}
                  />
                  {segments.map((b, j) => {
                    const full = (r[b.key] / max) * plotH;
                    base -= full;
                    const top = j === segments.length - 1;
                    // A 2px gap separates segments; very small ones keep at least 1px of colour.
                    const h = Math.max(1, full - (j === 0 ? 0 : 2));
                    const radius = top ? Math.min(4, bar / 2, h) : 0;
                    const x = centre(i) - bar / 2;
                    return (
                      <path
                        key={b.key}
                        fill={b.color}
                        d={`M${x},${base + h}V${base + radius}q0,${-radius} ${radius},${-radius}h${bar - 2 * radius}q${radius},0 ${radius},${radius}V${base + h}Z`}
                      />
                    );
                  })}
                  {(rows.length - 1 - i) % labelEvery === 0 && centre(i) > pad.left + 14 && (
                    <text
                      x={Math.min(centre(i), width - 20)}
                      y={height - 6}
                      textAnchor="middle"
                      fontSize={12}
                      fill="var(--ink-3)"
                    >
                      {shortDate(r.date)}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        )}
        {shown && active !== null && (
          <Tooltip x={centre(active)} y={8} width={width}>
            <p className="font-medium">{shortDate(shown.date)}</p>
            <p className="mb-2 text-ink-3">
              {shown.total} orders, {shown.cod} COD
            </p>
            {[...bands].reverse().map((b) => (
              <p key={b.key} className="flex items-center gap-2">
                <Swatch color={b.color} />
                {b.label}
                <span className="ml-auto font-medium tabular-nums">{shown[b.key]}</span>
              </p>
            ))}
          </Tooltip>
        )}
      </div>
      <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-ink-2">
        {bands.map((b) => (
          <span key={b.key} className="inline-flex items-center gap-1.5">
            <Swatch color={b.color} />
            {b.label}
          </span>
        ))}
      </p>
    </div>
  );
}

/** One bar for the whole, split by risk band, with the exact counts listed under it. */
export function RiskMix({ counts, total }: { counts: Record<string, number>; total: number }) {
  const parts = BANDS.map((b) => ({ ...b, n: counts[b.key.toUpperCase()] ?? 0 })).filter(
    (b) => b.key !== "unscored" || b.n > 0,
  );
  return (
    <div>
      <div className="flex h-3 gap-0.5" aria-hidden="true">
        {parts
          .filter((p) => p.n > 0)
          .map((p) => (
            <span
              key={p.key}
              className="min-w-1 first:rounded-l-full last:rounded-r-full"
              style={{ flexGrow: p.n, flexBasis: 0, background: p.color }}
            />
          ))}
      </div>
      <dl className="mt-4 flex flex-col gap-2 text-sm">
        {parts.map((p) => (
          <div key={p.key} className="flex items-center gap-2">
            <Swatch color={p.color} />
            <dt className="text-ink-2">{p.label}</dt>
            <dd className="ml-auto tabular-nums">
              <span className="font-medium">{count(p.n)}</span>
              <span className="ml-2 inline-block w-10 text-right text-ink-3">
                {percent(total ? p.n / total : null)}
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Named shares of one total as bars in a single colour. */
export function BarList(props: { total: number; items: { label: string; value: number }[] }) {
  return (
    <dl className="flex flex-col gap-3 text-sm">
      {props.items.map((item) => {
        const share = props.total ? item.value / props.total : 0;
        return (
          <div key={item.label} className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1.5">
            <dt className="text-ink-2">{item.label}</dt>
            <dd className="tabular-nums">
              <span className="font-medium">{count(item.value)}</span>
              <span className="ml-2 inline-block w-10 text-right text-ink-3">
                {percent(props.total ? share : null)}
              </span>
            </dd>
            <span className="col-span-2 h-1.5 rounded-full bg-track" aria-hidden="true">
              <span
                className="block h-full rounded-full bg-brand"
                style={{ width: `${share * 100}%` }}
              />
            </span>
          </div>
        );
      })}
    </dl>
  );
}

/** Trend for a stat tile. Decorative: the daily chart below carries the numbers. */
export function Sparkline({
  values,
  color = "var(--brand)",
}: {
  values: number[];
  color?: string;
}) {
  if (values.length < 2) return null;
  const max = Math.max(...values, 1);
  const pts = values.map(
    (v, i) =>
      `${((i / (values.length - 1)) * 96 + 2).toFixed(1)},${(26 - (v / max) * 22).toFixed(1)}`,
  );
  return (
    <svg viewBox="0 0 100 28" preserveAspectRatio="none" className="h-7 w-full" aria-hidden="true">
      <polygon points={`2,28 ${pts.join(" ")} 98,28`} fill={color} opacity={0.1} />
      <polyline
        points={pts.join(" ")}
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

type HeatMetric = "highRisk" | "rtoRate" | "orders";

/** Fewer delivered or returned orders than this and a region's RTO rate is mostly noise. */
const MIN_OUTCOMES = 5;

const HEAT: Record<HeatMetric, { label: string; value: (r: PincodeRegion) => number | null }> = {
  highRisk: { label: "High-risk share", value: (r) => (r.orders ? r.highRisk / r.orders : null) },
  rtoRate: {
    label: "RTO rate",
    value: (r) => (r.delivered + r.rto >= MIN_OUTCOMES ? r.rtoRate : null),
  },
  orders: { label: "Orders", value: (r) => r.orders },
};

/**
 * One tile per 3-digit PIN region, grouped by state and shaded by the chosen measure. Regions
 * without enough data are hatched rather than shaded as zero.
 */
export function PincodeHeatmap({ regions }: { regions: PincodeRegion[] }) {
  const [metric, setMetric] = useState<HeatMetric>("highRisk");
  const [active, setActive] = useState<PincodeRegion | null>(null);
  const { value } = HEAT[metric];
  const show = (v: number) => (metric === "orders" ? count(v) : percent(v));
  const max = Math.max(...regions.map((r) => value(r) ?? 0), 0);

  const byState = new Map<string, PincodeRegion[]>();
  for (const r of regions) byState.set(r.state, [...(byState.get(r.state) ?? []), r]);
  const volume = (list: PincodeRegion[]) => list.reduce((n, r) => n + r.orders, 0);
  const states = [...byState.entries()].sort((a, b) => volume(b[1]) - volume(a[1]));

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <Segmented
          label="Shade regions by"
          value={metric}
          options={(Object.keys(HEAT) as HeatMetric[]).map((m) => ({
            value: m,
            label: HEAT[m].label,
          }))}
          onChange={setMetric}
        />
        <p className="flex items-center gap-2 text-xs tabular-nums text-ink-3">
          {metric === "orders" ? "0" : "0%"}
          <span className="flex" aria-hidden="true">
            {[1, 2, 3, 4, 5].map((s) => (
              <span key={s} className="h-3 w-6" style={{ background: `var(--heat-${s})` }} />
            ))}
          </span>
          {show(max)}
        </p>
      </div>
      <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {states.map(([state, list]) => (
          <div key={state}>
            <p className="mb-1.5 flex justify-between text-[13px]">
              <span className="font-medium">{state}</span>
              <span className="tabular-nums text-ink-3">{count(volume(list))} orders</span>
            </p>
            <div className="flex flex-wrap gap-1">
              {list.map((r) => {
                const v = value(r);
                const step = v === null ? 0 : shade(v, max);
                return (
                  <button
                    key={r.prefix}
                    type="button"
                    onMouseEnter={() => setActive(r)}
                    onFocus={() => setActive(r)}
                    aria-label={`PIN ${r.prefix}, ${HEAT[metric].label}: ${v === null ? "not enough data" : show(v)}`}
                    className={`label-type flex h-12 w-[3.4rem] flex-col items-center justify-center rounded-md leading-none tabular-nums ${step ? "" : "hatched text-ink-3"} ${active === r ? "outline-2 outline-offset-1 outline-ink" : ""}`}
                    style={
                      step
                        ? {
                            background: `var(--heat-${step})`,
                            color: step > 3 ? "var(--heat-ink-high)" : "var(--heat-ink-low)",
                          }
                        : undefined
                    }
                  >
                    <span className="text-xs">{r.prefix}</span>
                    <span className="mt-1 text-[15px]">{v === null ? "–" : show(v)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-5 rounded-xl bg-inset px-4 py-3 text-sm text-ink-2" aria-live="polite">
        {active ? (
          <>
            <span className="font-medium text-ink">
              PIN {active.prefix}xxx, {active.state}.
            </span>{" "}
            {count(active.orders)} orders, {active.highRisk} high risk.{" "}
            {active.delivered + active.rto > 0
              ? `${active.rto} of ${active.rto + active.delivered} shipped orders came back (${percent(active.rtoRate)}).`
              : "No deliveries or returns recorded yet."}
          </>
        ) : metric === "rtoRate" ? (
          `Hatched regions have fewer than ${MIN_OUTCOMES} delivered or returned orders. Point at a region for its numbers.`
        ) : (
          "Each tile is a PIN region: every code starting with those three digits. Point at one for its numbers."
        )}
      </p>
    </div>
  );
}

type Calibration = NonNullable<RiskModelInfo["model"]>["metrics"]["model"]["calibration"];

/** Predicted against actual RTO for groups of held-out orders; on the line is a perfect estimate. */
export function CalibrationChart({ groups, table }: { groups: Calibration; table: boolean }) {
  const [ref, width] = useWidth();
  const [active, setActive] = useState<number | null>(null);

  if (table) {
    return (
      <table className="w-full text-sm">
        <thead className="text-xs text-ink-3">
          <tr>
            <th className="py-2 text-left font-medium">Group</th>
            <th className={`${cell} font-medium`}>Orders</th>
            <th className={`${cell} font-medium`}>Predicted</th>
            <th className={`${cell} font-medium`}>Actual</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {groups.map((g, i) => (
            <tr key={i}>
              <td className="py-2">
                {i + 1} of {groups.length}
              </td>
              <td className={cell}>{g.n}</td>
              <td className={cell}>{percent(g.predicted, 1)}</td>
              <td className={cell}>{percent(g.observed, 1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  const height = 400;
  const pad = { top: 28, right: 12, bottom: 44, left: 44 };
  const ticks = niceTicks(Math.max(...groups.flatMap((g) => [g.predicted, g.observed])) * 100);
  const max = ticks[ticks.length - 1]! / 100;
  const x = (v: number) => pad.left + (v / max) * (width - pad.left - pad.right);
  const y = (v: number) => height - pad.bottom - (v / max) * (height - pad.top - pad.bottom);
  const shown = active === null ? null : groups[active];
  return (
    <div ref={ref} className="relative" style={{ height }}>
      {width > 0 && (
        <svg width={width} height={height} role="group" aria-label="Predicted against actual RTO">
          {ticks.map((t) => (
            <g key={t} fontSize={12} fill="var(--ink-3)">
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={y(t / 100)}
                y2={y(t / 100)}
                stroke="var(--line)"
              />
              <text x={pad.left - 8} y={y(t / 100)} textAnchor="end" dominantBaseline="middle">
                {t}%
              </text>
              <text x={x(t / 100)} y={height - pad.bottom + 18} textAnchor="middle">
                {t}%
              </text>
            </g>
          ))}
          <text
            x={(width + pad.left) / 2}
            y={height - 6}
            textAnchor="middle"
            fontSize={12}
            fill="var(--ink-3)"
          >
            Predicted RTO
          </text>
          <text x={0} y={10} fontSize={12} fill="var(--ink-3)">
            Actual RTO
          </text>
          <line
            x1={x(0)}
            y1={y(0)}
            x2={x(max)}
            y2={y(max)}
            stroke="var(--ink-3)"
            strokeWidth={1.5}
            strokeDasharray="6 4"
          />
          <polyline
            points={groups.map((g) => `${x(g.predicted)},${y(g.observed)}`).join(" ")}
            fill="none"
            stroke="var(--brand)"
            strokeWidth={2}
            strokeLinejoin="round"
          />
          {groups.map((g, i) => (
            <g
              key={i}
              tabIndex={0}
              role="img"
              aria-label={`Group ${i + 1}: predicted ${percent(g.predicted, 1)}, actual ${percent(g.observed, 1)}`}
              onMouseEnter={() => setActive(i)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
            >
              <circle cx={x(g.predicted)} cy={y(g.observed)} r={16} fill="transparent" />
              <circle
                cx={x(g.predicted)}
                cy={y(g.observed)}
                r={6}
                fill="var(--brand)"
                stroke="var(--surface)"
                strokeWidth={2}
              />
            </g>
          ))}
        </svg>
      )}
      {shown && (
        <Tooltip
          x={x(shown.predicted)}
          y={y(shown.observed) > 130 ? y(shown.observed) - 112 : y(shown.observed) + 16}
          width={width}
        >
          <p className="font-medium">
            Group {active! + 1} of {groups.length}, {shown.n} orders
          </p>
          <p className="mt-1 flex justify-between text-ink-2">
            Predicted <span className="tabular-nums">{percent(shown.predicted, 1)}</span>
          </p>
          <p className="flex justify-between text-ink-2">
            Actual <span className="tabular-nums">{percent(shown.observed, 1)}</span>
          </p>
        </Tooltip>
      )}
    </div>
  );
}

/** Bars either side of zero: right raises the RTO estimate, left lowers it. */
export function CoefficientBars({ items }: { items: { label: string; value: number }[] }) {
  const max = Math.max(...items.map((i) => Math.abs(i.value)), 0.01);
  return (
    <div>
      <p className="mb-3 flex gap-5 text-[13px] text-ink-2">
        <span className="inline-flex items-center gap-1.5">
          <Swatch color="var(--low)" /> Lowers the estimate
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Swatch color="var(--high)" /> Raises it
        </span>
      </p>
      <ul className="flex flex-col gap-2.5 text-sm">
        {items.map(({ label, value }) => (
          <li key={label} className="grid grid-cols-[minmax(0,11rem)_1fr_3rem] items-center gap-3">
            <span className="truncate text-ink-2" title={label}>
              {label}
            </span>
            <span className="relative h-3" aria-hidden="true">
              <span className="absolute inset-y-[-5px] left-1/2 w-px bg-line-strong" />
              <span
                className={`absolute inset-y-0 ${value >= 0 ? "left-1/2 rounded-r" : "right-1/2 rounded-l"}`}
                style={{
                  width: `${(Math.abs(value) / max) * 48}%`,
                  background: value >= 0 ? "var(--high)" : "var(--low)",
                }}
              />
            </span>
            <span className="text-right tabular-nums">
              {value > 0 ? "+" : value < 0 ? "−" : ""}
              {Math.abs(value).toFixed(2)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
