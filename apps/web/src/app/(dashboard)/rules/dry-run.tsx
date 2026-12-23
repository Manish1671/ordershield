"use client";

import type { OrderListResponse, RuleFacts, RulesEvaluation } from "@ordershield/shared";
import { Ban, Check } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Button, Card, ErrorNote, inputClass, StatusBadge } from "../../../components/ui";
import { authedFetch } from "../../../lib/api";
import { describeAction, describeValue, FIELDS } from "../../../lib/rule-text";
import { send, useApi } from "../../../lib/use-api";

interface Result {
  order: string;
  facts: RuleFacts;
  evaluation: RulesEvaluation;
}

const DECISION_STATUS = {
  APPROVE: "APPROVED",
  AWAIT_CUSTOMER: "AWAITING_CUSTOMER",
  HOLD: "ON_HOLD",
  CANCEL: "CANCELLED",
} as const;

const upperFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function factText(field: string, value: RuleFacts[keyof RuleFacts]): string {
  const values = Array.isArray(value) ? value : value === null ? [] : [value];
  return values.map((v) => describeValue(field, v)).join(", ") || "none";
}

/** Runs the saved rules against an existing order without changing anything. */
export function DryRun() {
  const recent = useApi<OrderListResponse>("/orders?limit=6");
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(id: string, order: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await send<Omit<Result, "order">>("/rules/test", "POST", { orderId: id });
      setResult({ ...res, order });
    } catch (e) {
      setResult(null);
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const q = String(new FormData(event.currentTarget).get("order") ?? "").trim();
    if (!q) return;
    const res = await authedFetch(`/orders?limit=1&q=${encodeURIComponent(q)}`).catch(() => null);
    const found = res?.ok ? ((await res.json()) as OrderListResponse).items[0] : undefined;
    if (found) return run(found.id, found.orderNumber ?? found.externalId);
    setResult(null);
    setError(`No order matches “${q}”.`);
  }

  return (
    <Card
      title="Try the rules on an order"
      description="Shows what your saved rules would do. Nothing is sent or changed."
      className="mt-5"
    >
      <form onSubmit={(e) => void onSubmit(e)} className="flex max-w-lg gap-2">
        <input
          name="order"
          aria-label="Order number, external id or phone"
          placeholder="Order number, external id or phone"
          className={`${inputClass} flex-1`}
        />
        <Button type="submit" variant="secondary" disabled={busy}>
          Try it
        </Button>
      </form>
      {recent.data && recent.data.items.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[13px] text-ink-3">
          Recent:
          {recent.data.items.map((o) => {
            const name = o.orderNumber ?? o.externalId;
            return (
              <button
                key={o.id}
                type="button"
                disabled={busy}
                onClick={() => void run(o.id, name)}
                className={`rounded-md px-2 py-1 font-medium ${result?.order === name ? "bg-brand text-white" : "bg-track text-ink-2 hover:text-ink"}`}
              >
                {name}
              </button>
            );
          })}
        </div>
      )}
      <div className="mt-4 empty:hidden">
        <ErrorNote>{error}</ErrorNote>
      </div>
      {result && (
        <div
          className="mt-4 grid gap-6 rounded-xl bg-inset p-5 text-sm md:grid-cols-2"
          aria-live="polite"
        >
          <div>
            <p className="flex flex-wrap items-center gap-2 font-medium">
              {result.order} would be
              <StatusBadge status={DECISION_STATUS[result.evaluation.decision]} />
            </p>
            <ul className="mt-3 flex flex-col gap-2">
              {result.evaluation.actions.map((p, i) => {
                const Icon = p.execute ? Check : Ban;
                return (
                  <li key={i} className={`flex gap-2 ${p.execute ? "" : "text-ink-3"}`}>
                    <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    <span>
                      {describeAction(p.action)}
                      {p.skipReason && (
                        <span className="block text-[13px]">
                          Skipped: {p.skipReason.toLowerCase()}
                        </span>
                      )}
                    </span>
                  </li>
                );
              })}
              {result.evaluation.actions.length === 0 && (
                <li className="text-ink-3">No rule matched.</li>
              )}
            </ul>
          </div>
          <dl className="flex flex-col gap-1.5 text-[13px]">
            {Object.entries(result.facts).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4">
                <dt className="text-ink-3">{upperFirst(FIELDS[k] ?? k)}</dt>
                <dd className="min-w-0 break-words text-right tabular-nums">{factText(k, v)}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </Card>
  );
}
