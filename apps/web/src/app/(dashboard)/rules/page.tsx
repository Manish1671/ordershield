"use client";

import {
  type RuleDto,
  RuleInputSchema,
  type RulesEvaluation,
  type RuleFacts,
} from "@ordershield/shared";
import { useState } from "react";
import {
  Badge,
  Button,
  Card,
  Empty,
  ErrorNote,
  inputClass,
  PageHeader,
} from "../../../components/ui";
import { humanize } from "../../../lib/format";
import { describeAction, describeCondition } from "../../../lib/rule-text";
import { useCanEdit } from "../../../lib/session";
import { send, useApi } from "../../../lib/use-api";

const TEMPLATE = {
  name: "High value COD in my risky states",
  description: "",
  priority: 50,
  enabled: true,
  stopOnMatch: false,
  conditions: {
    all: [
      { field: "order.paymentMethod", op: "eq", value: "COD" },
      { field: "order.amountRupees", op: "gt", value: 2000 },
      { field: "risk.score", op: "gte", value: 50 },
    ],
  },
  actions: [
    { type: "REQUIRE_VERIFICATION" },
    { type: "OFFER_PREPAID", discountType: "PERCENT", value: 5, maxDiscountRupees: 100 },
  ],
};

type Editing = { id: string | null; text: string };

