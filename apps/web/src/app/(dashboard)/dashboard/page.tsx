"use client";

import type {
  AnalyticsOverview,
  OrderListItem,
  OrderListResponse,
  PincodeHeatmap as Heatmap,
} from "@ordershield/shared";
import { ArrowRight, Map, Store } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useRef, useState } from "react";
import { BarList, DailyChart, Sparkline, TableToggle } from "../../../components/charts";
import { ConfirmDialog } from "../../../components/confirm-dialog";
import { FlowChart } from "../../../components/flow-chart";
import { usePageTitle } from "../../../components/page-header";
import { Parcel, Stamp } from "../../../components/parcel";
import { ParcelLabel } from "../../../components/parcel-label";
import { RiskMap } from "../../../components/risk-map";
import { type CourierTrip, Scene, Street } from "../../../components/street";
import { Tween } from "../../../components/tween";
import {
  Button,
  buttonClass,
  Empty,
  ErrorNote,
  RiskBadge,
  Segmented,
  Skeleton,
} from "../../../components/ui";
import { count, percent, rupees } from "../../../lib/format";
import { orderName } from "../../../lib/order-detail";
import { useCanEdit } from "../../../lib/session";
import { useApi } from "../../../lib/use-api";
import { useReview } from "../../../lib/use-review";
import { useStreet } from "../../../lib/use-street";

const RANGES = [7, 30, 90].map((d) => ({ value: d, label: `${d} days` }));

export default function OverviewPage() {
  usePageTitle("Overview");
  const [days, setDays] = useState(30);
  const overview = useApi<AnalyticsOverview>(`/analytics/overview?days=${days}`, { every: 30_000 });
  const heatmap = useApi<Heatmap>(`/analytics/pincodes?days=${days}`);
  const held = useApi<OrderListResponse>("/orders?status=ON_HOLD&limit=5", { every: 15_000 });
  const newest = useApi<OrderListResponse>("/orders?limit=20", { every: 8_000 });
  const street = useStreet(newest.data?.items);
  const o = overview.data;
  const waiting = held.data?.items ?? [];

  return (
    <>
      <Opening
        held={o?.statuses.ON_HOLD}
        days={days}
        onDays={setDays}
        trip={street.trip}
        arrived={street.arrived}
      />
      {waiting.length > 0 && (
        <Doorstep
          orders={waiting}
          onDecided={street.decided}
          onChange={() => {
            held.reload();
            overview.reload();
          }}
        />
      )}
      <div className="mt-10 empty:hidden">
        <ErrorNote>{overview.error}</ErrorNote>
      </div>
      {!o ? (
        overview.loading && <OverviewSkeleton />
      ) : o.orders.total === 0 ? (
        <Empty
          icon={Store}
          title={`No orders in the last ${days} days`}
          action={
            <Link href="/integrations" className={buttonClass()}>
              Connect a store
            </Link>
          }
        >
          Orders appear here as soon as a connected store sends its first webhook. You can also run
          the simulator to try it with synthetic orders.
        </Empty>
      ) : (
        <div className={`bleed transition-opacity ${o.range.days === days ? "" : "opacity-60"}`}>
          <KeyNumbers o={o} />
          <EveryOrder o={o} />
          <section className="column py-20 lg:py-28">
            <Heading title="Where risk comes from">
              Orders in this period, by delivery address. Pick a state to see its PIN regions.
            </Heading>
            {heatmap.data && heatmap.data.regions.length > 0 ? (
              <RiskMap regions={heatmap.data.regions} />
            ) : heatmap.loading ? (
              <Skeleton className="h-96" />
            ) : (
              <Empty icon={Map} title="No regions yet" />
            )}
            <ErrorNote>{heatmap.error}</ErrorNote>
          </section>
          <Savings o={o} />
          <OrdersPerDay o={o} />
          <section className="column grid gap-5 pt-20 lg:grid-cols-2 lg:pt-28">
            <Replies o={o} />
            <Prepaid o={o} />
          </section>
        </div>
      )}
    </>
  );
}

