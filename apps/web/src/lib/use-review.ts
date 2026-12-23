"use client";

import type { ReviewOrder } from "@ordershield/shared";
import { useState } from "react";
import { orderName } from "./order-detail";
import { useToast } from "./toast";
import { send } from "./use-api";

/** Approves or cancels an order on hold, and says so. */
export function useReview(onDone: (decision: ReviewOrder["decision"], orderId: string) => void) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function decide(
    order: { id: string; orderNumber: string | null; externalId: string },
    decision: ReviewOrder["decision"],
    note?: string,
  ) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await send(`/orders/${order.id}/review`, "POST", { decision, note: note || undefined });
      toast(`${orderName(order)} ${decision === "APPROVE" ? "approved" : "cancelled"}`);
      onDone(decision, order.id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, decide };
}
