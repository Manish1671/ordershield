"use client";

import type { OrderStatus, PaymentMethod, RiskBand, RiskReason } from "@ordershield/shared";
import {
  Check,
  CreditCard,
  FlaskConical,
  Gauge,
  type LucideIcon,
  MapPin,
  MessageSquareText,
  Minus,
  Package,
  Truck,
  Undo2,
  Workflow,
  X,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { PageHeader } from "../../../../components/page-header";
import {
  Badge,
  Button,
  Card,
  ErrorNote,
  inputClass,
  PinCode,
  Skeleton,
  StatusBadge,
  type Tone,
} from "../../../../components/ui";
import { count, dateTime, humanize, rupees } from "../../../../lib/format";
import { journey, type StepState } from "../../../../lib/journey";
import { useCanEdit } from "../../../../lib/session";
import { send, useApi } from "../../../../lib/use-api";

/** The fields of GET /orders/:id that this page shows. */
interface OrderDetail {
  id: string;
  externalId: string;
  orderNumber: string | null;
  amountPaise: number;
  paymentMethod: PaymentMethod;
  status: OrderStatus;
  placedAt: string;
  store: { id: string; name: string; platform: string };
  customer: { id: string; name: string | null; email: string | null; phoneE164: string };
  shippingAddress: {
    name: string | null;
    line1: string;
    line2: string | null;
    landmark: string | null;
    city: string;
    state: string;
    pincode: string;
    qualityScore: number | null;
  };
  items: {
    id: string;
    sku: string | null;
    name: string;
    quantity: number;
    unitPricePaise: number;
  }[];
  riskAssessments: {
    id: string;
    score: number;
    band: RiskBand;
    reasons: RiskReason[];
    modelVersion: string;
    createdAt: string;
    features: Record<string, unknown> | null;
  }[];
  actions: {
    id: string;
    type: string;
    status: string;
    error: string | null;
    createdAt: string;
    executedAt: string | null;
  }[];
  verifications: {
    id: string;
    channel: string;
    status: string;
    requiresAddressFix: boolean;
    prepaidDiscountPaise: number | null;
    expiresAt: string;
    remindersSent: number;
    respondedAt: string | null;
  }[];
  events: { id: string; type: string; actorType: string; payload: unknown; createdAt: string }[];
  outcome: { status: string; reason: string | null; source: string; occurredAt: string } | null;
  payments: {
    id: string;
    provider: string;
    status: string;
    amountPaise: number;
    discountPaise: number;
    paidAt: string | null;
  }[];
  customerHistory: {
    otherOrders: number;
    outcomes: Partial<Record<"DELIVERED" | "RTO" | "CANCELLED", number>>;
  };
}

const ACTION_TONE: Record<string, Tone> = {
  PENDING: "gray",
  IN_PROGRESS: "blue",
  COMPLETED: "green",
  FAILED: "red",
  SKIPPED: "gray",
};

export function OrderDetailView({ id }: { id: string }) {
  const { data: order, error, reload } = useApi<OrderDetail>(`/orders/${id}`);
  const canEdit = useCanEdit();

  if (!order) {
    if (error) return <ErrorNote>{error}</ErrorNote>;
    return (
      <div role="status" aria-label="Loading order" className="flex flex-col gap-5">
        <Skeleton className="h-16 w-80" />
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    );
  }
  const reviewable = order.status === "ON_HOLD" || order.status === "AWAITING_CUSTOMER";
  const shippable =
    order.status === "APPROVED" || order.status === "CONFIRMED" || order.status === "SHIPPED";

  return (
    <>
      <PageHeader
        back={{ href: "/orders", label: "Orders" }}
        tabTitle={order.orderNumber ?? order.externalId}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {order.orderNumber ?? order.externalId}
            <span className="font-sans tracking-normal">
              <StatusBadge status={order.outcome?.status ?? order.status} />
            </span>
          </span>
        }
        subtitle={`${rupees(order.amountPaise)} ${order.paymentMethod === "COD" ? "cash on delivery" : "prepaid"} from ${order.store.name}, placed ${dateTime(order.placedAt)}`}
      />
      <ErrorNote>{error}</ErrorNote>
      <Journey order={order} />
      {reviewable && canEdit && <Review order={order} onDone={reload} />}

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="flex min-w-0 flex-col gap-5">
          <RiskCard order={order} />
          <Items order={order} />
          <History order={order} />
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <ShipTo order={order} />
          {shippable && canEdit && <Outcome order={order} onDone={reload} />}
          <Actions order={order} />
          <Payments order={order} />
        </div>
      </div>
    </>
  );
}

