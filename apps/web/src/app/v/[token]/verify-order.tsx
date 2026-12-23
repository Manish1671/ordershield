"use client";

import type { AddressInput, PublicVerificationView } from "@ordershield/shared";
import {
  BadgeCheck,
  Ban,
  Clock,
  Lightbulb,
  type LucideIcon,
  MapPin,
  Pencil,
  ShieldCheck,
  Unlink,
} from "lucide-react";
import { type FormEvent, type ReactNode, useCallback, useEffect, useState } from "react";
import { LogoMark } from "../../../components/logo";
import { Button, ErrorNote, Field, inputClass, PinCode, Skeleton } from "../../../components/ui";
import { apiFetch } from "../../../lib/api";
import { dateTime, rupees } from "../../../lib/format";
import { PayOnline } from "./pay-online";

type Issue = PublicVerificationView["addressIssues"][number];
const UNKNOWN_LINK =
  "This link is not one of ours, or part of it is missing. Open it again from the message you received.";

type Mode = "view" | "edit" | "cancel";

/** Big enough for a thumb, and 16px text so phones do not zoom into the field. */
const touchInput = `${inputClass} h-12 w-full text-base`;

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
        ? UNKNOWN_LINK
        : (body.message ?? `Something went wrong (${res.status}). Please try again.`),
    );
  }, []);

  const load = useCallback(
    () =>
      apiFetch(base)
        .then(handle)
        .catch(() => setError("Could not reach the server. Please try again.")),
    [base, handle],
  );
  useEffect(() => {
    void load();
  }, [load]);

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
        {error ? (
          <div className="flex flex-col items-start pt-6">
            <span className="mb-4 grid size-14 place-items-center rounded-2xl bg-track text-ink-2">
              <Unlink className="size-7" aria-hidden="true" />
            </span>
            <Heading title="We can't open this order" text={error} />
            {error !== UNKNOWN_LINK && (
              <Button size="lg" className="mt-6" onClick={() => void load()}>
                Try again
              </Button>
            )}
          </div>
        ) : (
          <div role="status" aria-label="Loading your order" className="flex flex-col gap-4">
            <Skeleton className="h-16 w-4/5" />
            <Skeleton className="h-56 rounded-2xl" />
            <Skeleton className="h-14 rounded-xl" />
          </div>
        )}
      </Shell>
    );
  }

  if (view.status !== "OPEN") {
    return (
      <Shell brand={view.brandName}>
        <Done view={view} />
        <OrderSummary view={view} />
      </Shell>
    );
  }

  if (mode === "edit") {
    return (
      <Shell brand={view.brandName}>
        <Heading
          title={view.requiresAddressFix ? "Help us find your door" : "Change your address"}
          text={
            view.requiresAddressFix
              ? `Your address for order ${view.orderNumber} is missing details the courier needs.`
              : `Order ${view.orderNumber}, ${rupees(view.amountPaise)}`
          }
        />
        <ErrorNote>{error}</ErrorNote>
        <AddressForm
          base={base}
          initial={view.address}
          issues={view.addressIssues}
          busy={busy}
          paymentChoiceNext={view.paymentMethod === "COD" && view.prepaidDiscountPaise !== null}
          onCancel={view.requiresAddressFix ? undefined : () => setMode("view")}
          onSubmit={(address) => void post("address", address).then(() => setAddressSaved(true))}
        />
        {view.requiresAddressFix && <OrderSummary view={view} hideAddress />}
      </Shell>
    );
  }

  if (mode === "cancel") {
    return (
      <Shell brand={view.brandName}>
        <Heading
          title="Cancel this order?"
          text={`Order ${view.orderNumber}, ${rupees(view.amountPaise)}. It will not be shipped.`}
        />
        <ErrorNote>{error}</ErrorNote>
        <CancelForm
          busy={busy}
          onBack={() => setMode("view")}
          onSubmit={(reason) => void post("cancel", reason ? { reason } : {})}
        />
      </Shell>
    );
  }

  const offer = view.prepaidDiscountPaise;
  const cod = view.paymentMethod === "COD";
  return (
    <Shell brand={view.brandName}>
      <Heading
        title={addressSaved ? "Address saved. How will you pay?" : "Is this order right?"}
        text={
          addressSaved
            ? "Choose one and your order is confirmed."
            : "Confirm it and we will get it on its way to you."
        }
      />
      <OrderSummary view={view} onEdit={() => setMode("edit")} />
      <ErrorNote>{error}</ErrorNote>
      <section aria-label="Confirm" className="flex flex-col gap-3">
        {offer ? (
          <PayOnline
            base={base}
            orderAmountPaise={view.amountPaise}
            discountPaise={offer}
            onDone={handle}
            onError={setError}
          />
        ) : null}
        <Button
          size="lg"
          variant={offer ? "secondary" : "primary"}
          disabled={busy}
          onClick={() => void post("confirm")}
          className="h-14"
        >
          {!cod
            ? "Yes, confirm my order"
            : offer
              ? `Confirm and pay ${rupees(view.amountPaise)} at the door`
              : "Yes, I will pay on delivery"}
        </Button>
        <Button variant="ghost" size="lg" disabled={busy} onClick={() => setMode("cancel")}>
          I don&apos;t want this order
        </Button>
        <p className="text-center text-[13px] text-ink-3">
          This link works until {dateTime(view.expiresAt)}
        </p>
      </section>
    </Shell>
  );
}

