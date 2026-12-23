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
import { FrontDoor } from "../../../components/front-door";
import { Scene } from "../../../components/street";
import { Button, ErrorNote, Field, inputClass, PinCode, Skeleton } from "../../../components/ui";
import { apiFetch } from "../../../lib/api";
import type { CustomerText } from "../../../lib/customer-text";
import { rupees } from "../../../lib/format";
import { houseNumber } from "../../../lib/house-number";
import { LanguageProvider, LanguageSwitch, useText } from "../../../lib/language";
import { PayOnline } from "./pay-online";

type Issue = PublicVerificationView["addressIssues"][number];
type Mode = "view" | "edit" | "cancel";

/** Big enough for a thumb, and 16px text so phones do not zoom into the field. */
const touchInput = `${inputClass} h-12 w-full text-base`;

/** What went wrong, kept without its wording so it follows a change of language. */
type Problem =
  | { kind: "unknown" | "offline" | "payment" }
  | { kind: "failed"; status: number }
  | { kind: "message"; message: string };

function problemText(problem: Problem | null, t: CustomerText): string | null {
  if (!problem) return null;
  switch (problem.kind) {
    case "unknown":
      return t.unknownLink;
    case "offline":
      return t.offline;
    case "payment":
      return t.payFailed;
    case "failed":
      return t.failed(problem.status);
    case "message":
      return problem.message;
  }
}

export function VerifyOrder({ token }: { token: string }) {
  return (
    <LanguageProvider>
      <Verify token={token} />
    </LanguageProvider>
  );
}

function Verify({ token }: { token: string }) {
  const t = useText();
  const base = `/public/verifications/${encodeURIComponent(token)}`;
  const [view, setView] = useState<PublicVerificationView | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const error = problemText(problem, t);
  const [mode, setMode] = useState<Mode>("view");
  const [busy, setBusy] = useState(false);
  const [addressSaved, setAddressSaved] = useState(false);

  const handle = useCallback(async (res: Response) => {
    if (res.ok) {
      const next = (await res.json()) as PublicVerificationView;
      setView(next);
      setMode(next.status === "OPEN" && next.requiresAddressFix ? "edit" : "view");
      setProblem(null);
      return;
    }
    const body = (await res.json().catch(() => ({}))) as { message?: string };
    setProblem(
      res.status === 404
        ? { kind: "unknown" }
        : body.message
          ? { kind: "message", message: body.message }
          : { kind: "failed", status: res.status },
    );
  }, []);

  const load = useCallback(
    () =>
      apiFetch(base)
        .then(handle)
        .catch(() => setProblem({ kind: "offline" })),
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
      setProblem({ kind: "offline" });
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
            <Heading title={t.cannotOpen} text={error} />
            {problem?.kind !== "unknown" && (
              <Button size="lg" className="mt-6" onClick={() => void load()}>
                {t.tryAgain}
              </Button>
            )}
          </div>
        ) : (
          <div role="status" aria-label={t.loading} className="flex flex-col gap-4">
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
      <Shell view={view}>
        <Done view={view} />
        <OrderSummary view={view} />
      </Shell>
    );
  }

  if (mode === "edit") {
    return (
      <Shell view={view}>
        <Heading
          title={view.requiresAddressFix ? t.fixTitle : t.editTitle}
          text={
            view.requiresAddressFix
              ? t.fixText(view.orderNumber)
              : t.orderLine(view.orderNumber, view.amountPaise)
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
      <Shell view={view}>
        <Heading title={t.cancelTitle} text={t.cancelText(view.orderNumber, view.amountPaise)} />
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
    <Shell view={view}>
      <Heading
        title={addressSaved ? t.savedTitle : t.checkTitle}
        text={addressSaved ? t.savedText : t.checkText}
      />
      <OrderSummary view={view} onEdit={() => setMode("edit")} />
      <ErrorNote>{error}</ErrorNote>
      <section aria-label={t.confirm} className="flex flex-col gap-3">
        {offer ? (
          <PayOnline
            base={base}
            orderAmountPaise={view.amountPaise}
            discountPaise={offer}
            onDone={handle}
            onError={(message) =>
              setProblem(message === null ? { kind: "payment" } : { kind: "message", message })
            }
          />
        ) : null}
        <Button
          size="lg"
          variant={offer ? "secondary" : "primary"}
          disabled={busy}
          onClick={() => void post("confirm")}
          className="h-14"
        >
          {!cod ? t.confirm : offer ? t.confirmCodInstead(view.amountPaise) : t.confirmCod}
        </Button>
        <Button variant="ghost" size="lg" disabled={busy} onClick={() => setMode("cancel")}>
          {t.notWanted}
        </Button>
        <p className="text-center text-[13px] text-ink-3">{t.worksUntil(t.when(view.expiresAt))}</p>
      </section>
    </Shell>
  );
}

/** The customer's front door, with everything they need to read or answer below it. */
function Shell({ view, children }: { view?: PublicVerificationView; children: ReactNode }) {
  const t = useText();
  const brand = view?.brandName;
  const answered = view !== undefined && view.status !== "OPEN";
  // The answer is given at the bottom of the page, and the door opens at the top.
  useEffect(() => {
    if (!answered) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" });
  }, [answered]);
  return (
    <div className="flex min-h-dvh flex-col">
      <Scene
        className="[--ground:2.25rem] [--skyline:9rem] [--sun-x:82%]"
        scene={<FrontDoor {...doorstep(view, t)} />}
      >
        <div className="mx-auto flex h-[20.5rem] max-w-md items-start justify-between gap-4 px-5 pt-4 sm:h-[23.5rem]">
          <p className="display min-w-0 text-xl leading-tight">{brand}</p>
          <LanguageSwitch />
        </div>
      </Scene>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-5 pb-6 pt-7">
        {children}
        <p className="mt-auto flex items-center justify-center gap-1.5 pt-6 text-[13px] text-ink-3">
          <LogoMark className="size-4" />
          {t.checkedBy(brand)}
        </p>
      </main>
    </div>
  );
}

/** What the scene shows for an order: a parcel while one is coming, an open door once confirmed. */
function doorstep(view: PublicVerificationView | undefined, t: CustomerText) {
  if (!view) return { open: false, number: null, parcel: null };
  const a = view.address;
  const stamp = t.stamp[view.status];
  const coming = view.status !== "CANCELLED" && view.status !== "EXPIRED";
  return {
    open: stamp !== undefined,
    number: view.status === "OPEN" && view.requiresAddressFix ? "?" : houseNumber(a.line1),
    parcel: coming
      ? {
          name: a.name ?? "",
          lines: [a.line1, [a.line2, a.city].filter(Boolean).join(", ")],
          pin: a.pincode,
          payment: view.paymentMethod,
          amount: rupees(view.paidPaise ?? view.amountPaise),
        }
      : null,
    stamp: stamp
      ? { text: stamp, tone: view.status === "PAID" ? ("blue" as const) : ("green" as const) }
      : undefined,
  };
}

function Heading({ title, text }: { title: string; text: string }) {
  return (
    <div>
      <h1 className="display text-[2rem] leading-[1.05]">{title}</h1>
      <p className="mt-2 leading-snug text-ink-2">{text}</p>
    </div>
  );
}

function outcomeOf(
  view: PublicVerificationView,
  t: CustomerText,
): {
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
        title: t.paidTitle,
        text: t.paidText,
      };
    case "ADDRESS_UPDATED":
      return {
        icon: MapPin,
        tone: good,
        title: t.addressTitle,
        text: t.addressText,
      };
    case "CANCELLED":
      return {
        icon: Ban,
        tone: "bg-track text-ink-2",
        title: t.cancelledTitle,
        text: cod ? t.cancelledCod : t.cancelledPrepaid,
      };
    case "EXPIRED":
      return {
        icon: Clock,
        tone: "bg-warn-soft text-warn-ink",
        title: t.expiredTitle,
        text: t.expiredText,
      };
    default:
      return {
        icon: BadgeCheck,
        tone: good,
        title: t.confirmedTitle,
        text: cod ? t.confirmedCod(view.amountPaise) : t.confirmedPrepaid,
      };
  }
}

