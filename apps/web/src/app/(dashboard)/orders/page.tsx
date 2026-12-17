"use client";

import {
  ORDER_STATUSES,
  type OrderListItem,
  type OrderListResponse,
  PAYMENT_METHODS,
  RISK_BANDS,
} from "@ordershield/shared";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, Suspense, useEffect, useState } from "react";
import {
  Badge,
  BAND_TONE,
  Button,
  Card,
  Empty,
  ErrorNote,
  inputClass,
  PageHeader,
  STATUS_TONE,
} from "../../../components/ui";
import { dateTime, humanize, rupees } from "../../../lib/format";
import { authedFetch, errorMessage } from "../../../lib/session";

const FILTERS = ["status", "riskBand", "paymentMethod", "q"] as const;

function OrdersTable() {
  const router = useRouter();
  const params = useSearchParams();
  const [items, setItems] = useState<OrderListItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const query = new URLSearchParams();
  for (const key of FILTERS) {
    const v = params.get(key);
    if (v) query.set(key, v);
  }
  const queryString = query.toString();

  async function load(after: string | null) {
    setLoading(true);
    const q = new URLSearchParams(queryString);
    if (after) q.set("cursor", after);
    const res = await authedFetch(`/orders?${q.toString()}`).catch(() => null);
    setLoading(false);
    if (!res?.ok) {
      setError(res ? await errorMessage(res) : "Could not reach the API.");
      return;
    }
    const page = (await res.json()) as OrderListResponse;
    setError(null);
    setItems((prev) => (after ? [...prev, ...page.items] : page.items));
    setCursor(page.nextCursor);
  }

  useEffect(() => {
    void load(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryString]);

  function setFilter(key: (typeof FILTERS)[number], value: string) {
    const next = new URLSearchParams(queryString);
    if (value) next.set(key, value);
    else next.delete(key);
    router.replace(`/orders${next.size ? `?${next.toString()}` : ""}`);
  }

  function onSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFilter("q", String(new FormData(event.currentTarget).get("q") ?? "").trim());
  }

  const select = (
    key: "status" | "riskBand" | "paymentMethod",
    options: readonly string[],
    all: string,
  ) => (
    <select
      value={params.get(key) ?? ""}
      onChange={(e) => setFilter(key, e.target.value)}
      className={inputClass}
    >
      <option value="">{all}</option>
      {options.map((o) => (
        <option key={o} value={o}>
          {humanize(o)}
        </option>
      ))}
    </select>
  );

  return (
    <>
      <div className="mb-4 flex flex-wrap gap-2">
        {select("status", ORDER_STATUSES, "All statuses")}
        {select("riskBand", RISK_BANDS, "All risk bands")}
        {select("paymentMethod", PAYMENT_METHODS, "COD and prepaid")}
        <form onSubmit={onSearch} className="flex gap-2">
          <input
            name="q"
            defaultValue={params.get("q") ?? ""}
            placeholder="Order no., external id or phone"
            className={`${inputClass} w-64`}
          />
          <Button type="submit" variant="secondary">
            Search
          </Button>
        </form>
      </div>
      <ErrorNote>{error}</ErrorNote>
      <Card className="overflow-x-auto p-0">
        {items.length === 0 && !loading ? (
          <Empty>No orders match.</Empty>
        ) : (
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Placed</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Ship to</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3">Risk</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((o) => (
                <tr key={o.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <Link
                      href={`/orders/${o.id}`}
                      className="font-medium text-emerald-800 hover:underline"
                    >
                      {o.orderNumber ?? o.externalId}
                    </Link>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                    {dateTime(o.placedAt)}
                  </td>
                  <td className="px-4 py-3">
                    <div>{o.customer.name ?? "–"}</div>
                    <div className="text-xs text-slate-500">{o.customer.phoneE164}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {o.city} {o.pincode}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                    {rupees(o.amountPaise)}
                    <div className="text-xs text-slate-500">{o.paymentMethod}</div>
                  </td>
                  <td className="px-4 py-3">
                    {o.risk ? (
                      <Badge tone={BAND_TONE[o.risk.band]}>
                        {o.risk.score} · {humanize(o.risk.band)}
                      </Badge>
                    ) : (
                      <Badge>Not scored</Badge>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      <Badge tone={STATUS_TONE[o.status]}>{humanize(o.status)}</Badge>
                      {o.outcome && (
                        <Badge tone={STATUS_TONE[o.outcome]}>{humanize(o.outcome)}</Badge>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      {cursor && (
        <div className="mt-4 text-center">
          <Button variant="secondary" disabled={loading} onClick={() => void load(cursor)}>
            {loading ? "Loading…" : "Load more"}
          </Button>
        </div>
      )}
    </>
  );
}

export default function OrdersPage() {
  return (
    <>
      <PageHeader
        title="Orders"
        subtitle="Most recently received first. Click an order for its risk reasons and timeline."
      />
      <Suspense>
        <OrdersTable />
      </Suspense>
    </>
  );
}