const STEP: Record<StepState, { dot: string; line: string; icon?: LucideIcon }> = {
  done: { dot: "bg-brand text-white", line: "bg-brand", icon: Check },
  current: { dot: "border-2 border-brand bg-surface", line: "bg-line-strong" },
  skipped: { dot: "bg-track text-ink-3", line: "bg-line-strong", icon: Minus },
  failed: { dot: "bg-bad text-white", line: "bg-line-strong", icon: X },
  upcoming: { dot: "border-2 border-line-strong bg-surface", line: "bg-line-strong" },
};

/** The order's route, drawn like parcel tracking. */
function Journey({ order }: { order: OrderDetail }) {
  const steps = journey({
    status: order.status,
    placedAt: order.placedAt,
    risk: order.riskAssessments[0] ?? null,
    verification: order.verifications[0] ?? null,
    outcome: order.outcome,
  });
  return (
    <ol className="grid rounded-2xl border border-line bg-surface p-5 shadow-card md:grid-cols-5">
      {steps.map((step, i) => {
        const { dot, line, icon: Icon } = STEP[step.state];
        const last = i === steps.length - 1;
        return (
          <li key={step.label} className="relative flex gap-3 pb-5 last:pb-0 md:block md:pb-0">
            {!last && (
              <span
                aria-hidden="true"
                className={`absolute left-[11px] top-6 h-[calc(100%-1.5rem)] w-0.5 md:left-6 md:top-[11px] md:h-0.5 md:w-[calc(100%-1.5rem)] ${line}`}
              />
            )}
            <span
              className={`relative grid size-6 shrink-0 place-items-center rounded-full ${dot}`}
              aria-hidden="true"
            >
              {Icon && <Icon className="size-3.5" strokeWidth={3} />}
              {step.state === "current" && <span className="size-2 rounded-full bg-brand" />}
            </span>
            <div className="text-sm md:mt-3 md:pr-3">
              <p className={`font-medium ${step.state === "upcoming" ? "text-ink-3" : ""}`}>
                {step.label}
              </p>
              {step.detail && <p className="text-[13px] text-ink-2">{step.detail}</p>}
              {step.at && <p className="text-[13px] text-ink-3">{dateTime(step.at)}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Runs one API call at a time and keeps its error for display. */
function useAction(onDone: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run };
}

function Review({ order, onDone }: { order: OrderDetail; onDone: () => void }) {
  const [note, setNote] = useState("");
  const { busy, error, run } = useAction(onDone);
  const decide = (decision: "APPROVE" | "CANCEL") =>
    void run(() =>
      send(`/orders/${order.id}/review`, "POST", { decision, note: note || undefined }),
    );
  return (
    <section className="mt-5 rounded-2xl bg-warn-soft p-5">
      <h2 className="font-semibold text-warn-ink">
        {order.status === "ON_HOLD" ? "This order needs your decision" : "Waiting for the customer"}
      </h2>
      <p className="mt-0.5 text-sm text-warn-ink">
        {order.status === "ON_HOLD"
          ? "A rule held it for review. It ships only if you approve it."
          : "They have not answered yet. If you decide now, their link closes."}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          aria-label="Note"
          placeholder="Add a note, e.g. called the customer"
          className={`${inputClass} min-w-56 flex-1`}
        />
        <Button disabled={busy} onClick={() => decide("APPROVE")}>
          Approve and ship
        </Button>
        <Button variant="danger" disabled={busy} onClick={() => decide("CANCEL")}>
          Cancel order
        </Button>
      </div>
      {error && (
        <div className="mt-3">
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}
    </section>
  );
}

const BAND_COLOR: Record<RiskBand, string> = {
  LOW: "var(--low)",
  MEDIUM: "var(--medium)",
  HIGH: "var(--high)",
};
/** Where a band starts on the 0-100 scale (services/risk scoring.py: LOW ≤ 34, MEDIUM ≤ 64). */
const BAND_STARTS = [
  { at: 0, label: "Low" },
  { at: 35, label: "Medium" },
  { at: 65, label: "High" },
];

function RiskCard({ order }: { order: OrderDetail }) {
  const risk = order.riskAssessments[0];
  if (!risk) {
    return (
      <Card title="Risk">
        <p className="text-sm text-ink-3">Not scored yet. This usually takes a few seconds.</p>
      </Card>
    );
  }
  const byRules = risk.modelVersion.startsWith("rules");
  const shadowP = risk.features?.model_rto_probability;
  // Each reason's bar starts where the previous one ended, so the bars add up to the score.
  const start = risk.score - risk.reasons.reduce((n, r) => n + r.weight, 0);
  const steps = risk.reasons.reduce<{ reason: RiskReason; from: number; to: number }[]>(
    (list, reason) => {
      const from = list.at(-1)?.to ?? start;
      return [...list, { reason, from, to: from + reason.weight }];
    },
    [],
  );
  const adds = byRules && start >= 0 && start <= 100;

  return (
    <Card
      title="Why this score"
      actions={<span className="text-[13px] text-ink-3">Scored by {risk.modelVersion}</span>}
    >
      <div className="flex items-end gap-4">
        <p className="display text-[4.5rem] leading-[0.8] tabular-nums">{risk.score}</p>
        <p className="pb-0.5 text-sm">
          <span className="block font-semibold">{humanize(risk.band)} risk</span>
          <span className="text-ink-3">out of 100</span>
        </p>
      </div>
      <div className="relative mt-5 h-2.5 rounded-full bg-track" aria-hidden="true">
        <span
          className="absolute inset-y-0 left-0 rounded-full"
          style={{ width: `${Math.max(risk.score, 2)}%`, background: BAND_COLOR[risk.band] }}
        />
        {BAND_STARTS.slice(1).map((b) => (
          <span
            key={b.at}
            className="absolute inset-y-0 w-0.5 bg-surface"
            style={{ left: `${b.at}%` }}
          />
        ))}
      </div>
      <div className="relative mt-1.5 h-5 text-xs text-ink-3" aria-hidden="true">
        {BAND_STARTS.map((b) => (
          <span key={b.at} className="absolute" style={{ left: `${b.at}%` }}>
            {b.label}
          </span>
        ))}
      </div>

      {steps.length === 0 ? (
        <p className="mt-4 text-sm text-ink-3">No risk signals.</p>
      ) : (
        <ul className="mt-4 divide-y divide-line border-t border-line text-sm">
          {adds && (
            <li className="grid grid-cols-[1fr_2.5rem] items-center gap-x-4 py-2.5 sm:grid-cols-[1fr_9rem_2.5rem]">
              <span className="text-ink-2">Every order starts at</span>
              <Span from={0} to={start} color="var(--unscored)" />
              <span className="text-right tabular-nums text-ink-2">{start}</span>
            </li>
          )}
          {steps.map(({ reason, from, to }) => (
            <li
              key={reason.code}
              className="grid grid-cols-[1fr_2.5rem] items-center gap-x-4 py-2.5 sm:grid-cols-[1fr_9rem_2.5rem]"
            >
              <span>{reason.message}</span>
              {adds ? (
                <Span
                  from={from}
                  to={to}
                  color={reason.weight > 0 ? "var(--high)" : "var(--low)"}
                />
              ) : (
                <span className="hidden sm:block" />
              )}
              <span className="text-right font-medium tabular-nums">
                {reason.weight > 0
                  ? `+${reason.weight}`
                  : reason.weight < 0
                    ? `−${-reason.weight}`
                    : "0"}
              </span>
            </li>
          ))}
        </ul>
      )}
      {typeof shadowP === "number" && byRules && (
        <p className="mt-4 flex gap-3 rounded-xl bg-inset p-4 text-sm text-ink-2">
          <FlaskConical className="mt-0.5 size-4 shrink-0 text-ink-3" aria-hidden="true" />
          <span>
            The trained model ({String(risk.features?.model_version)}) gives a{" "}
            <span className="font-medium text-ink">{(shadowP * 100).toFixed(0)}% chance</span> of
            this order coming back. It runs in shadow mode: recorded for comparison, no effect on
            this order.
          </span>
        </p>
      )}
    </Card>
  );
}

/** A floating segment from one running total to the next, on a 0-100 track. */
function Span({ from, to, color }: { from: number; to: number; color: string }) {
  const clamp = (n: number) => Math.min(100, Math.max(0, n));
  const left = clamp(Math.min(from, to));
  const width = clamp(Math.max(from, to)) - left;
  return (
    <span className="relative hidden h-2 rounded-full bg-track sm:block" aria-hidden="true">
      <span
        className="absolute inset-y-0 rounded-sm"
        style={{ left: `${left}%`, width: `${width}%`, background: color }}
      />
    </span>
  );
}

function Items({ order }: { order: OrderDetail }) {
  return (
    <Card title="Items" flush>
      <ul className="divide-y divide-line border-t border-line text-sm">
        {order.items.map((i) => (
          <li key={i.id} className="flex justify-between gap-4 px-5 py-3">
            <span>
              {i.name} <span className="text-ink-3">× {i.quantity}</span>
            </span>
            <span className="tabular-nums">{rupees(i.unitPricePaise * i.quantity)}</span>
          </li>
        ))}
        <li className="flex justify-between gap-4 bg-inset px-5 py-3 font-medium last:rounded-b-2xl">
          <span>{order.paymentMethod === "COD" ? "To collect at the door" : "Paid online"}</span>
          <span className="tabular-nums">{rupees(order.amountPaise)}</span>
        </li>
      </ul>
    </Card>
  );
}

/** The parcel's address label, with the customer and how reliable the address looks. */
function ShipTo({ order }: { order: OrderDetail }) {
  const { shippingAddress: a, customer, customerHistory: history } = order;
  const { DELIVERED = 0, RTO = 0 } = history.outcomes;
  return (
    <Card
      title="Ship to"
      actions={
        a.qualityScore !== null && (
          <Badge tone={a.qualityScore >= 60 ? "green" : "amber"}>
            Address {a.qualityScore}/100
          </Badge>
        )
      }
    >
      <address className="label-type text-[1.05rem] not-italic leading-snug">
        <span className="block text-xl font-semibold">{a.name ?? customer.name ?? "No name"}</span>
        {a.line1}
        {a.line2 && `, ${a.line2}`}
        {a.landmark && <span className="block">{a.landmark}</span>}
        <span className="block">
          {a.city}, {a.state}
        </span>
      </address>
      <div className="mt-3">
        <PinCode pin={a.pincode} size="lg" />
      </div>
      <dl className="mt-4 flex flex-col gap-1.5 border-t border-line pt-4 text-sm">
        <Row label="Phone">{customer.phoneE164}</Row>
        {customer.email && <Row label="Email">{customer.email}</Row>}
        <Row label="Earlier orders">
          {history.otherOrders === 0
            ? "None"
            : `${count(history.otherOrders)} (${DELIVERED} delivered, ${RTO} returned)`}
        </Row>
        <Row label="Store order id">{order.externalId}</Row>
      </dl>
    </Card>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="shrink-0 text-ink-3">{label}</dt>
      <dd className="min-w-0 break-words text-right">{children}</dd>
    </div>
  );
}

function Outcome({ order, onDone }: { order: OrderDetail; onDone: () => void }) {
  const { busy, error, run } = useAction(onDone);
  const record = (status: "DELIVERED" | "RTO") =>
    void run(() => send(`/orders/${order.id}/outcome`, "PUT", { status }));
  const now = order.outcome?.status;
  return (
    <Card
      title={order.outcome ? "Correct the outcome" : "Did it arrive?"}
      description="Usually reported by your courier. Outcomes feed the RTO rate and the model."
    >
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="secondary"
          disabled={busy || now === "DELIVERED"}
          onClick={() => record("DELIVERED")}
        >
          <Truck className="size-4" aria-hidden="true" />
          Delivered
        </Button>
        <Button variant="danger" disabled={busy || now === "RTO"} onClick={() => record("RTO")}>
          <Undo2 className="size-4" aria-hidden="true" />
          Returned
        </Button>
      </div>
      {error && (
        <div className="mt-3">
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}
    </Card>
  );
}

function Actions({ order }: { order: OrderDetail }) {
  return (
    <Card title="What your rules did">
      {order.actions.length === 0 ? (
        <p className="text-sm text-ink-3">
          {order.riskAssessments.length
            ? "No rule matched, so it was approved."
            : "Rules run after scoring."}
        </p>
      ) : (
        <ul className="flex flex-col gap-3 text-sm">
          {order.actions.map((act) => (
            <li key={act.id} className="flex items-start justify-between gap-3">
              <span>
                {humanize(act.type)}
                {act.error && <span className="block text-[13px] text-ink-3">{act.error}</span>}
              </span>
              <Badge tone={ACTION_TONE[act.status]}>{humanize(act.status)}</Badge>
            </li>
          ))}
        </ul>
      )}
      {order.verifications.map((v) => (
        <div key={v.id} className="mt-4 border-t border-line pt-4 text-sm">
          <dl className="flex flex-col gap-1.5">
            <Row label="Asked by">
              {v.channel === "WHATSAPP"
                ? "WhatsApp"
                : v.channel === "SMS"
                  ? "SMS"
                  : humanize(v.channel)}
            </Row>
            <Row label="Reply">{humanize(v.status)}</Row>
            <Row label={v.respondedAt ? "Answered" : "Link expires"}>
              {dateTime(v.respondedAt ?? v.expiresAt)}
            </Row>
            <Row label="Reminders sent">{v.remindersSent}</Row>
            {v.requiresAddressFix && <Row label="Asked for">Address fix</Row>}
            {v.prepaidDiscountPaise !== null && (
              <Row label="Prepaid offer">{rupees(v.prepaidDiscountPaise)} off</Row>
            )}
          </dl>
          <Link
            href={`/messages?orderId=${order.id}`}
            className="mt-3 inline-flex items-center gap-1.5 font-medium text-brand-ink hover:underline"
          >
            <MessageSquareText className="size-4" aria-hidden="true" />
            Read the messages
          </Link>
        </div>
      ))}
    </Card>
  );
}

function Payments({ order }: { order: OrderDetail }) {
  if (order.payments.length === 0) return null;
  return (
    <Card title="Online payments">
      <ul className="flex flex-col gap-3 text-sm">
        {order.payments.map((p) => (
          <li key={p.id} className="flex justify-between gap-3">
            <span>
              {rupees(p.amountPaise)} by {humanize(p.provider)}
              {p.discountPaise > 0 && (
                <span className="block text-[13px] text-ink-3">
                  after {rupees(p.discountPaise)} discount
                </span>
              )}
            </span>
            <Badge tone={p.status === "PAID" ? "green" : p.status === "FAILED" ? "red" : "gray"}>
              {humanize(p.status)}
            </Badge>
          </li>
        ))}
      </ul>
    </Card>
  );
}

const EVENT_ICONS: [prefix: string, icon: LucideIcon][] = [
  ["scored", Gauge],
  ["address", MapPin],
  ["verification", MessageSquareText],
  ["message", MessageSquareText],
  ["payment", CreditCard],
  ["prepaid", CreditCard],
  ["outcome", Truck],
  ["rule", Workflow],
  ["action", Workflow],
];

function History({ order }: { order: OrderDetail }) {
  return (
    <Card title="History" description="Everything that happened to this order">
      <ol className="flex flex-col text-sm">
        {order.events.map((e, i) => {
          const type = e.type.toLowerCase();
          const Icon = EVENT_ICONS.find(([p]) => type.includes(p))?.[1] ?? Package;
          return (
            <li key={e.id} className="relative flex gap-3 pb-5 last:pb-0">
              {i < order.events.length - 1 && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 left-[15px] top-8 w-px bg-line"
                />
              )}
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-track text-ink-2">
                <Icon className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 pt-0.5">
                <p className="font-medium">{humanize(e.type)}</p>
                <p className="break-words text-[13px] text-ink-3">
                  {dateTime(e.createdAt)}, {humanize(e.actorType).toLowerCase()}
                  {eventDetail(e.payload)}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

/** A short, safe summary of an event payload (known keys only). */
function eventDetail(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "";
  const p = payload as Record<string, unknown>;
  const parts: string[] = [];
  if (typeof p.score === "number") parts.push(`score ${p.score}`);
  if (typeof p.band === "string") parts.push(p.band.toLowerCase());
  if (typeof p.decision === "string") parts.push(`decision ${humanize(p.decision).toLowerCase()}`);
  if (typeof p.reason === "string") parts.push(p.reason);
  if (typeof p.note === "string") parts.push(`“${p.note}”`);
  if (typeof p.channel === "string") parts.push(humanize(p.channel).toLowerCase());
  return parts.length ? `: ${parts.join(", ")}` : "";
}
