"use client";

import type { PaymentIntentView, PublicVerificationView } from "@ordershield/shared";
import { useState } from "react";
import { apiFetch } from "../../../lib/api";
import { rupees } from "../../../lib/format";

interface RazorpayResponse {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open(): void };
  }
}

const CHECKOUT_SRC = "https://checkout.razorpay.com/v1/checkout.js";

function loadCheckout(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = CHECKOUT_SRC;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Could not load Razorpay Checkout"));
    document.body.appendChild(script);
  });
}

/**
 * "Pay online and save ₹X": opens Razorpay Checkout (test or live keys) or, in local
 * development, a mock checkout that moves no money.
 */
export function PayOnline(props: {
  base: string;
  orderAmountPaise: number;
  discountPaise: number;
  onDone: (res: Response) => Promise<void>;
  onError: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [mock, setMock] = useState<PaymentIntentView | null>(null);

  async function start() {
    setBusy(true);
    try {
      const res = await apiFetch(`${props.base}/pay`, { method: "POST" });
      if (!res.ok) {
        await props.onDone(res);
        return;
      }
      const intent = (await res.json()) as PaymentIntentView;
      if (intent.provider === "mock") {
        setMock(intent);
        return;
      }
      await loadCheckout();
      if (!window.Razorpay) throw new Error("Razorpay Checkout unavailable");
      new window.Razorpay({
        key: intent.keyId,
        amount: intent.amountPaise,
        currency: intent.currency,
        name: intent.brandName,
        description: `Order ${intent.orderNumber}`,
        order_id: intent.providerOrderId,
        handler: (r: RazorpayResponse) => {
          void apiFetch(`${props.base}/pay/confirm`, {
            method: "POST",
            body: JSON.stringify({
              providerOrderId: r.razorpay_order_id,
              providerPaymentId: r.razorpay_payment_id,
              signature: r.razorpay_signature,
            }),
          }).then(props.onDone);
        },
        theme: { color: "#047857" },
      }).open();
    } catch (error) {
      props.onError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function finishMock(outcome: "success" | "failure") {
    if (!mock) return;
    setBusy(true);
    const res = await apiFetch(`${props.base}/pay/mock`, {
      method: "POST",
      body: JSON.stringify({ providerOrderId: mock.providerOrderId, outcome }),
    }).catch(() => null);
    setMock(null);
    setBusy(false);
    if (res) await props.onDone(res);
    if (outcome === "failure")
      props.onError("Payment failed. You can try again or pay on delivery.");
  }

  const payable = props.orderAmountPaise - props.discountPaise;
  if (mock) {
    return (
      <section className="flex flex-col gap-3 rounded-xl border-2 border-dashed border-amber-400 bg-amber-50 p-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">
          Test checkout, no real money moves
        </p>
        <p className="text-lg font-semibold">Pay {rupees(mock.amountPaise)}</p>
        <button
          type="button"
          disabled={busy}
          onClick={() => void finishMock("success")}
          className="rounded-lg bg-emerald-700 px-4 py-3 font-medium text-white disabled:opacity-60"
        >
          Simulate successful payment
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void finishMock("failure")}
          className="text-sm text-slate-600 underline"
        >
          Simulate a failed payment
        </button>
      </section>
    );
  }
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => void start()}
      className="rounded-lg bg-amber-500 px-4 py-3 font-medium text-slate-900 hover:bg-amber-400 disabled:opacity-60"
    >
      Pay {rupees(payable)} online and save {rupees(props.discountPaise)}
    </button>
  );
}

export type { PublicVerificationView };
