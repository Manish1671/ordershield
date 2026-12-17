"use client";

import type { AnalyticsOverview, PincodeHeatmap as Heatmap } from "@ordershield/shared";
import Link from "next/link";
import { useState } from "react";
import { DailyChart, PincodeHeatmap, ShareBar } from "../../../components/charts";
import { Card, Empty, ErrorNote, PageHeader, Stat } from "../../../components/ui";
import { count, percent, rupees } from "../../../lib/format";
import { useApi } from "../../../lib/use-api";

const RANGES = [7, 30, 90] as const;

export default function OverviewPage() {
  const [days, setDays] = useState<number>(30);
  const overview = useApi<AnalyticsOverview>(`/analytics/overview?days=${days}`);
  const heatmap = useApi<Heatmap>(`/analytics/pincodes?days=${days}`);
  const o = overview.data;

  return (
    <>
      <PageHeader
        title="Overview"
        subtitle="Counted from the orders stored for your brand. Demo data is synthetic."
        actions={
          <div className="flex gap-1 rounded-lg bg-slate-100 p-1 text-sm">
            {RANGES.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={`rounded-md px-3 py-1 ${days === d ? "bg-white font-medium shadow-sm" : "text-slate-600"}`}
              >
                {d} days
              </button>
            ))}
          </div>
        }
      />
      <ErrorNote>{overview.error}</ErrorNote>
      {!o ? (
        overview.loading && <p className="text-sm text-slate-500">Loading…</p>
      ) : o.orders.total === 0 ? (
        <Card>
          <Empty>
            No orders in the last {days} days. Connect a store on{" "}
            <Link href="/integrations" className="underline">
              Stores &amp; API keys
            </Link>{" "}
            or run the simulator.
          </Empty>
        </Card>
      ) : (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat
              label="Orders"
              value={count(o.orders.total)}
              hint={`${rupees(o.orders.amountPaise)} · ${percent(o.orders.cod / o.orders.total)} COD`}
            />
            <Stat
              label="High risk"
              value={count(o.riskBands.HIGH)}
              hint={`${percent(o.riskBands.HIGH / o.orders.total)} of orders · ${o.statuses.ON_HOLD} on hold`}
            />
            <Stat
              label="Verification response"
              value={percent(o.verification.responseRate)}
              hint={`${o.verification.sent} sent · ${o.verification.open} awaiting reply`}
            />
            <Stat
              label="RTO rate"
              value={percent(o.outcomes.rtoRate, 1)}
              hint={
                o.outcomes.rtoRate === null
                  ? "No delivery outcomes recorded yet"
                  : `${o.outcomes.rto} of ${o.outcomes.rto + o.outcomes.delivered} shipped · COD ${percent(o.outcomes.codRtoRate, 1)}`
              }
            />
          </div>

          <Card title="Orders per day">
            <DailyChart points={o.daily} />
          </Card>

          <div className="grid gap-6 lg:grid-cols-3">
            <Card title="Risk bands">
              <div className="flex flex-col gap-3">
                <ShareBar
                  label="Low"
                  value={o.riskBands.LOW}
                  total={o.orders.total}
                  color="#10b981"
                />
                <ShareBar
                  label="Medium"
                  value={o.riskBands.MEDIUM}
                  total={o.orders.total}
                  color="#f59e0b"
                />
                <ShareBar
                  label="High"
                  value={o.riskBands.HIGH}
                  total={o.orders.total}
                  color="#dc2626"
                />
                {o.riskBands.UNSCORED > 0 && (
                  <ShareBar
                    label="Not scored"
                    value={o.riskBands.UNSCORED}
                    total={o.orders.total}
                    color="#94a3b8"
                  />
                )}
              </div>
            </Card>
            <Card title="Customer verification">
              <div className="flex flex-col gap-3">
                <ShareBar
                  label="Confirmed"
                  value={o.verification.confirmed}
                  total={o.verification.sent}
                  color="#10b981"
                />
                <ShareBar
                  label="Fixed address"
                  value={o.verification.addressUpdated}
                  total={o.verification.sent}
                  color="#0ea5e9"
                />
                <ShareBar
                  label="Cancelled"
                  value={o.verification.cancelled}
                  total={o.verification.sent}
                  color="#dc2626"
                />
                <ShareBar
                  label="Expired"
                  value={o.verification.expired}
                  total={o.verification.sent}
                  color="#94a3b8"
                />
                <ShareBar
                  label="Waiting"
                  value={o.verification.open}
                  total={o.verification.sent}
                  color="#cbd5e1"
                />
              </div>
            </Card>
            <Card title="COD → prepaid">
              <dl className="grid grid-cols-2 gap-y-3 text-sm">
                <dt className="text-slate-500">Offers made</dt>
                <dd className="text-right tabular-nums">{o.prepaid.offered}</dd>
                <dt className="text-slate-500">Paid online</dt>
                <dd className="text-right tabular-nums">
                  {o.prepaid.converted} ({percent(o.prepaid.conversionRate)})
                </dd>
                <dt className="text-slate-500">Collected upfront</dt>
                <dd className="text-right tabular-nums">{rupees(o.prepaid.collectedPaise)}</dd>
                <dt className="text-slate-500">Discounts given</dt>
                <dd className="text-right tabular-nums">{rupees(o.prepaid.discountPaise)}</dd>
              </dl>
            </Card>
          </div>

          <Card title="Estimated RTO cost avoided">
            {o.savings.estimatedPaise === null ? (
              <p className="text-sm text-slate-600">
                {o.savings.riskyCancelledBeforeShip} risky COD orders were cancelled before
                shipping. Set your RTO cost per order in{" "}
                <Link href="/settings" className="underline">
                  Settings
                </Link>{" "}
                to see an estimate; OrderShield does not assume one.
              </p>
            ) : (
              <p className="text-sm text-slate-600">
                <span className="text-2xl font-semibold text-slate-900">
                  {rupees(o.savings.estimatedPaise)}
                </span>{" "}
                = {o.savings.riskyCancelledBeforeShip} × ₹{o.savings.rtoCostRupees}.{" "}
                {o.savings.formula}. An estimate: some of these orders might have been delivered.
              </p>
            )}
          </Card>

          <Card title="PIN-code regions">
            {heatmap.data && heatmap.data.regions.length > 0 ? (
              <PincodeHeatmap regions={heatmap.data.regions} />
            ) : (
              <Empty>No regions yet.</Empty>
            )}
          </Card>
        </div>
      )}
    </>
  );
}
