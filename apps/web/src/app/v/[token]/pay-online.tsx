"use client";

import type { PaymentIntentView } from "@ordershield/shared";
import { useState } from "react";
import { Button } from "../../../components/ui";
import { apiFetch } from "../../../lib/api";
import { rupees } from "../../../lib/format";
import { useText } from "../../../lib/language";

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
  /** With null when the payment itself failed. */
  onError: (message: string | null) => void;
}) {
  const t = useText();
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
        theme: { color: "#2b4acb" },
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
    if (outcome === "failure") props.onError(null);
  }

  const payable = props.orderAmountPaise - props.discountPaise;
  if (mock) {
    return (
      <section className="flex flex-col gap-3 rounded-2xl border-2 border-dashed border-medium bg-warn-soft p-5">
        <p className="text-sm font-medium text-warn-ink">Test checkout. No real money moves.</p>
        <p className="display text-3xl leading-none">Pay {rupees(mock.amountPaise)}</p>
        <Button size="lg" disabled={busy} onClick={() => void finishMock("success")}>
          Simulate a successful payment
        </Button>
        <Button variant="ghost" disabled={busy} onClick={() => void finishMock("failure")}>
          Simulate a failed payment
        </Button>
      </section>
    );
  }
  return (
    <div className="rounded-2xl bg-brand-soft p-5">
      <p className="font-semibold text-brand-ink">{t.payAndSave(props.discountPaise)}</p>
      <p className="mt-1.5 flex items-baseline gap-2.5">
        <span className="display text-4xl leading-none tabular-nums">{rupees(payable)}</span>
        <s className="tabular-nums text-ink-3">{rupees(props.orderAmountPaise)}</s>
      </p>
      <Button size="lg" disabled={busy} onClick={() => void start()} className="mt-4 h-14 w-full">
        {busy ? t.opening : t.payNow(payable)}
      </Button>
    </div>
  );
}
