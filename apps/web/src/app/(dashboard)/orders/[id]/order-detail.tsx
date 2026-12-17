"use client";

import type { OrderStatus, PaymentMethod, RiskBand, RiskReason } from "@ordershield/shared";
import Link from "next/link";
import { useState } from "react";
import {
  Badge,
  BAND_TONE,
  Button,
  Card,
  ErrorNote,
  inputClass,
  PageHeader,
  STATUS_TONE,
} from "../../../../components/ui";
import { dateTime, humanize, rupees } from "../../../../lib/format";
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

const ACTION_TONE: Record<string, "gray" | "green" | "amber" | "red" | "blue"> = {
  PENDING: "gray",
  IN_PROGRESS: "blue",
  COMPLETED: "green",
  FAILED: "red",
  SKIPPED: "gray",
};

export function OrderDetailView({ id }: { id: string }) {
  const { data: order, error, reload } = useApi<OrderDetail>(`/orders/${id}`);
  const canEdit = useCanEdit();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  async function recordOutcome(status: "DELIVERED" | "RTO") {
    setBusy(true);
    setActionError(null);
    try {
      await send(`/orders/${id}/outcome`, "PUT", { status });
      reload();
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function review(decision: "APPROVE" | "CANCEL") {
    setBusy(true);
    setActionError(null);
    try {
      await send(`/orders/${id}/review`, "POST", { decision, note: note || undefined });
      setNote("");
      reload();
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!order) return <p className="text-sm text-slate-500">Loading…</p>;
  const risk = order.riskAssessments[0];
  const a = order.shippingAddress;
  const reviewable = order.status === "ON_HOLD" || order.status === "AWAITING_CUSTOMER";
  const shippable = order.status === "APPROVED" || order.status === "CONFIRMED";
  const shadowP = risk?.features?.model_rto_probability;
  const shadowVersion = risk?.features?.model_version;
  const history = order.customerHistory;

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/orders" className="text-slate-500 hover:underline">
          ← Orders
        </Link>
      </p>
      <PageHeader
        title={`Order ${order.orderNumber ?? order.externalId}`}
        subtitle={`${dateTime(order.placedAt)} · ${order.store.name} · external id ${order.externalId}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Badge tone={STATUS_TONE[order.status]}>{humanize(order.status)}</Badge>
            {order.outcome && (
              <Badge tone={STATUS_TONE[order.outcome.status]}>
                {humanize(order.outcome.status)}
              </Badge>
            )}
          </div>
        }
      />

      {reviewable && canEdit && (
        <Card className="mb-6 border-amber-300 bg-amber-50" title="Needs a decision">
          <p className="mb-3 text-sm text-amber-900">
            {order.status === "ON_HOLD"
              ? "This order is on hold for review."
              : "The customer has not answered yet. Deciding now closes their link."}
          </p>
          <div className="flex flex-wrap gap-2">
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Note (optional), e.g. called the customer"
              className={`${inputClass} min-w-64 flex-1`}
            />
            <Button disabled={busy} onClick={() => void review("APPROVE")}>
              Approve and ship
            </Button>
            <Button variant="danger" disabled={busy} onClick={() => void review("CANCEL")}>
              Cancel order
            </Button>
          </div>
          <div className="mt-3">
            <ErrorNote>{actionError}</ErrorNote>
          </div>
        </Card>
      )}

      {shippable && canEdit && (
        <Card
          className="mb-6"
          title={order.outcome ? "Correct the delivery outcome" : "Delivery outcome"}
        >
          <p className="mb-3 text-sm text-slate-600">
            Usually reported by your courier integration. Record it here if you track deliveries
            elsewhere; outcomes feed the RTO rate, customer and PIN-code history, and model
            training.
          </p>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              disabled={busy || order.outcome?.status === "DELIVERED"}
              onClick={() => void recordOutcome("DELIVERED")}
            >
              Delivered
            </Button>
            <Button
              variant="danger"
              disabled={busy || order.outcome?.status === "RTO"}
              onClick={() => void recordOutcome("RTO")}
            >
              Returned (RTO)
            </Button>
          </div>
          {!reviewable && (
            <div className="mt-3">
              <ErrorNote>{actionError}</ErrorNote>
            </div>
          )}
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          <Card
            title="Risk"
            actions={
              risk && <span className="text-xs text-slate-500">model {risk.modelVersion}</span>
            }
          >
            {risk ? (
              <>
                <div className="mb-4 flex items-center gap-3">
                  <span className="text-4xl font-semibold tabular-nums">{risk.score}</span>
                  <Badge tone={BAND_TONE[risk.band]}>{humanize(risk.band)} risk</Badge>
                </div>
                <ul className="flex flex-col gap-2 text-sm">
                  {risk.reasons.map((r) => (
                    <li key={r.code} className="flex justify-between gap-4">
                      <span>{r.message}</span>
                      <span
                        className={`tabular-nums ${r.weight > 0 ? "text-red-700" : "text-emerald-700"}`}
                      >
                        {r.weight > 0 ? `+${r.weight}` : r.weight}
                      </span>
                    </li>
                  ))}
                  {risk.reasons.length === 0 && (
                    <li className="text-slate-500">No risk signals.</li>
                  )}
                </ul>
                {typeof shadowP === "number" && risk.modelVersion.startsWith("rules") && (
                  <p className="mt-4 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                    Trained model (shadow, {String(shadowVersion)}): {(shadowP * 100).toFixed(0)}%
                    chance of RTO. Recorded for comparison; it does not change this order.
                  </p>
                )}
              </>
            ) : (
              <p className="text-sm text-slate-500">Not scored yet.</p>
            )}
          </Card>

          <Card title="Items">
            <table className="w-full text-sm">
              <tbody className="divide-y divide-slate-100">
                {order.items.map((i) => (
                  <tr key={i.id}>
                    <td className="py-2">
                      {i.name} <span className="text-slate-500">× {i.quantity}</span>
                    </td>
                    <td className="py-2 text-right tabular-nums">
                      {rupees(i.unitPricePaise * i.quantity)}
                    </td>
                  </tr>
                ))}
                <tr>
                  <td className="py-2 font-medium">
                    Total ({order.paymentMethod === "COD" ? "cash on delivery" : "prepaid"})
                  </td>
                  <td className="py-2 text-right font-medium tabular-nums">
                    {rupees(order.amountPaise)}
                  </td>
                </tr>
              </tbody>
            </table>
          </Card>

          <Card title="Timeline">
            <ol className="relative flex flex-col gap-4 border-l border-slate-200 pl-5 text-sm">
              {order.events.map((e) => (
                <li key={e.id}>
                  <span className="absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full border-2 border-white bg-emerald-600" />
                  <p className="font-medium">{humanize(e.type)}</p>
                  <p className="text-xs text-slate-500">
                    {dateTime(e.createdAt)} · {humanize(e.actorType)}
                    {eventDetail(e.payload)}
                  </p>
                </li>
              ))}
            </ol>
          </Card>
        </div>

        <div className="flex flex-col gap-6">
          <Card title="Customer">
            <p className="font-medium">{order.customer.name ?? "–"}</p>
            <p className="text-sm text-slate-600">{order.customer.phoneE164}</p>
            {order.customer.email && (
              <p className="text-sm text-slate-600">{order.customer.email}</p>
            )}
            <p className="mt-3 text-xs text-slate-500">
              {history.otherOrders} other order{history.otherOrders === 1 ? "" : "s"} with you ·{" "}
              {history.outcomes.DELIVERED ?? 0} delivered · {history.outcomes.RTO ?? 0} RTO
            </p>
          </Card>

          <Card
            title="Ship to"
            actions={
              a.qualityScore !== null && (
                <Badge tone={a.qualityScore >= 60 ? "green" : "amber"}>
                  Address quality {a.qualityScore}
                </Badge>
              )
            }
          >
            <address className="text-sm not-italic leading-6 text-slate-700">
              {a.name && (
                <>
                  {a.name}
                  <br />
                </>
              )}
              {a.line1}
              {a.line2 && `, ${a.line2}`}
              <br />
              {a.landmark && (
                <>
                  {a.landmark}
                  <br />
                </>
              )}
              {a.city}, {a.state} {a.pincode}
            </address>
          </Card>

          <Card title="Actions">
            {order.actions.length === 0 ? (
              <p className="text-sm text-slate-500">No rule matched; order approved.</p>
            ) : (
              <ul className="flex flex-col gap-2 text-sm">
                {order.actions.map((act) => (
                  <li key={act.id} className="flex items-start justify-between gap-2">
                    <span>
                      {humanize(act.type)}
                      {act.error && (
                        <span className="block text-xs text-slate-500">{act.error}</span>
                      )}
                    </span>
                    <Badge tone={ACTION_TONE[act.status]}>{humanize(act.status)}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {order.verifications.map((v) => (
            <Card key={v.id} title={`Verification · ${humanize(v.channel)}`}>
              <dl className="grid grid-cols-2 gap-y-1 text-sm">
                <dt className="text-slate-500">Status</dt>
                <dd>{humanize(v.status)}</dd>
                <dt className="text-slate-500">Reminders</dt>
                <dd>{v.remindersSent}</dd>
                <dt className="text-slate-500">{v.respondedAt ? "Answered" : "Expires"}</dt>
                <dd>{dateTime(v.respondedAt ?? v.expiresAt)}</dd>
                {v.requiresAddressFix && (
                  <>
                    <dt className="text-slate-500">Asked for</dt>
                    <dd>Address fix</dd>
                  </>
                )}
                {v.prepaidDiscountPaise !== null && (
                  <>
                    <dt className="text-slate-500">Prepaid offer</dt>
                    <dd>{rupees(v.prepaidDiscountPaise)} off</dd>
                  </>
                )}
              </dl>
              <Link
                href={`/messages?orderId=${order.id}`}
                className="mt-3 inline-block text-xs text-emerald-800 underline"
              >
                Messages sent
              </Link>
            </Card>
          ))}

          {order.payments.length > 0 && (
            <Card title="Online payments">
              <ul className="flex flex-col gap-2 text-sm">
                {order.payments.map((p) => (
                  <li key={p.id} className="flex justify-between gap-2">
                    <span>
                      {rupees(p.amountPaise)} via {p.provider}
                      {p.discountPaise > 0 && (
                        <span className="block text-xs text-slate-500">
                          {rupees(p.discountPaise)} discount
                        </span>
                      )}
                    </span>
                    <Badge
                      tone={p.status === "PAID" ? "green" : p.status === "FAILED" ? "red" : "gray"}
                    >
                      {humanize(p.status)}
                    </Badge>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </>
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
  return parts.length ? ` · ${parts.join(" · ")}` : "";
}
