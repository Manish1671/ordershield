"use client";

import { ArrowUpRight, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { rupees } from "../lib/format";
import { isReviewable, type OrderDetail, orderName } from "../lib/order-detail";
import { useCanEdit } from "../lib/session";
import { useApi } from "../lib/use-api";
import { useHotkeys } from "../lib/use-hotkeys";
import { useReview } from "../lib/use-review";
import { ConfirmDialog } from "./confirm-dialog";
import { Kbd } from "./kbd";
import { RiskScore } from "./risk-score";
import { Button, buttonClass, ErrorNote, PinCode, Skeleton, StatusBadge } from "./ui";

/** Quick view of one order beside the list: why it scored, where it goes, and the decision. */
export function OrderPanel(props: { id: string; onClose: () => void; onReviewed: () => void }) {
  const { data, error, reload } = useApi<OrderDetail>(`/orders/${props.id}`);
  const canEdit = useCanEdit();
  const [cancelling, setCancelling] = useState(false);
  const review = useReview(() => {
    reload();
    props.onReviewed();
  });
  // While the next order loads, the last one stays on screen but can no longer be acted on.
  const current = data?.id === props.id;
  const reviewable = data !== null && current && canEdit && isReviewable(data);
  useHotkeys({
    a: reviewable ? () => void review.decide(data, "APPROVE") : undefined,
    x: reviewable ? () => setCancelling(true) : undefined,
  });

  if (!data) {
    return (
      <div className="flex flex-col gap-4 p-5" role="status" aria-label="Loading order">
        <ErrorNote>{error}</ErrorNote>
        <Skeleton className="h-9 w-40" />
        <Skeleton className="h-28" />
        <Skeleton className="h-40" />
      </div>
    );
  }
  const risk = data.riskAssessments[0];
  const a = data.shippingAddress;
  const { DELIVERED = 0, RTO = 0 } = data.customerHistory.outcomes;
  return (
    <div className={`transition-opacity ${current ? "" : "opacity-60"}`} aria-busy={!current}>
      <div className="flex items-start justify-between gap-3 p-5 pb-4">
        <div className="min-w-0">
          <h2 className="display truncate text-2xl leading-tight">{orderName(data)}</h2>
          <p className="mt-1 text-sm text-ink-2">
            {rupees(data.amountPaise)}{" "}
            {data.paymentMethod === "COD" ? "cash on delivery" : "prepaid"}
          </p>
        </div>
        <button
          type="button"
          onClick={props.onClose}
          aria-label="Close quick view"
          className="-mr-2 -mt-1 grid size-9 shrink-0 place-items-center rounded-lg text-ink-3 hover:bg-track hover:text-ink"
        >
          <X className="size-[18px]" aria-hidden="true" />
        </button>
      </div>

      {reviewable && (
        <div className="mx-5 mb-5 rounded-xl bg-warn-soft p-4">
          <p className="text-sm font-medium text-warn-ink">
            {data.status === "ON_HOLD"
              ? "Held for you. It ships only if you approve it."
              : "Waiting for the customer. Deciding now closes their link."}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button disabled={review.busy} onClick={() => void review.decide(data, "APPROVE")}>
              Approve
            </Button>
            <Button variant="danger" disabled={review.busy} onClick={() => setCancelling(true)}>
              Cancel order
            </Button>
          </div>
        </div>
      )}
      {review.error && (
        <div className="mx-5 mb-5">
          <ErrorNote>{review.error}</ErrorNote>
        </div>
      )}

      <section aria-label="Risk" className="border-t border-line p-5">
        {risk ? (
          <>
            <RiskScore risk={risk} />
            <ul className="mt-4 flex flex-col gap-2 text-sm">
              {risk.reasons.slice(0, 4).map((r) => (
                <li key={r.code} className="flex justify-between gap-4">
                  <span className="text-ink-2">{r.message}</span>
                  <span className="font-medium tabular-nums">
                    {r.weight > 0 ? `+${r.weight}` : r.weight < 0 ? `−${-r.weight}` : "0"}
                  </span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="text-sm text-ink-3">Not scored yet. This usually takes a few seconds.</p>
        )}
      </section>

      <section aria-label="Ship to" className="border-t border-line p-5">
        <address className="label-type text-[1.05rem] not-italic leading-snug">
          <span className="block text-xl font-semibold">
            {a.name ?? data.customer.name ?? "No name"}
          </span>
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
        <p className="mt-3 text-sm text-ink-2">
          {data.customerHistory.otherOrders === 0
            ? "First order from this customer."
            : `Earlier orders: ${DELIVERED} delivered, ${RTO} returned.`}{" "}
          <span className="tabular-nums">{data.customer.phoneE164}</span>
        </p>
      </section>

      <div className="flex items-center justify-between gap-3 border-t border-line p-5">
        <StatusBadge status={data.outcome?.status ?? data.status} />
        <Link href={`/orders/${data.id}`} className={buttonClass("secondary", "sm")}>
          Open full order
          <ArrowUpRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
      {cancelling && (
        <ConfirmDialog
          title={`Cancel ${orderName(data)}?`}
          confirmLabel="Cancel order"
          onConfirm={() => void review.decide(data, "CANCEL")}
          onClose={() => setCancelling(false)}
        >
          It will not be shipped, and the customer&apos;s link stops working. This cannot be undone.
        </ConfirmDialog>
      )}
    </div>
  );
}

/** What the keyboard does on the orders page. */
export function OrderKeys({ open }: { open: boolean }) {
  return (
    <p className="hidden items-center gap-x-4 gap-y-1 text-[13px] text-ink-3 xl:flex">
      <span className="inline-flex items-center gap-1">
        <Kbd>J</Kbd>
        <Kbd>K</Kbd> next and previous
      </span>
      {open && (
        <>
          <span className="inline-flex items-center gap-1">
            <Kbd>A</Kbd> approve
          </span>
          <span className="inline-flex items-center gap-1">
            <Kbd>X</Kbd> cancel
          </span>
          <span className="inline-flex items-center gap-1">
            <Kbd>Enter</Kbd> open
          </span>
          <span className="inline-flex items-center gap-1">
            <Kbd>Esc</Kbd> close
          </span>
        </>
      )}
    </p>
  );
}
