"use client";

import type { PincodeRegion } from "@ordershield/shared";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { type KeyboardEvent, type ReactNode, useMemo, useState } from "react";
import { count, percent } from "../lib/format";
import { STATE_TILES } from "../lib/india";
import {
  byState,
  type MapMetric,
  metricValue,
  MIN_OUTCOMES,
  type StateSummary,
} from "../lib/risk-map";
import { shade } from "../lib/scale";
import { Segmented } from "./ui";

const METRICS: { value: MapMetric; label: string }[] = [
  { value: "highRisk", label: "High-risk share" },
  { value: "rtoRate", label: "RTO rate" },
  { value: "orders", label: "Orders" },
];

const show = (metric: MapMetric, v: number) => (metric === "orders" ? count(v) : percent(v));

function shadeStyle(step: number) {
  return step
    ? {
        background: `var(--heat-${step})`,
        color: step > 3 ? "var(--heat-ink-high)" : "var(--heat-ink-low)",
      }
    : undefined;
}

/** Tile map of India: pick a state to see its PIN regions. */
export function RiskMap({ regions }: { regions: PincodeRegion[] }) {
  const [metric, setMetric] = useState<MapMetric>("highRisk");
  const { states, unplaced } = useMemo(() => byState(regions), [regions]);
  const busiest = [...states.values()].sort((a, b) => b.orders - a.orders)[0];
  const [picked, setPicked] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const shown = states.get(hovered ?? picked ?? "") ?? states.get(picked ?? "") ?? busiest;
  const max = Math.max(...[...states.values()].map((s) => metricValue(metric, s) ?? 0), 0);

  /** Arrow keys move to the nearest state with orders in that direction. */
  function onKeyDown(event: KeyboardEvent, code: string) {
    const [dx, dy] = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }[event.key] ?? [0, 0];
    if (!dx && !dy) return;
    event.preventDefault();
    const from = STATE_TILES.find((t) => t.code === code)!;
    const next = STATE_TILES.filter((t) => states.has(t.code))
      .map((t) => {
        const ahead = (t.col - from.col) * dx! + (t.row - from.row) * dy!;
        const aside = Math.abs((t.col - from.col) * dy!) + Math.abs((t.row - from.row) * dx!);
        return { code: t.code, ahead, cost: ahead + aside * 2 };
      })
      .filter((t) => t.ahead > 0)
      .sort((a, b) => a.cost - b.cost)[0];
    if (next) document.getElementById(`state-${next.code}`)?.focus();
  }

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <Segmented label="Shade states by" value={metric} options={METRICS} onChange={setMetric} />
        <p className="flex items-center gap-2 text-xs tabular-nums text-ink-3">
          {show(metric, 0)}
          <span className="flex" aria-hidden="true">
            {[1, 2, 3, 4, 5].map((s) => (
              <span
                key={s}
                className="h-3 w-6 first:rounded-l last:rounded-r"
                style={{ background: `var(--heat-${s})` }}
              />
            ))}
          </span>
          {show(metric, max)}
        </p>
      </div>
      <div className="grid gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,30rem)_minmax(0,1fr)]">
        <div
          role="group"
          aria-label="Map of India by state. Arrow keys move between states."
          onMouseLeave={() => setHovered(null)}
          className="grid grid-cols-8 gap-1 self-start sm:gap-1.5"
        >
          {STATE_TILES.map((t) => {
            const s = states.get(t.code);
            const v = s ? metricValue(metric, s) : null;
            const step = v === null ? 0 : shade(v, max);
            const place = { gridColumn: t.col, gridRow: t.row };
            if (!s) {
              return (
                <span
                  key={t.code}
                  title={`${t.name}: no orders`}
                  style={place}
                  className="label-type grid aspect-square place-items-center rounded-md border border-line text-xs text-ink-3 sm:rounded-lg"
                >
                  {t.code}
                </span>
              );
            }
            return (
              <button
                key={t.code}
                id={`state-${t.code}`}
                type="button"
                aria-pressed={shown?.code === t.code}
                aria-label={`${t.name}, ${v === null ? "not enough data" : show(metric, v)}`}
                onMouseEnter={() => setHovered(t.code)}
                onFocus={() => setPicked(t.code)}
                onClick={() => setPicked(t.code)}
                onKeyDown={(e) => onKeyDown(e, t.code)}
                style={{ ...place, ...shadeStyle(step) }}
                className={`label-type flex aspect-square flex-col items-center justify-center rounded-md leading-none transition-[background-color,scale] duration-200 sm:rounded-lg ${step ? "" : "hatched text-ink-2"} ${shown?.code === t.code ? "z-10 scale-110 shadow-pop outline-2 outline-offset-1 outline-ink" : ""}`}
              >
                <span className="text-xs">{t.code}</span>
                <span className="mt-0.5 text-[13px] font-semibold tabular-nums sm:mt-1 sm:text-base">
                  {v === null ? "–" : show(metric, v)}
                </span>
              </button>
            );
          })}
        </div>
        {shown && (
          <StatePanel state={shown} metric={metric} max={max}>
            <Ranking
              states={[...states.values()]}
              metric={metric}
              current={shown.code}
              onPick={setPicked}
            />
          </StatePanel>
        )}
      </div>
      <p className="mt-5 text-[13px] leading-relaxed text-ink-3">
        One square per state or union territory, placed roughly where it is. Outlined squares had no
        orders.
        {metric === "rtoRate" &&
          ` Hatched ones have fewer than ${MIN_OUTCOMES} delivered or returned orders, too few for a rate.`}
        {unplaced > 0 && ` ${count(unplaced)} orders have a state name we could not place.`}
      </p>
    </div>
  );
}

