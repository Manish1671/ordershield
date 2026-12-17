"use client";

import type { AddressInput, PublicVerificationView } from "@ordershield/shared";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { apiFetch } from "../../../lib/api";
import { dateTime, rupees } from "../../../lib/format";
import { PayOnline } from "./pay-online";

type Issue = { code: string; message: string; suggestion: string };
type Mode = "view" | "edit" | "cancel";

const STATUS_TEXT: Record<Exclude<PublicVerificationView["status"], "OPEN">, string> = {
  CONFIRMED: "Thanks! Your order is confirmed and will be shipped soon.",
  ADDRESS_UPDATED: "Thanks! We saved your address and confirmed your order.",
  CANCELLED: "Your order has been cancelled. You have not been charged.",
  EXPIRED: "This link has expired. Please contact the store if you still want this order.",
  PAID: "Payment received. Your order is confirmed and prepaid.",
};

export function VerifyOrder({ token }: { token: string }) {
  const base = `/public/verifications/${encodeURIComponent(token)}`;
  const [view, setView] = useState<PublicVerificationView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("view");
  const [busy, setBusy] = useState(false);
  const [addressSaved, setAddressSaved] = useState(false);

  const handle = useCallback(async (res: Response) => {
    if (res.ok) {
      const next = (await res.json()) as PublicVerificationView;
      setView(next);
      setMode(next.status === "OPEN" && next.requiresAddressFix ? "edit" : "view");
      setError(null);
      return;
    }
    const body = (await res.json().catch(() => ({}))) as { message?: string };
    setError(
      res.status === 404
        ? "We could not find this link. Please check the message you received."
        : (body.message ?? `Something went wrong (${res.status}). Please try again.`),
    );
  }, []);

  useEffect(() => {
    apiFetch(base)
      .then(handle)
      .catch(() => setError("Could not reach the server. Please try again."));
  }, [base, handle]);

  async function post(path: string, body: unknown = {}) {
    setBusy(true);
    try {
      await handle(
        await apiFetch(`${base}/${path}`, { method: "POST", body: JSON.stringify(body) }),
      );
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!view) {
    return (
      <Shell>
        <p className="text-slate-600">{error ?? "Loading your order…"}</p>
      </Shell>
    );
  }

  const open = view.status === "OPEN";
  return (
    <Shell brand={view.brandName}>
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-baseline justify-between gap-4">
          <h1 className="text-lg font-semibold">Order {view.orderNumber}</h1>
          <p className="text-lg font-semibold">{rupees(view.amountPaise)}</p>
        </div>
        <p className="text-sm text-slate-500">
          Placed {dateTime(view.placedAt)} ·{" "}
          {view.paymentMethod === "COD" ? "Cash on delivery" : "Paid online"}
        </p>
        <ul className="mt-4 divide-y divide-slate-100 text-sm">
          {view.items.map((item, i) => (
            <li key={i} className="flex justify-between gap-4 py-2">
              <span>
                {item.name} × {item.quantity}
              </span>
              <span className="text-slate-600">{rupees(item.unitPricePaise * item.quantity)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-4 rounded-lg bg-slate-50 p-3 text-sm">
          <p className="font-medium">Delivering to</p>
          <AddressText address={view.address} />
        </div>
      </section>

      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {!open && (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">
          {STATUS_TEXT[view.status as keyof typeof STATUS_TEXT]}
        </p>
      )}

      {open && mode === "view" && (
        <section className="flex flex-col gap-3">
          {addressSaved && (
            <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
              Address saved. Choose how you would like to pay.
            </p>
          )}
          {view.prepaidDiscountPaise ? (
            <PayOnline
              base={base}
              orderAmountPaise={view.amountPaise}
              discountPaise={view.prepaidDiscountPaise}
              onDone={handle}
              onError={setError}
            />
          ) : null}
          <button
            type="button"
            disabled={busy}
            onClick={() => void post("confirm")}
            className="rounded-lg bg-emerald-700 px-4 py-3 font-medium text-white hover:bg-emerald-800 disabled:opacity-60"
          >
            Confirm order ({view.paymentMethod === "COD" ? "pay on delivery" : "prepaid"})
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => setMode("edit")}
            className="rounded-lg border border-slate-300 bg-white px-4 py-3 font-medium hover:bg-slate-50"
          >
            Edit delivery address
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => setMode("cancel")}
            className="px-4 py-2 text-sm text-slate-500 underline"
          >
            I don&apos;t want this order
          </button>
          <p className="text-center text-xs text-slate-400">
            Link valid until {dateTime(view.expiresAt)}
          </p>
        </section>
      )}

      {open && mode === "edit" && (
        <AddressForm
          base={base}
          initial={view.address}
          issues={view.addressIssues}
          required={view.requiresAddressFix}
          busy={busy}
          paymentChoiceNext={view.paymentMethod === "COD" && view.prepaidDiscountPaise !== null}
          onCancel={view.requiresAddressFix ? undefined : () => setMode("view")}
          onSubmit={(address) => void post("address", address).then(() => setAddressSaved(true))}
        />
      )}

      {open && mode === "cancel" && (
        <CancelForm
          busy={busy}
          onBack={() => setMode("view")}
          onSubmit={(reason) => void post("cancel", reason ? { reason } : {})}
        />
      )}
    </Shell>
  );
}

function Shell({ brand, children }: { brand?: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col gap-4 px-4 py-8">
      <p className="text-sm font-medium text-slate-500">{brand ?? " "}</p>
      {children}
      <p className="mt-auto pt-6 text-center text-xs text-slate-400">
        Order verification by OrderShield
      </p>
    </main>
  );
}

function AddressText({ address: a }: { address: AddressInput }) {
  return (
    <p className="text-slate-700">
      {a.name && (
        <>
          {a.name}
          <br />
        </>
      )}
      {a.line1}
      {a.line2 && `, ${a.line2}`}
      {a.landmark && (
        <>
          <br />
          {a.landmark}
        </>
      )}
      <br />
      {a.city}, {a.state} {a.pincode}
    </p>
  );
}

const FIELDS: { name: keyof AddressInput; label: string; hint?: string; required?: boolean }[] = [
  { name: "name", label: "Full name" },
  {
    name: "line1",
    label: "House / flat no., building",
    hint: "e.g. Flat 302, Shanti Residency",
    required: true,
  },
  { name: "line2", label: "Street, area or locality", hint: "e.g. Lane 4, Koregaon Park" },
  { name: "landmark", label: "Landmark", hint: "e.g. opposite HDFC Bank" },
  { name: "city", label: "City", required: true },
  { name: "state", label: "State", required: true },
  { name: "pincode", label: "PIN code", required: true },
];

function AddressForm(props: {
  base: string;
  initial: AddressInput;
  issues: Issue[];
  required: boolean;
  busy: boolean;
  /** A pay-online offer is open, so saving does not confirm the order yet. */
  paymentChoiceNext: boolean;
  onCancel?: () => void;
  onSubmit: (address: AddressInput) => void;
}) {
  const [address, setAddress] = useState<AddressInput>(props.initial);
  const [issues, setIssues] = useState<Issue[]>(props.issues);

  // Live completeness hints while the customer types (debounced).
  useEffect(() => {
    if (!/^[1-9]\d{5}$/.test(address.pincode) || !address.line1 || !address.city || !address.state)
      return;
    const timer = setTimeout(() => {
      apiFetch(`${props.base}/address-quality`, { method: "POST", body: JSON.stringify(address) })
        .then((res) => (res.ok ? res.json() : null))
        .then((q: { issues?: Issue[] } | null) => q?.issues && setIssues(q.issues))
        .catch(() => undefined);
    }, 600);
    return () => clearTimeout(timer);
  }, [address, props.base]);

  function submit(event: FormEvent) {
    event.preventDefault();
    const clean = Object.fromEntries(
      Object.entries(address).map(([k, v]) => [k, typeof v === "string" ? v.trim() : v]),
    ) as AddressInput;
    props.onSubmit(clean);
  }

  return (
    <form
      onSubmit={submit}
      className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5"
    >
      <h2 className="font-semibold">
        {props.required ? "Please complete your delivery address" : "Edit delivery address"}
      </h2>
      {issues.length > 0 && (
        <ul className="list-disc rounded-lg bg-amber-50 py-2 pl-8 pr-3 text-sm text-amber-900">
          {issues.map((i) => (
            <li key={i.code}>{i.suggestion}</li>
          ))}
        </ul>
      )}
      {FIELDS.map((f) => (
        <label key={f.name} className="flex flex-col gap-1 text-sm">
          {f.label}
          <input
            name={f.name}
            value={address[f.name] ?? ""}
            required={f.required}
            placeholder={f.hint}
            inputMode={f.name === "pincode" ? "numeric" : undefined}
            maxLength={f.name === "pincode" ? 6 : 200}
            onChange={(e) => setAddress((a) => ({ ...a, [f.name]: e.target.value }))}
            className="rounded-md border border-slate-300 px-3 py-2"
          />
        </label>
      ))}
      <button
        type="submit"
        disabled={props.busy}
        className="mt-2 rounded-lg bg-emerald-700 px-4 py-3 font-medium text-white hover:bg-emerald-800 disabled:opacity-60"
      >
        {props.paymentChoiceNext ? "Save address" : "Save address and confirm order"}
      </button>
      {props.onCancel && (
        <button type="button" onClick={props.onCancel} className="text-sm text-slate-500 underline">
          Back
        </button>
      )}
    </form>
  );
}

function CancelForm(props: {
  busy: boolean;
  onBack: () => void;
  onSubmit: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        props.onSubmit(reason.trim());
      }}
      className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5"
    >
      <h2 className="font-semibold">Cancel this order?</h2>
      <label className="flex flex-col gap-1 text-sm">
        Reason (optional)
        <input
          value={reason}
          maxLength={300}
          onChange={(e) => setReason(e.target.value)}
          className="rounded-md border border-slate-300 px-3 py-2"
        />
      </label>
      <button
        type="submit"
        disabled={props.busy}
        className="rounded-lg bg-red-700 px-4 py-3 font-medium text-white hover:bg-red-800 disabled:opacity-60"
      >
        Yes, cancel my order
      </button>
      <button type="button" onClick={props.onBack} className="text-sm text-slate-500 underline">
        No, go back
      </button>
    </form>
  );
}