function Shell({ brand, children }: { brand?: string; children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 px-5 pb-6 pt-5">
      {brand && <p className="display border-b border-line pb-4 text-lg leading-tight">{brand}</p>}
      {children}
      <p className="mt-auto flex items-center justify-center gap-1.5 pt-6 text-[13px] text-ink-3">
        <LogoMark className="size-4" />
        Checked by OrderShield{brand && ` for ${brand}`}
      </p>
    </main>
  );
}

function Heading({ title, text }: { title: string; text: string }) {
  return (
    <div>
      <h1 className="display text-[2rem] leading-[1.05]">{title}</h1>
      <p className="mt-2 leading-snug text-ink-2">{text}</p>
    </div>
  );
}

function outcomeOf(view: PublicVerificationView): {
  icon: LucideIcon;
  tone: string;
  title: string;
  text: string;
} {
  const good = "bg-good-soft text-good-ink";
  const cod = view.paymentMethod === "COD";
  switch (view.status) {
    case "PAID":
      return {
        icon: ShieldCheck,
        tone: good,
        title: "Paid. You're all set",
        text: "Your order is confirmed. There is nothing to pay at the door.",
      };
    case "ADDRESS_UPDATED":
      return {
        icon: MapPin,
        tone: good,
        title: "Thanks, address saved",
        text: "Your order is confirmed and will go to the address below.",
      };
    case "CANCELLED":
      return {
        icon: Ban,
        tone: "bg-track text-ink-2",
        title: "Order cancelled",
        text: cod
          ? "It will not be shipped, and there is nothing to pay."
          : "It will not be shipped. Contact the store about your payment.",
      };
    case "EXPIRED":
      return {
        icon: Clock,
        tone: "bg-warn-soft text-warn-ink",
        title: "This link has expired",
        text: "Contact the store if you still want this order.",
      };
    default:
      return {
        icon: BadgeCheck,
        tone: good,
        title: "Thanks, order confirmed",
        text: cod
          ? `It will ship soon. Keep ${rupees(view.amountPaise)} ready for the courier.`
          : "It will ship soon.",
      };
  }
}

function Done({ view }: { view: PublicVerificationView }) {
  const { icon: Icon, tone, title, text } = outcomeOf(view);
  return (
    <section role="status" className="rise-in flex flex-col items-start py-2">
      <span className={`mb-4 grid size-14 place-items-center rounded-2xl ${tone}`}>
        <Icon className="size-7" aria-hidden="true" />
      </span>
      <Heading title={title} text={text} />
    </section>
  );
}