/** The street, and the one thing that needs a person today. */
function Opening(props: {
  held: number | undefined;
  days: number;
  onDays: (days: number) => void;
  trip: CourierTrip | null;
  arrived: OrderListItem[] | null;
}) {
  const { held } = props;
  return (
    <Scene
      kite
      className="bleed [--ground:6.5rem] [--street:19rem] lg:[--street:min(35rem,39vw)]"
      scene={
        <Street
          block="home"
          courier
          trip={props.trip}
          className={`absolute bottom-(--foot) right-0 h-(--street) max-w-none max-sm:-right-16 ${held === 0 ? "[--loaded:0]" : ""}`}
        />
      }
    >
      <div className="column flex min-h-[52rem] flex-col pb-[26rem] pt-32 lg:min-h-[48rem] lg:justify-center lg:pb-52 lg:pt-20">
        <h1 className="display max-w-[11ch] text-[clamp(3.2rem,6.2vw,5.6rem)] leading-[0.94]">
          {held === undefined
            ? "Today on your doorstep"
            : held === 0
              ? "Nothing is waiting for you."
              : `${count(held)} ${held === 1 ? "order waits" : "orders wait"} for your decision.`}
        </h1>
        <p className="mt-5 max-w-[34ch] text-lg leading-relaxed text-ink-2">
          Counted from the last {props.days} days of orders stored for your brand. Demo brands hold
          synthetic orders.
        </p>
        <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-4">
          <Link
            href={held ? "/orders?status=ON_HOLD" : "/orders"}
            className={buttonClass("primary", "lg")}
          >
            {held ? "Review them" : "See all orders"}
          </Link>
          <Segmented label="Period" value={props.days} options={RANGES} onChange={props.onDays} />
        </div>
      </div>
      <div role="status">{props.arrived && <Arrival orders={props.arrived} />}</div>
    </Scene>
  );
}

/** The courier's note about what they just brought. */
function Arrival({ orders }: { orders: OrderListItem[] }) {
  const [order] = orders;
  if (!order) return null;
  const one = orders.length === 1;
  return (
    <Link
      href={one ? `/orders/${order.id}` : "/orders"}
      className="rise-in absolute bottom-[calc(var(--foot)+var(--street)*0.31)] left-5 z-10 max-w-72 rounded-2xl rounded-bl-sm bg-surface px-4 py-3 shadow-pop [animation-delay:2.6s] hover:underline sm:left-[calc(100%-var(--street)*1.5)]"
    >
      <span className="block text-[13px] text-ink-3">{one ? "New order" : "New orders"}</span>
      <span className="block font-semibold leading-snug">
        {one
          ? `${order.customer.name ?? "No name"}, ${order.city}`
          : `${count(orders.length)} just came in`}
      </span>
      {one && (
        <span className="block text-sm text-ink-2">
          {rupees(order.amountPaise)}{" "}
          {order.paymentMethod === "COD" ? "cash on delivery" : "prepaid"}
        </span>
      )}
    </Link>
  );
}

const TURNS = [-20, 16, -12, 22, -17];