/** The highest states by the chosen measure: an order that shades alone do not show. */
function Ranking(props: {
  states: StateSummary[];
  metric: MapMetric;
  current: string;
  onPick: (code: string) => void;
}) {
  const top = props.states
    .map((s) => ({ ...s, value: metricValue(props.metric, s) ?? 0 }))
    .filter((s) => s.value > 0)
    .sort((a, b) => b.value - a.value || b.orders - a.orders)
    .slice(0, 5);
  if (top.length < 2) return null;
  return (
    <div className="mt-6">
      <p className="mb-1.5 text-sm text-ink-2">
        {props.metric === "orders" ? "Most orders" : "Highest states"}
      </p>
      <ol>
        {top.map((s) => (
          <li key={s.code}>
            <button
              type="button"
              onClick={() => props.onPick(s.code)}
              className="-mx-2 grid w-[calc(100%+1rem)] grid-cols-[8.5rem_minmax(0,1fr)_3rem] items-center gap-3 rounded-md px-2 py-1 text-left text-sm hover:bg-inset"
            >
              <span className={`truncate ${s.code === props.current ? "font-semibold" : ""}`}>
                {s.name}
              </span>
              <span className="h-2 rounded-full bg-track" aria-hidden="true">
                <span
                  className="block h-full rounded-full bg-brand transition-[width] duration-500"
                  style={{ width: `${(s.value / top[0]!.value) * 100}%` }}
                />
              </span>
              <span className="text-right font-medium tabular-nums">
                {show(props.metric, s.value)}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

function StatePanel(props: {
  state: StateSummary;
  metric: MapMetric;
  max: number;
  children: ReactNode;
}) {
  const { state, metric, max } = props;
  const shipped = state.delivered + state.rto;
  const facts = [
    {
      label: "Orders",
      value: count(state.orders),
      note: `${percent(state.cod / state.orders)} COD`,
    },
    {
      label: "High risk",
      value: percent(state.highRisk / state.orders),
      note: `${count(state.highRisk)} orders`,
    },
    {
      label: "Returned",
      value: shipped >= MIN_OUTCOMES ? percent(state.rto / shipped) : "–",
      note: shipped ? `${state.rto} of ${shipped} shipped` : "Nothing recorded yet",
    },
  ];
  return (
    <div className="flex min-w-0 flex-col">
      <h3 className="display text-3xl leading-none" aria-live="polite">
        {state.name}
      </h3>
      <dl className="mt-5 grid grid-cols-3 gap-4 border-y border-line py-4">
        {facts.map((f) => (
          <div key={f.label} className="min-w-0">
            <dt className="text-[13px] text-ink-3">{f.label}</dt>
            <dd>
              <span className="display block text-3xl leading-tight tabular-nums">{f.value}</span>
              <span className="text-[13px] text-ink-3">{f.note}</span>
            </dd>
          </div>
        ))}
      </dl>
      <p className="mb-2.5 mt-5 text-sm text-ink-2">PIN regions, busiest first</p>
      <ul className="flex max-h-28 flex-wrap content-start gap-1.5 overflow-y-auto">
        {state.regions.map((r) => {
          const v = metricValue(metric, r);
          const step = v === null ? 0 : shade(v, max);
          return (
            <li
              key={r.prefix}
              title={`PIN ${r.prefix}xxx: ${count(r.orders)} orders, ${r.highRisk} high risk, ${r.rto} of ${r.rto + r.delivered} returned`}
              style={shadeStyle(step)}
              className={`label-type flex h-12 w-14 flex-col items-center justify-center rounded-md leading-none tabular-nums ${step ? "" : "hatched text-ink-2"}`}
            >
              <span className="text-xs">{r.prefix}</span>
              <span className="mt-1 text-[15px] font-semibold">
                {v === null ? "–" : show(metric, v)}
              </span>
            </li>
          );
        })}
      </ul>
      {props.children}
      <Link
        href={`/orders?state=${encodeURIComponent(state.regions[0]!.state)}`}
        className="mt-auto inline-flex items-center gap-1.5 self-start pt-5 text-sm font-medium text-brand-ink hover:underline"
      >
        See the orders going to {state.name}
        <ArrowRight className="size-4" aria-hidden="true" />
      </Link>
    </div>
  );
}