function OrderSummary(props: {
  view: PublicVerificationView;
  hideAddress?: boolean;
  onEdit?: () => void;
}) {
  const { view } = props;
  const a = view.address;
  return (
    <section
      aria-label="Your order"
      className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card"
    >
      <div className="px-5 pt-4 text-[13px] text-ink-3">
        Order {view.orderNumber}, placed {dateTime(view.placedAt)}
      </div>
      <ul className="px-5 py-2">
        {view.items.map((item, i) => (
          <li key={i} className="flex justify-between gap-4 py-2">
            <span>
              {item.name}
              {item.quantity > 1 && (
                <span className="whitespace-nowrap text-ink-3">{` × ${item.quantity}`}</span>
              )}
            </span>
            <span className="tabular-nums">{rupees(item.unitPricePaise * item.quantity)}</span>
          </li>
        ))}
      </ul>
      {view.paidPaise !== null && view.paidPaise < view.amountPaise && (
        <div className="flex justify-between gap-4 border-t border-line px-5 py-3 text-good-ink">
          <span>Discount for paying online</span>
          <span className="tabular-nums">−{rupees(view.amountPaise - view.paidPaise)}</span>
        </div>
      )}
      <div className="flex items-baseline justify-between gap-4 border-t border-line px-5 py-3.5">
        <span className="text-sm text-ink-2">
          {view.paymentMethod === "COD" ? "Pay on delivery" : "Paid online"}
        </span>
        <span className="display text-2xl leading-none tabular-nums">
          {rupees(view.paidPaise ?? view.amountPaise)}
        </span>
      </div>
      {!props.hideAddress && (
        <div className="border-t border-line bg-inset px-5 py-4">
          <div className="flex items-start justify-between gap-3">
            <address className="label-type min-w-0 text-[1.1rem] not-italic leading-snug">
              {a.name && <span className="block text-xl font-semibold">{a.name}</span>}
              {a.line1}
              {a.line2 && `, ${a.line2}`}
              {a.landmark && <span className="block">{a.landmark}</span>}
              <span className="block">
                {a.city}, {a.state}
              </span>
            </address>
            {props.onEdit && (
              <Button variant="secondary" size="sm" className="h-10" onClick={props.onEdit}>
                <Pencil className="size-3.5" aria-hidden="true" />
                Change
              </Button>
            )}
          </div>
          <div className="mt-3">
            <PinCode pin={a.pincode} size="lg" />
          </div>
        </div>
      )}
    </section>
  );
}

const FIELDS: {
  name: keyof AddressInput;
  label: string;
  hint?: string;
  required?: boolean;
  autoComplete?: string;
}[] = [
  { name: "name", label: "Full name", autoComplete: "name" },
  {
    name: "line1",
    label: "House or flat number, building",
    hint: "Flat 302, Shanti Residency",
    required: true,
    autoComplete: "address-line1",
  },
  {
    name: "line2",
    label: "Street, area or locality",
    hint: "Lane 4, Koregaon Park",
    autoComplete: "address-line2",
  },
  { name: "landmark", label: "Landmark", hint: "Opposite HDFC Bank" },
  { name: "pincode", label: "PIN code", required: true, autoComplete: "postal-code" },
  { name: "city", label: "City", required: true, autoComplete: "address-level2" },
  { name: "state", label: "State", required: true, autoComplete: "address-level1" },
];

function AddressForm(props: {
  base: string;
  initial: AddressInput;
  issues: Issue[];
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
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div aria-live="polite">
        {issues.length > 0 ? (
          <div className="flex gap-3 rounded-2xl bg-warn-soft p-4 text-warn-ink">
            <Lightbulb className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
            <ul className="flex flex-col gap-1 text-[15px] leading-snug">
              {issues.map((i) => (
                <li key={i.code}>{i.suggestion}</li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="flex items-center gap-3 rounded-2xl bg-good-soft p-4 text-[15px] text-good-ink">
            <BadgeCheck className="size-5 shrink-0" aria-hidden="true" />
            This address looks complete.
          </p>
        )}
      </div>
      <div className="grid grid-cols-2 gap-4">
        {FIELDS.map((f) => (
          <div key={f.name} className={f.name === "city" || f.name === "state" ? "" : "col-span-2"}>
            <Field label={f.label}>
              <input
                name={f.name}
                value={address[f.name] ?? ""}
                required={f.required}
                placeholder={f.hint && `e.g. ${f.hint}`}
                autoComplete={f.autoComplete}
                inputMode={f.name === "pincode" ? "numeric" : undefined}
                maxLength={f.name === "pincode" ? 6 : 200}
                onChange={(e) => setAddress((a) => ({ ...a, [f.name]: e.target.value }))}
                className={touchInput}
              />
            </Field>
          </div>
        ))}
      </div>
      <Button type="submit" size="lg" disabled={props.busy} className="mt-1 h-14">
        {props.paymentChoiceNext ? "Save address" : "Save and confirm my order"}
      </Button>
      {props.onCancel && (
        <Button variant="ghost" size="lg" onClick={props.onCancel}>
          Go back
        </Button>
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
      className="flex flex-col gap-4"
    >
      <Field label="Tell the store why (optional)">
        <input
          value={reason}
          maxLength={300}
          onChange={(e) => setReason(e.target.value)}
          className={touchInput}
        />
      </Field>
      <button
        type="submit"
        disabled={props.busy}
        className="h-14 rounded-xl bg-bad font-medium text-white hover:opacity-90 disabled:opacity-50"
      >
        Yes, cancel my order
      </button>
      <Button variant="secondary" size="lg" className="h-14" onClick={props.onBack}>
        No, keep it
      </Button>
    </form>
  );
}
