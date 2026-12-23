"use client";

import {
  ORDER_STATUSES,
  type OrderListItem,
  type OrderListResponse,
  PAYMENT_METHODS,
  RISK_BANDS,
} from "@ordershield/shared";
import { X } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { OrderKeys, OrderPanel } from "../../../components/order-panel";
import { PageHeader } from "../../../components/page-header";
import { QuietShop } from "../../../components/quiet-street";
import {
  Button,
  Card,
  Empty,
  ErrorNote,
  RiskBadge,
  Select,
  Skeleton,
  StatusBadge,
} from "../../../components/ui";
import { dateTime, humanize, rupees } from "../../../lib/format";
import { orderName } from "../../../lib/order-detail";
import { replaceQuery } from "../../../lib/replace-query";
import { send, useApi } from "../../../lib/use-api";
import { useHotkeys } from "../../../lib/use-hotkeys";
import { useMedia } from "../../../lib/use-media";

const FILTERS = ["status", "riskBand", "paymentMethod", "state", "q"] as const;
type Filter = (typeof FILTERS)[number];

function OrdersTable() {
  const router = useRouter();
  const params = useSearchParams();
  const query = new URLSearchParams();
  for (const key of FILTERS) {
    const v = params.get(key);
    if (v) query.set(key, v);
  }
  const queryString = query.toString();
  const search = params.get("q");

  /** Orders that arrive after this moment are highlighted once. */
  const [openedAt] = useState(() => new Date().toISOString());
  /** Pages after the first, for the filters they were loaded with. */
  const [more, setMore] = useState<OrderListResponse & { key: string }>();
  const [moreError, setMoreError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const extra = more?.key === queryString ? more : undefined;
  // Live until older pages are loaded: refreshing only the first page would then leave gaps.
  const first = useApi<OrderListResponse>(`/orders?${queryString}`, {
    every: extra ? undefined : 10_000,
  });
  const items = [...(first.data?.items ?? []), ...(extra?.items ?? [])];
  const cursor = extra ? extra.nextCursor : first.data?.nextCursor;
  const loading = first.loading;
  const error = first.error ?? moreError;

  async function loadMore(after: string) {
    setLoadingMore(true);
    setMoreError(null);
    const q = new URLSearchParams(queryString);
    q.set("cursor", after);
    try {
      const page = await send<OrderListResponse>(`/orders?${q.toString()}`, "GET");
      setMore({
        key: queryString,
        items: [...(extra?.items ?? []), ...page.items],
        nextCursor: page.nextCursor,
      });
    } catch (e) {
      setMoreError((e as Error).message);
    } finally {
      setLoadingMore(false);
    }
  }

  // The quick view needs room beside the list; on smaller screens a row opens the full page.
  const wide = useMedia("(min-width: 80rem)");
  const [picked, setPicked] = useState<string | null>(null);
  const open = wide ? picked : null;
  const at = items.findIndex((o) => o.id === open);

  function show(i: number) {
    const next = items[i];
    if (!next) return;
    setPicked(next.id);
    document.getElementById(`order-${next.id}`)?.scrollIntoView({ block: "nearest" });
  }
  const down = () => show(at + 1);
  const up = () => show(Math.max(0, at - 1));
  useHotkeys(
    {
      j: down,
      k: up,
      ArrowDown: open ? down : undefined,
      ArrowUp: open ? up : undefined,
      Enter: open ? () => router.push(`/orders/${open}`) : undefined,
      Escape: open ? () => setPicked(null) : undefined,
    },
    wide,
  );

  /** After a decision, a list of orders waiting for one moves on to the next. */
  function onReviewed() {
    if (params.get("status")) setPicked((items[at + 1] ?? items[at - 1])?.id ?? null);
    first.reload();
  }

  function setFilter(key: Filter, value: string) {
    const next = new URLSearchParams(queryString);
    if (value) next.set(key, value);
    else next.delete(key);
    replaceQuery(`/orders${next.size ? `?${next.toString()}` : ""}`);
  }

  const select = (
    key: Exclude<Filter, "q" | "state">,
    label: string,
    options: readonly string[],
    all: string,
  ) => (
    <Select
      aria-label={label}
      value={params.get(key) ?? ""}
      onChange={(e) => setFilter(key, e.target.value)}
      className={params.get(key) ? "border-brand! bg-brand-soft! font-medium text-brand-ink!" : ""}
    >
      <option value="">{all}</option>
      {options.map((o) => (
        <option key={o} value={o}>
          {o === "COD" ? "COD" : humanize(o)}
        </option>
      ))}
    </Select>
  );

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {select("status", "Status", ORDER_STATUSES, "Any status")}
        {select("riskBand", "Risk", RISK_BANDS, "Any risk")}
        {select("paymentMethod", "Payment", PAYMENT_METHODS, "COD and prepaid")}
        {params.get("state") && (
          <button
            type="button"
            onClick={() => setFilter("state", "")}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand-soft px-3 text-sm font-medium text-brand-ink"
          >
            Going to {params.get("state")}
            <X className="size-4" aria-label="Clear state" />
          </button>
        )}
        {search && (
          <button
            type="button"
            onClick={() => setFilter("q", "")}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand-soft px-3 text-sm font-medium text-brand-ink"
          >
            Matching “{search}”
            <X className="size-4" aria-label="Clear search" />
          </button>
        )}
        {queryString && (
          <Button variant="ghost" onClick={() => replaceQuery("/orders")}>
            Clear all
          </Button>
        )}
        <span className="ml-auto" />
        <OrderKeys open={open !== null} />
      </div>
      <ErrorNote>{error}</ErrorNote>

      {items.length === 0 ? (
        <Card flush>
          {loading ? (
            <div role="status" aria-label="Loading orders" className="flex flex-col gap-3 p-5">
              {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                <Skeleton key={i} className="h-12" />
              ))}
            </div>
          ) : (
            !error && (
              <Empty
                art={<QuietShop />}
                title={queryString ? "No orders match these filters" : "No orders yet"}
              >
                {queryString
                  ? "Try a wider filter, or search by order number, external id or phone."
                  : "Orders appear here as soon as a connected store sends one."}
              </Empty>
            )
          )}
        </Card>
      ) : (
        <div
          className={`transition-opacity ${loading && !open ? "opacity-60" : ""} ${open ? "grid grid-cols-[minmax(0,1fr)_23rem] items-start gap-5" : ""}`}
        >
          <Card flush className="hidden overflow-clip md:block">
            <table className="w-full text-sm">
              <thead className="border-b border-line bg-inset text-left text-[13px] text-ink-3">
                <tr className="[&>th]:px-4 [&>th]:py-3 [&>th]:font-medium">
                  <th>Order</th>
                  <th>Customer</th>
                  <th className={open ? "hidden" : "hidden xl:table-cell"}>Ship to</th>
                  <th className="text-right">Amount</th>
                  <th>Risk</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {items.map((o) => (
                  <tr
                    key={o.id}
                    id={`order-${o.id}`}
                    aria-current={o.id === open || undefined}
                    className={`relative scroll-mb-6 scroll-mt-24 [&>td]:px-4 [&>td]:py-3 ${o.id === open ? "bg-brand-soft" : "hover:bg-inset"} ${o.createdAt > openedAt ? "just-in" : ""}`}
                  >
                    <td>
                      <OrderLink order={o} onQuickView={wide ? () => setPicked(o.id) : undefined} />
                      <div className="whitespace-nowrap text-[13px] text-ink-3">
                        {dateTime(o.placedAt)}
                      </div>
                    </td>
                    <td>
                      <div>{o.customer.name ?? "No name"}</div>
                      <div className="text-[13px] tabular-nums text-ink-3">
                        {o.customer.phoneE164}
                      </div>
                    </td>
                    <td className={open ? "hidden" : "hidden xl:table-cell"}>
                      <div>{o.city}</div>
                      <div className="text-[13px] tabular-nums text-ink-3">{o.pincode}</div>
                    </td>
                    <td className="whitespace-nowrap text-right tabular-nums">
                      <div className="font-medium">{rupees(o.amountPaise)}</div>
                      <div className="text-[13px] text-ink-3">{payment(o)}</div>
                    </td>
                    <td>
                      <RiskBadge risk={o.risk} />
                    </td>
                    <td>
                      <Status order={o} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          {open && (
            <aside
              aria-label="Quick view"
              className="rise-in sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto rounded-[1.75rem] border border-line bg-surface shadow-card"
            >
              <OrderPanel id={open} onClose={() => setPicked(null)} onReviewed={onReviewed} />
            </aside>
          )}
          <ul className="flex flex-col gap-3 md:hidden">
            {items.map((o) => (
              <li
                key={o.id}
                className="relative rounded-[1.75rem] border border-line bg-surface p-4 text-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <OrderLink order={o} />
                    <p className="truncate text-[13px] text-ink-3">
                      {o.customer.name ?? "No name"}, {o.city}
                    </p>
                  </div>
                  <p className="text-right tabular-nums">
                    <span className="block font-medium">{rupees(o.amountPaise)}</span>
                    <span className="text-[13px] text-ink-3">{payment(o)}</span>
                  </p>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <RiskBadge risk={o.risk} />
                  <Status order={o} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      {cursor && (
        <div className="mt-5 text-center">
          <Button
            variant="secondary"
            disabled={loading || loadingMore}
            onClick={() => void loadMore(cursor)}
          >
            {loadingMore ? "Loading…" : "Show more orders"}
          </Button>
        </div>
      )}
    </>
  );
}

const payment = (o: OrderListItem) => (o.paymentMethod === "COD" ? "COD" : "Prepaid");

/** The link covers its whole row or card. A plain click opens the quick view where there is one. */
function OrderLink(props: { order: OrderListItem; onQuickView?: () => void }) {
  return (
    <Link
      href={`/orders/${props.order.id}`}
      onClick={(e) => {
        if (!props.onQuickView || e.ctrlKey || e.metaKey || e.shiftKey) return;
        e.preventDefault();
        props.onQuickView();
      }}
      className="font-medium after:absolute after:inset-0"
    >
      {orderName(props.order)}
    </Link>
  );
}

function Status({ order }: { order: OrderListItem }) {
  // Once there is a delivery outcome it says more than the status before it.
  return <StatusBadge status={order.outcome ?? order.status} />;
}

export default function OrdersPage() {
  return (
    <>
      <PageHeader
        title="Orders"
        block="market"
        subtitle="Newest first. Pick one to see why it scored the way it did."
        actions={
          <span className="inline-flex items-center gap-2 text-[13px] text-ink-3">
            <span aria-hidden="true" className="live-dot size-2 rounded-full bg-low" />
            New orders appear by themselves
          </span>
        }
      />
      <Suspense>
        <OrdersTable />
      </Suspense>
    </>
  );
}
