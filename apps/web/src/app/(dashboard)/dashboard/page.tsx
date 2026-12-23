"use client";

import type {
  AnalyticsOverview,
  OrderListResponse,
  PincodeHeatmap as Heatmap,
} from "@ordershield/shared";
import { ArrowRight, CheckCircle2, Map, Store } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import { BarList, DailyChart, Sparkline, TableToggle } from "../../../components/charts";
import { FlowChart } from "../../../components/flow-chart";
import { PageHeader } from "../../../components/page-header";
import { RiskMap } from "../../../components/risk-map";
import { Tween } from "../../../components/tween";
import {
  buttonClass,
  Card,
  Empty,
  ErrorNote,
  RiskBadge,
  Segmented,
  Skeleton,
} from "../../../components/ui";
import { count, percent, rupees } from "../../../lib/format";
import { useApi } from "../../../lib/use-api";

const RANGES = [7, 30, 90].map((d) => ({ value: d, label: `${d} days` }));

export default function OverviewPage() {
  const [days, setDays] = useState(30);
  const overview = useApi<AnalyticsOverview>(`/analytics/overview?days=${days}`, { every: 30_000 });
  const heatmap = useApi<Heatmap>(`/analytics/pincodes?days=${days}`);
  const o = overview.data;

  return (
    <>
      <PageHeader
        title="Overview"
        subtitle="Counted from the orders stored for your brand. Demo brands hold synthetic orders."
        actions={<Segmented label="Period" value={days} options={RANGES} onChange={setDays} />}
      />
      <ErrorNote>{overview.error}</ErrorNote>
      {!o ? (
        overview.loading && <OverviewSkeleton />
      ) : o.orders.total === 0 ? (
        <Card>
          <Empty
            icon={Store}
            title={`No orders in the last ${days} days`}
            action={
              <Link href="/integrations" className={buttonClass()}>
                Connect a store
              </Link>
            }
          >
            Orders appear here as soon as a connected store sends its first webhook. You can also
            run the simulator to try it with synthetic orders.
          </Empty>
        </Card>
      ) : (
        <div
          className={`flex flex-col gap-5 transition-opacity ${overview.loading ? "opacity-60" : ""}`}
        >
          <KeyNumbers o={o} />
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
            <EveryOrder o={o} />
            <WaitingForYou total={o.statuses.ON_HOLD} />
          </div>
          <Card
            title="Where risk comes from"
            description="Orders in this period, by delivery address"
          >
            {heatmap.data && heatmap.data.regions.length > 0 ? (
              <RiskMap regions={heatmap.data.regions} />
            ) : heatmap.loading ? (
              <Skeleton className="h-96" />
            ) : (
              <Empty icon={Map} title="No regions yet" />
            )}
            <ErrorNote>{heatmap.error}</ErrorNote>
          </Card>
          <Savings o={o} />
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
            <OrdersPerDay o={o} />
            <div className="flex flex-col gap-5">
              <Card
                title="Customer replies"
                description={`${count(o.verification.sent)} customers asked`}
              >
                <BarList
                  total={o.verification.sent}
                  items={[
                    { label: "Confirmed", value: o.verification.confirmed },
                    { label: "Fixed their address", value: o.verification.addressUpdated },
                    { label: "Cancelled", value: o.verification.cancelled },
                    { label: "No reply in time", value: o.verification.expired },
                    { label: "Still waiting", value: o.verification.open },
                  ]}
                />
              </Card>
              <Prepaid o={o} />
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/** Where each order in the period went, from its score to its delivery. */
function EveryOrder({ o }: { o: AnalyticsOverview }) {
  const [table, setTable] = useState(false);
  return (
    <Card
      title="Where every order went"
      description="From its score to the customer's door"
      actions={<TableToggle table={table} onChange={setTable} />}
    >
      <FlowChart routes={o.flow} table={table} />
    </Card>
  );
}

function KeyNumbers({ o }: { o: AnalyticsOverview }) {
  const { outcomes, verification } = o;
  return (
    <section
      aria-label="Key numbers"
      className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line shadow-card xl:grid-cols-4"
    >
      <KeyNumber
        label="Orders"
        value={<Tween value={o.orders.total} format={whole} />}
        note={`${rupees(o.orders.amountPaise)}, ${percent(o.orders.cod / o.orders.total)} COD`}
        trend={<Sparkline values={o.daily.map((d) => d.total)} />}
      />
      <KeyNumber
        label="High risk"
        value={<Tween value={o.riskBands.HIGH} format={whole} />}
        note={`${percent(o.riskBands.HIGH / o.orders.total)} of orders`}
        trend={<Sparkline values={o.daily.map((d) => d.high)} color="var(--high)" />}
      />
      <KeyNumber
        label="Customers who replied"
        value={<Share value={verification.responseRate} />}
        note={`${count(verification.sent)} asked, ${verification.open} still waiting`}
        trend={<Meter value={verification.responseRate} color="var(--brand)" />}
      />
      <KeyNumber
        label="Returned to origin"
        value={<Share value={outcomes.rtoRate} digits={1} />}
        note={
          outcomes.rtoRate === null
            ? "No deliveries or returns recorded yet"
            : `${outcomes.rto} of ${outcomes.rto + outcomes.delivered} shipped, COD ${percent(outcomes.codRtoRate, 1)}`
        }
        trend={<Meter value={outcomes.rtoRate} color="var(--high)" />}
      />
    </section>
  );
}

const whole = (n: number) => count(Math.round(n));

function Share({ value, digits = 0 }: { value: number | null; digits?: number }) {
  if (value === null) return "–";
  return <Tween value={value} format={(n) => percent(n, digits)} />;
}

function KeyNumber(props: { label: string; value: ReactNode; note: string; trend: ReactNode }) {
  return (
    <div className="flex flex-col bg-surface p-4 sm:p-5">
      <p className="text-sm text-ink-2">{props.label}</p>
      <p className="display mt-1 text-[2rem] leading-none tabular-nums sm:text-[2.5rem]">
        {props.value}
      </p>
      <p className="mb-4 mt-1.5 text-[13px] leading-snug text-ink-3">{props.note}</p>
      <div className="mt-auto flex h-7 items-end">{props.trend}</div>
    </div>
  );
}

function Meter({ value, color }: { value: number | null; color: string }) {
  return (
    <span className="block h-1.5 w-full rounded-full bg-track" aria-hidden="true">
      <span
        className="block h-full rounded-full transition-[width] duration-500"
        style={{ width: `${(value ?? 0) * 100}%`, background: color }}
      />
    </span>
  );
}

function OrdersPerDay({ o }: { o: AnalyticsOverview }) {
  const [table, setTable] = useState(false);
  return (
    <Card title="Orders per day" actions={<TableToggle table={table} onChange={setTable} />}>
      <DailyChart points={o.daily} table={table} />
    </Card>
  );
}

/** Orders on hold: the only ones that need a person. */
function WaitingForYou({ total }: { total: number }) {
  const { data, loading } = useApi<OrderListResponse>("/orders?status=ON_HOLD&limit=6", {
    every: 15_000,
  });
  const items = data?.items ?? [];
  return (
    <Card
      flush
      title="Waiting for your decision"
      description={total > 0 ? `${count(total)} on hold in this period` : undefined}
      className="flex flex-col"
    >
      {loading && !data ? (
        <div className="flex flex-col gap-3 px-5 pb-5">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-11" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <Empty icon={CheckCircle2} title="Nothing on hold">
          Orders your rules hold for review show up here.
        </Empty>
      ) : (
        <>
          <ul className="divide-y divide-line border-t border-line">
            {items.map((item) => (
              <li key={item.id}>
                <Link
                  href={`/orders/${item.id}`}
                  className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm hover:bg-inset"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">
                      {item.orderNumber ?? item.externalId}
                    </span>
                    <span className="block truncate text-[13px] text-ink-3">
                      {rupees(item.amountPaise)}, {item.city}
                    </span>
                  </span>
                  <RiskBadge risk={item.risk} />
                </Link>
              </li>
            ))}
          </ul>
          <Link
            href="/orders?status=ON_HOLD"
            className="mt-auto flex items-center gap-1.5 border-t border-line px-5 py-3 text-sm font-medium text-brand-ink hover:bg-inset"
          >
            See all orders on hold
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </>
      )}
    </Card>
  );
}

function Prepaid({ o }: { o: AnalyticsOverview }) {
  const { offered, converted, conversionRate, collectedPaise, discountPaise } = o.prepaid;
  return (
    <Card title="COD to prepaid" description="Discounts offered for paying online">
      <p className="flex items-baseline gap-2">
        <span className="display text-4xl leading-none tabular-nums">
          {percent(conversionRate)}
        </span>
        <span className="text-sm text-ink-3">
          {count(converted)} of {count(offered)} offers paid
        </span>
      </p>
      <dl className="mt-5 divide-y divide-line border-t border-line text-sm">
        <div className="flex justify-between py-2.5">
          <dt className="text-ink-2">Collected before shipping</dt>
          <dd className="font-medium tabular-nums">{rupees(collectedPaise)}</dd>
        </div>
        <div className="flex justify-between py-2.5">
          <dt className="text-ink-2">Discounts given</dt>
          <dd className="font-medium tabular-nums">{rupees(discountPaise)}</dd>
        </div>
      </dl>
    </Card>
  );
}

function Savings({ o }: { o: AnalyticsOverview }) {
  const { estimatedPaise, riskyCancelledBeforeShip: cancelled, rtoCostRupees, formula } = o.savings;
  return (
    <section className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 rounded-2xl bg-[#1d2f8c] px-6 py-5 text-white">
      <div>
        <p className="text-sm text-white/80">Return shipping avoided (estimate)</p>
        <p className="display mt-1 text-4xl leading-none tabular-nums">
          {estimatedPaise === null ? "Not set up yet" : rupees(estimatedPaise)}
        </p>
      </div>
      {estimatedPaise === null ? (
        <>
          <p className="max-w-[52ch] flex-1 text-sm leading-relaxed text-white/85">
            {cancelled} risky COD orders were cancelled before shipping. Add what one return costs
            you to see the estimate. OrderShield never assumes a figure.
          </p>
          <Link
            href="/settings"
            className="inline-flex h-10 items-center rounded-lg bg-white px-4 text-sm font-medium text-[#1d2f8c] hover:bg-white/90"
          >
            Add your cost
          </Link>
        </>
      ) : (
        <p className="max-w-[60ch] text-sm leading-relaxed text-white/85">
          {cancelled} × ₹{rtoCostRupees}. {formula}. An estimate: some of these orders might have
          been delivered.
        </p>
      )}
    </section>
  );
}

function OverviewSkeleton() {
  return (
    <div role="status" aria-label="Loading overview" className="flex flex-col gap-5">
      <Skeleton className="h-40 rounded-2xl" />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Skeleton className="h-96 rounded-2xl" />
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    </div>
  );
}