export default function RulesPage() {
  const { data: rules, error, reload } = useApi<RuleDto[]>("/rules");
  const canEdit = useCanEdit();
  const [editing, setEditing] = useState<Editing | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function edit(rule: RuleDto | null) {
    setFormError(null);
    if (!rule) return setEditing({ id: null, text: JSON.stringify(TEMPLATE, null, 2) });
    const input = {
      name: rule.name,
      description: rule.description ?? "",
      priority: rule.priority,
      enabled: rule.enabled,
      stopOnMatch: rule.stopOnMatch,
      conditions: rule.conditions,
      actions: rule.actions,
    };
    setEditing({ id: rule.id, text: JSON.stringify(input, null, 2) });
  }

  async function save() {
    if (!editing) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(editing.text);
    } catch {
      return setFormError("That is not valid JSON.");
    }
    const check = RuleInputSchema.safeParse(parsed);
    if (!check.success) {
      return setFormError(
        check.error.issues.map((i) => `${i.path.join(".") || "rule"}: ${i.message}`).join("; "),
      );
    }
    setBusy(true);
    try {
      await send(
        editing.id ? `/rules/${editing.id}` : "/rules",
        editing.id ? "PATCH" : "POST",
        parsed,
      );
      setEditing(null);
      reload();
    } catch (e) {
      setFormError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function toggle(rule: RuleDto) {
    await send(`/rules/${rule.id}`, "PATCH", { enabled: !rule.enabled }).catch(() => null);
    reload();
  }

  async function remove(rule: RuleDto) {
    if (!window.confirm(`Delete the rule "${rule.name}"?`)) return;
    await send(`/rules/${rule.id}`, "DELETE").catch(() => null);
    reload();
  }

  return (
    <>
      <PageHeader
        title="Rules"
        subtitle="Run in priority order (lowest first) when an order is first scored. A hold or cancel overrides messages to the customer."
        actions={canEdit && <Button onClick={() => edit(null)}>New rule</Button>}
      />
      <ErrorNote>{error}</ErrorNote>

      {editing && (
        <Card title={editing.id ? "Edit rule" : "New rule"} className="mb-6">
          <p className="mb-2 text-xs text-slate-500">
            Fields: risk.score, risk.band, risk.reasons, order.amountRupees, order.paymentMethod,
            order.itemCount, address.qualityScore, address.pincode, address.state, address.city,
            customer.priorOrders, customer.priorDelivered, customer.priorRto. Operators: eq, neq,
            gt, gte, lt, lte, in, notIn, contains, startsWith. Combine with all / any / not.
          </p>
          <textarea
            value={editing.text}
            onChange={(e) => setEditing({ ...editing, text: e.target.value })}
            spellCheck={false}
            rows={22}
            className={`${inputClass} w-full font-mono text-xs`}
          />
          <div className="mt-3 flex gap-2">
            <Button disabled={busy} onClick={() => void save()}>
              Save rule
            </Button>
            <Button variant="secondary" onClick={() => setEditing(null)}>
              Cancel
            </Button>
          </div>
          <div className="mt-3">
            <ErrorNote>{formError}</ErrorNote>
          </div>
        </Card>
      )}

      <div className="flex flex-col gap-3">
        {rules?.length === 0 && (
          <Card>
            <Empty>No rules: every order is approved after scoring.</Empty>
          </Card>
        )}
        {rules?.map((rule) => (
          <Card key={rule.id} className={rule.enabled ? "" : "opacity-60"}>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs tabular-nums text-slate-400">#{rule.priority}</span>
                  <h2 className="font-semibold">{rule.name}</h2>
                  {!rule.enabled && <Badge>Disabled</Badge>}
                  {rule.stopOnMatch && <Badge tone="blue">Stops later rules</Badge>}
                </div>
                {rule.description && (
                  <p className="mt-1 text-sm text-slate-500">{rule.description}</p>
                )}
                <p className="mt-2 text-sm">
                  <span className="font-medium text-slate-500">If </span>
                  {describeCondition(rule.conditions)}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {rule.actions.map((a, i) => (
                    <Badge
                      key={i}
                      tone={
                        a.type === "HOLD" || a.type === "AUTO_CANCEL"
                          ? "red"
                          : a.type === "FLAG"
                            ? "amber"
                            : "green"
                      }
                    >
                      {describeAction(a)}
                    </Badge>
                  ))}
                </div>
              </div>
              {canEdit && (
                <div className="flex gap-2">
                  <Button variant="secondary" onClick={() => void toggle(rule)}>
                    {rule.enabled ? "Disable" : "Enable"}
                  </Button>
                  <Button variant="secondary" onClick={() => edit(rule)}>
                    Edit
                  </Button>
                  <Button variant="danger" onClick={() => void remove(rule)}>
                    Delete
                  </Button>
                </div>
              )}
            </div>
          </Card>
        ))}
      </div>

      <DryRun />
    </>
  );
}

/** Runs the saved rule set against an existing order without changing anything. */
function DryRun() {
  const [orderId, setOrderId] = useState("");
  const [result, setResult] = useState<{ facts: RuleFacts; evaluation: RulesEvaluation } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setError(null);
    setResult(null);
    try {
      setResult(await send("/rules/test", "POST", { orderId: orderId.trim() }));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Card title="Test the rules on an order" className="mt-6">
      <p className="mb-3 text-sm text-slate-500">
        A dry run: shows what the current rules would do for an order (paste its id from the order
        page URL). Nothing is sent or changed.
      </p>
      <div className="flex gap-2">
        <input
          value={orderId}
          onChange={(e) => setOrderId(e.target.value)}
          placeholder="Order id (UUID)"
          className={`${inputClass} flex-1 font-mono`}
        />
        <Button variant="secondary" disabled={!orderId.trim()} onClick={() => void run()}>
          Run
        </Button>
      </div>
      <div className="mt-3">
        <ErrorNote>{error}</ErrorNote>
      </div>
      {result && (
        <div className="mt-3 grid gap-4 text-sm md:grid-cols-2">
          <div>
            <p className="font-medium">
              Decision: <Badge tone="blue">{humanize(result.evaluation.decision)}</Badge>
            </p>
            <ul className="mt-2 flex flex-col gap-1">
              {result.evaluation.actions.map((p, i) => (
                <li key={i} className={p.execute ? "" : "text-slate-400 line-through"}>
                  {describeAction(p.action)}
                  {p.skipReason && (
                    <span className="ml-1 text-xs no-underline">({p.skipReason})</span>
                  )}
                </li>
              ))}
              {result.evaluation.actions.length === 0 && (
                <li className="text-slate-500">No rule matched.</li>
              )}
            </ul>
          </div>
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
            {Object.entries(result.facts).map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-slate-500">{k}</dt>
                <dd className="font-mono">{Array.isArray(v) ? v.join(", ") || "–" : String(v)}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </Card>
  );
}