/** Held orders as the parcels they are: not shipped until someone decides. */
function Doorstep(props: {
  orders: OrderListItem[];
  onDecided: (decision: "APPROVE" | "CANCEL") => void;
  onChange: () => void;
}) {
  const canEdit = useCanEdit();
  const [cancelling, setCancelling] = useState<OrderListItem | null>(null);
  /** Decisions made here, so a parcel is stamped before it leaves the row. */
  const [decided, setDecided] = useState<Record<string, "APPROVE" | "CANCEL">>({});
  const refresh = useRef<ReturnType<typeof setTimeout>>(undefined);
  const review = useReview((decision, id) => {
    setDecided((d) => ({ ...d, [id]: decision }));
    props.onDecided(decision);
    clearTimeout(refresh.current);
    refresh.current = setTimeout(props.onChange, 1400);
  });
  return (
    <section className="relative z-10 -mt-16 rounded-[2rem] bg-surface p-6 shadow-pop sm:p-8">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h2 className="display text-3xl leading-tight">Held at the door</h2>
        <Link
          href="/orders?status=ON_HOLD"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-ink hover:underline"
        >
          See all orders on hold
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
      <div className="mt-3 empty:hidden">
        <ErrorNote>{review.error}</ErrorNote>
      </div>
      <ul className="-mx-6 mt-2 flex snap-x scroll-px-6 gap-4 overflow-x-auto px-6 pb-2 pt-6 sm:-mx-8 sm:px-8 lg:grid lg:grid-cols-5 lg:overflow-visible">
        {props.orders.map((order, i) => (
          <li key={order.id} className="group relative w-44 shrink-0 snap-start lg:w-auto">
            <div className="grid h-36 place-items-center transition-transform duration-300 [--parcel:158] group-hover:-translate-y-2">
              <Parcel turn={TURNS[i % TURNS.length]!}>
                <div className="relative w-[90%]">
                  <ParcelLabel
                    onBox
                    name={order.customer.name ?? "No name"}
                    lines={[order.city]}
                    pin={order.pincode}
                    payment={order.paymentMethod}
                    amount={rupees(order.amountPaise)}
                  />
                  {decided[order.id] && (
                    <Stamp
                      tone={decided[order.id] === "APPROVE" ? "green" : "red"}
                      className="bottom-[18%] left-[12%] text-5xl!"
                    >
                      {decided[order.id] === "APPROVE" ? "Approved" : "Cancelled"}
                    </Stamp>
                  )}
                </div>
              </Parcel>
            </div>
            <div className="mt-3 text-center">
              <Link
                href={`/orders/${order.id}`}
                className="font-semibold after:absolute after:inset-0"
              >
                {order.orderNumber ?? order.externalId}
              </Link>
              <p className="mb-2 text-sm text-ink-3">
                {rupees(order.amountPaise)}, {order.city}
              </p>
              <RiskBadge risk={order.risk} />
            </div>
            {canEdit && (
              <div className="relative z-10 mt-4 flex justify-center gap-2">
                <Button
                  size="sm"
                  disabled={review.busy || order.id in decided}
                  aria-label={`Approve ${orderName(order)}`}
                  onClick={() => void review.decide(order, "APPROVE")}
                >
                  Approve
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  disabled={review.busy || order.id in decided}
                  aria-label={`Cancel ${orderName(order)}`}
                  onClick={() => setCancelling(order)}
                >
                  Cancel
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {cancelling && (
        <ConfirmDialog
          title={`Cancel ${orderName(cancelling)}?`}
          confirmLabel="Cancel order"
          onConfirm={() => void review.decide(cancelling, "CANCEL")}
          onClose={() => setCancelling(null)}
        >
          It will not be shipped. This cannot be undone.
        </ConfirmDialog>
      )}
    </section>
  );
}

function Heading(props: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-10 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div>
        <h2 className="display text-4xl leading-none sm:text-5xl lg:text-6xl">{props.title}</h2>
        {props.children && (
          <p className="mt-4 max-w-[52ch] text-lg leading-relaxed text-ink-2">{props.children}</p>
        )}
      </div>
      {props.actions}
    </div>
  );
}

/** Where each order in the period went, from its score to its delivery. */
function EveryOrder({ o }: { o: AnalyticsOverview }) {
  const [table, setTable] = useState(false);
  return (
    <section className="bg-sky-block py-20 lg:py-28">
      <div className="column">
        <Heading
          title="Where every order went"
          actions={<TableToggle table={table} onChange={setTable} />}
        >
          From its score to the customer’s door.
        </Heading>
        <FlowChart routes={o.flow} table={table} />
      </div>
    </section>
  );
}

function KeyNumbers({ o }: { o: AnalyticsOverview }) {
  const { outcomes, verification } = o;
  return (
    <section
      aria-label="Key numbers"
      className="column grid grid-cols-2 gap-x-6 gap-y-12 py-20 lg:grid-cols-4 lg:gap-x-12 lg:py-28"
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
    <div className="flex min-w-0 flex-col">
      <p className="font-medium text-ink-2">{props.label}</p>
      <p className="display mt-2 text-[clamp(3rem,6vw,5.5rem)] leading-[0.85] tabular-nums">
        {props.value}
      </p>
      <p className="mb-5 mt-3 text-sm leading-snug text-ink-3">{props.note}</p>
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
    <section className="bg-lilac-block py-20 lg:py-28">
      <div className="column">
        <Heading title="Day by day" actions={<TableToggle table={table} onChange={setTable} />}>
          Orders per day, by risk.
        </Heading>
        <DailyChart points={o.daily} table={table} />
      </div>
    </section>
  );
}

/** A coloured panel for one short story. */
function Panel(props: { title: string; note: string; className: string; children: ReactNode }) {
  return (
    <section className={`rounded-[2rem] p-7 sm:p-10 ${props.className}`}>
      <h2 className="display text-4xl leading-none">{props.title}</h2>
      <p className="mb-8 mt-3 text-ink-2">{props.note}</p>
      {props.children}
    </section>
  );
}

function Replies({ o }: { o: AnalyticsOverview }) {
  const v = o.verification;
  return (
    <Panel
      title="What customers said"
      note={`${count(v.sent)} customers asked`}
      className="bg-mint-block"
    >
      <BarList
        total={v.sent}
        items={[
          { label: "Confirmed", value: v.confirmed },
          { label: "Fixed their address", value: v.addressUpdated },
          { label: "Cancelled", value: v.cancelled },
          { label: "No reply in time", value: v.expired },
          { label: "Still waiting", value: v.open },
        ]}
      />
    </Panel>
  );
}

function Prepaid({ o }: { o: AnalyticsOverview }) {
  const { offered, converted, conversionRate, collectedPaise, discountPaise } = o.prepaid;
  return (
    <Panel
      title="From cash to prepaid"
      note="Discounts offered for paying online"
      className="bg-marigold-block"
    >
      <p className="flex items-baseline gap-2">
        <span className="display text-7xl leading-[0.85] tabular-nums">
          {percent(conversionRate)}
        </span>
        <span className="text-sm text-ink-2">
          {count(converted)} of {count(offered)} offers paid
        </span>
      </p>
      <dl className="mt-5 divide-y divide-ink/15 border-t border-ink/15 text-sm">
        <div className="flex justify-between py-2.5">
          <dt className="text-ink-2">Collected before shipping</dt>
          <dd className="font-medium tabular-nums">{rupees(collectedPaise)}</dd>
        </div>
        <div className="flex justify-between py-2.5">
          <dt className="text-ink-2">Discounts given</dt>
          <dd className="font-medium tabular-nums">{rupees(discountPaise)}</dd>
        </div>
      </dl>
    </Panel>
  );
}

function Savings({ o }: { o: AnalyticsOverview }) {
  const { estimatedPaise, riskyCancelledBeforeShip: cancelled, rtoCostRupees, formula } = o.savings;
  return (
    <section className="column pb-20 lg:pb-28">
      <div className="grid overflow-hidden rounded-[2rem] bg-[#1c2768] text-white lg:grid-cols-2">
        <div className="flex flex-col items-start justify-center p-8 sm:p-12">
          <h2 className="font-medium text-white/85">Return shipping avoided (estimate)</h2>
          <p className="display mt-3 text-6xl leading-none tabular-nums lg:text-7xl">
            {estimatedPaise === null ? "Not set up yet" : rupees(estimatedPaise)}
          </p>
          <p className="mt-5 max-w-[46ch] leading-relaxed text-white/85">
            {estimatedPaise === null
              ? `${cancelled} risky COD orders were cancelled before shipping. Add what one return costs you to see the estimate. OrderShield never assumes a figure.`
              : `${cancelled} × ₹${rtoCostRupees}. ${formula}. An estimate: some of these orders might have been delivered.`}
          </p>
          <Link
            href="/settings"
            className="mt-7 inline-flex h-12 items-center rounded-full bg-[#ffcf66] px-6 font-medium text-[#141c46] transition-colors hover:bg-[#ffdb8a]"
          >
            {estimatedPaise === null ? "Add your cost" : "Change your cost"}
          </Link>
        </div>
        <Scene
          className="min-h-72 text-ink lg:min-h-[27rem]"
          scene={
            <Street block="homes" className="absolute bottom-(--foot) right-0 h-[82%] max-w-none" />
          }
        />
      </div>
    </section>
  );
}

function OverviewSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading overview"
      className="mt-20 grid grid-cols-2 gap-8 lg:grid-cols-4"
    >
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-44 rounded-[1.75rem]" />
      ))}
    </div>
  );
}