function Done({ view }: { view: PublicVerificationView }) {
  const t = useText();
  const { icon: Icon, tone, title, text } = outcomeOf(view, t);
  return (
    <section role="status" className="rise-in flex items-start gap-4">
      <span className={`grid size-12 shrink-0 place-items-center rounded-full ${tone}`}>
        <Icon className="size-6" aria-hidden="true" />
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
  const t = useText();
  const { view } = props;
  const a = view.address;
  return (
    <section
      aria-label={t.yourOrder}
      className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card"
    >
      <div className="px-5 pt-4 text-[13px] text-ink-3">
        {t.placed(view.orderNumber, t.when(view.placedAt))}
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
          <span>{t.discount}</span>
          <span className="tabular-nums">−{rupees(view.amountPaise - view.paidPaise)}</span>
        </div>
      )}
      <div className="flex items-baseline justify-between gap-4 border-t border-line px-5 py-3.5">
        <span className="text-sm text-ink-2">
          {view.paymentMethod === "COD" ? t.payOnDelivery : t.paidOnline}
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
                {t.change}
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

const FIELDS: { name: keyof AddressInput; required?: boolean; autoComplete?: string }[] = [
  { name: "name", autoComplete: "name" },
  { name: "line1", required: true, autoComplete: "address-line1" },
  { name: "line2", autoComplete: "address-line2" },
  { name: "landmark" },
  { name: "pincode", required: true, autoComplete: "postal-code" },
  { name: "city", required: true, autoComplete: "address-level2" },
  { name: "state", required: true, autoComplete: "address-level1" },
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
  const t = useText();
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
                <li key={i.code}>{t.issue(i.code, i.suggestion)}</li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="flex items-center gap-3 rounded-2xl bg-good-soft p-4 text-[15px] text-good-ink">
            <BadgeCheck className="size-5 shrink-0" aria-hidden="true" />
            {t.addressComplete}
          </p>
        )}
      </div>
      <div className="grid grid-cols-2 gap-4">
        {FIELDS.map((f) => (
          <div key={f.name} className={f.name === "city" || f.name === "state" ? "" : "col-span-2"}>
            <Field label={t.fields[f.name].label}>
              <input
                name={f.name}
                value={address[f.name] ?? ""}
                required={f.required}
                placeholder={t.fields[f.name].example && t.example(t.fields[f.name].example!)}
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
        {props.paymentChoiceNext ? t.saveAddress : t.saveAndConfirm}
      </Button>
      {props.onCancel && (
        <Button variant="ghost" size="lg" onClick={props.onCancel}>
          {t.goBack}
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
  const t = useText();
  const [reason, setReason] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        props.onSubmit(reason.trim());
      }}
      className="flex flex-col gap-4"
    >
      <Field label={t.cancelReason}>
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
        {t.cancelYes}
      </button>
      <Button variant="secondary" size="lg" className="h-14" onClick={props.onBack}>
        {t.cancelNo}
      </Button>
    </form>
  );
}
