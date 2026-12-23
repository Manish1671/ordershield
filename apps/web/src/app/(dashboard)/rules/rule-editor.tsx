"use client";

import {
  RULE_FIELDS,
  type RuleAction,
  type RuleActionType,
  type RuleCondition,
  type RuleDto,
  type RuleField,
  type RuleInput,
  RuleInputSchema,
  type RuleOperator,
  VERIFICATION_CHANNELS,
} from "@ordershield/shared";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import {
  Button,
  Card,
  ErrorNote,
  Field,
  inputClass,
  Segmented,
  Select,
  Switch,
} from "../../../components/ui";
import {
  changeField,
  choices,
  type ConditionForm,
  type ConditionRow,
  incomplete,
  operatorsFor,
  toCondition,
  toForm,
} from "../../../lib/rule-form";
import {
  describeAction,
  describeCondition,
  describeValue,
  FIELDS,
  OPS,
} from "../../../lib/rule-text";
import { send } from "../../../lib/use-api";

const NEW_RULE: RuleInput = {
  name: "",
  description: "",
  priority: 50,
  enabled: true,
  stopOnMatch: false,
  conditions: {
    all: [
      { field: "order.paymentMethod", op: "eq", value: "COD" },
      { field: "risk.score", op: "gte", value: 50 },
    ],
  },
  actions: [{ type: "REQUIRE_VERIFICATION" }],
};

const ACTIONS: { type: RuleActionType; label: string; hint: string; make: () => RuleAction }[] = [
  {
    type: "REQUIRE_VERIFICATION",
    label: "Ask the customer to confirm",
    hint: "Sends a link to confirm, edit or cancel.",
    make: () => ({ type: "REQUIRE_VERIFICATION" }),
  },
  {
    type: "OFFER_PREPAID",
    label: "Offer a discount to pay online",
    hint: "COD orders only.",
    make: () => ({
      type: "OFFER_PREPAID",
      discountType: "PERCENT",
      value: 5,
      maxDiscountRupees: 100,
    }),
  },
  {
    type: "REQUEST_ADDRESS_FIX",
    label: "Ask the customer to complete the address",
    hint: "The link opens on the address form.",
    make: () => ({ type: "REQUEST_ADDRESS_FIX" }),
  },
  {
    type: "HOLD",
    label: "Hold it for my review",
    hint: "Overrides messages to the customer.",
    make: () => ({ type: "HOLD" }),
  },
  {
    type: "AUTO_CANCEL",
    label: "Cancel it",
    hint: "Overrides everything else.",
    make: () => ({ type: "AUTO_CANCEL" }),
  },
  {
    type: "FLAG",
    label: "Add a flag",
    hint: "A note on the order. Nothing else changes.",
    make: () => ({ type: "FLAG" }),
  },
];

interface Draft {
  name: string;
  description: string;
  priority: string;
  enabled: boolean;
  stopOnMatch: boolean;
  /** Form rows, or null when the condition is too nested for the form. */
  form: ConditionForm | null;
  conditions: RuleCondition;
  actions: RuleAction[];
}

function toDraft(rule: RuleInput): Draft {
  return {
    name: rule.name,
    description: rule.description ?? "",
    priority: String(rule.priority ?? 100),
    enabled: rule.enabled ?? true,
    stopOnMatch: rule.stopOnMatch ?? false,
    form: toForm(rule.conditions),
    conditions: rule.conditions,
    actions: rule.actions,
  };
}

const toInput = (d: Draft): RuleInput => ({
  name: d.name,
  description: d.description,
  priority: Number(d.priority),
  enabled: d.enabled,
  stopOnMatch: d.stopOnMatch,
  conditions: d.form ? toCondition(d.form) : d.conditions,
  actions: d.actions,
});

/** Builds a rule with a form. "JSON" edits the same rule as text, for nested conditions. */
export function RuleEditor(props: {
  rule: RuleDto | null;
  onSaved: () => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(() => toDraft(props.rule ?? NEW_RULE));
  const [json, setJson] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const patch = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }));

  /** The JSON text as a rule, or null after showing what is wrong with it. */
  function parseJson(text: string): RuleInput | null {
    let value: unknown;
    try {
      value = JSON.parse(text);
    } catch {
      setError("That is not valid JSON.");
      return null;
    }
    const check = RuleInputSchema.safeParse(value);
    if (check.success) return check.data;
    setError(
      check.error.issues.map((i) => `${i.path.join(".") || "rule"}: ${i.message}`).join("; "),
    );
    return null;
  }

  function switchMode(mode: "form" | "json") {
    setError(null);
    if (mode === "json") return setJson(JSON.stringify(toInput(draft), null, 2));
    const rule = json === null ? null : parseJson(json);
    if (!rule) return;
    setDraft(toDraft(rule));
    setJson(null);
  }

  async function save() {
    setError(null);
    if (json === null) {
      if (!draft.name.trim()) return setError("Give the rule a name.");
      if (draft.form && draft.form.rows.length === 0)
        return setError("Add at least one condition.");
      if (draft.form && incomplete(draft.form))
        return setError("Fill in a value for every condition.");
      if (draft.actions.length === 0) return setError("Choose at least one thing to do.");
    }
    const rule = parseJson(json ?? JSON.stringify(toInput(draft)));
    if (!rule) return;
    setBusy(true);
    try {
      await send(
        props.rule ? `/rules/${props.rule.id}` : "/rules",
        props.rule ? "PATCH" : "POST",
        rule,
      );
      props.onSaved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      title={props.rule ? "Edit rule" : "New rule"}
      className="mb-5"
      actions={
        <Segmented
          label="Edit as"
          value={json === null ? "form" : "json"}
          options={[
            { value: "form", label: "Form" },
            { value: "json", label: "JSON" },
          ]}
          onChange={switchMode}
        />
      }
    >
      {json !== null ? (
        <>
          <p className="mb-2 text-sm text-ink-3">
            Combine conditions with <code>all</code>, <code>any</code> and <code>not</code>, nested
            as deep as you need.
          </p>
          <textarea
            value={json}
            onChange={(e) => setJson(e.target.value)}
            aria-label="Rule as JSON"
            spellCheck={false}
            rows={20}
            className={`${inputClass} h-auto w-full py-3 font-mono text-[13px] leading-relaxed`}
          />
        </>
      ) : (
        <div className="flex flex-col gap-7">
          <div className="grid gap-4 md:grid-cols-[1fr_9rem]">
            <Field label="Name">
              <input
                value={draft.name}
                maxLength={100}
                autoFocus
                onChange={(e) => patch({ name: e.target.value })}
                placeholder="e.g. Big COD orders: check first"
                className={inputClass}
              />
            </Field>
            <Field label="Runs at" hint="Lowest first">
              <input
                type="number"
                min={0}
                max={10_000}
                value={draft.priority}
                onChange={(e) => patch({ priority: e.target.value })}
                className={inputClass}
              />
            </Field>
          </div>

          <Conditions draft={draft} onChange={(form) => patch({ form })} />
          <ActionPicker actions={draft.actions} onChange={(actions) => patch({ actions })} />

          <div className="flex flex-col gap-3 text-sm">
            <label className="flex items-center gap-3">
              <Switch
                label="Turned on"
                checked={draft.enabled}
                onChange={(enabled) => patch({ enabled })}
              />
              Turned on
            </label>
            <label className="flex items-center gap-3">
              <Switch
                label="Skip later rules when this one matches"
                checked={draft.stopOnMatch}
                onChange={(stopOnMatch) => patch({ stopOnMatch })}
              />
              Skip later rules when this one matches
            </label>
          </div>
          <Preview draft={draft} />
        </div>
      )}
      <div className="mt-5 flex flex-col gap-4">
        <ErrorNote>{error}</ErrorNote>
        <div className="flex gap-2">
          <Button disabled={busy} onClick={() => void save()}>
            {busy ? "Saving…" : "Save rule"}
          </Button>
          <Button variant="secondary" onClick={props.onClose}>
            Discard
          </Button>
        </div>
      </div>
    </Card>
  );
}

function Conditions({
  draft,
  onChange,
}: {
  draft: Draft;
  onChange: (form: ConditionForm) => void;
}) {
  const { form } = draft;
  if (!form) {
    return (
      <fieldset>
        <legend className="mb-2 font-semibold">When</legend>
        <p className="rounded-xl bg-inset p-4 text-sm text-ink-2">
          {describeCondition(draft.conditions)}. This condition is nested, so change it under JSON.
        </p>
      </fieldset>
    );
  }
  const setRow = (i: number, row: ConditionRow) =>
    onChange({ ...form, rows: form.rows.map((r, j) => (j === i ? row : r)) });
  return (
    <fieldset>
      <legend className="mb-3 flex flex-wrap items-center gap-2 font-semibold">
        When
        <Select
          aria-label="How conditions combine"
          value={form.join}
          onChange={(e) => onChange({ ...form, join: e.target.value as "all" | "any" })}
          className="h-9 font-normal"
        >
          <option value="all">all of these are true</option>
          <option value="any">any of these is true</option>
        </Select>
      </legend>
      <ul className="flex flex-col gap-2">
        {form.rows.map((row, i) => (
          <li
            key={i}
            className="grid grid-cols-[1fr_auto] gap-2 rounded-xl bg-inset p-2 sm:grid-cols-[minmax(0,1.2fr)_9rem_minmax(0,1fr)_auto]"
          >
            <Select
              aria-label="Field"
              value={row.field}
              onChange={(e) => setRow(i, changeField(row, e.target.value as RuleField))}
              className="col-span-2 sm:col-span-1"
            >
              {(Object.keys(RULE_FIELDS) as RuleField[]).map((f) => (
                <option key={f} value={f}>
                  {FIELDS[f]!.charAt(0).toUpperCase() + FIELDS[f]!.slice(1)}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Comparison"
              value={row.op}
              onChange={(e) => setRow(i, { ...row, op: e.target.value as RuleOperator })}
              className="col-span-2 sm:col-span-1"
            >
              {operatorsFor(row.field).map((op) => (
                <option key={op} value={op}>
                  {OPS[op]}
                </option>
              ))}
            </Select>
            <ValueInput row={row} onChange={(value) => setRow(i, { ...row, value })} />
            <button
              type="button"
              aria-label="Remove condition"
              onClick={() => onChange({ ...form, rows: form.rows.filter((_, j) => j !== i) })}
              className="grid size-10 place-items-center rounded-lg text-ink-3 hover:bg-track hover:text-bad-ink"
            >
              <Trash2 className="size-4" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <Button
        variant="ghost"
        size="sm"
        className="mt-2"
        onClick={() =>
          onChange({
            ...form,
            rows: [...form.rows, { field: "order.amountRupees", op: "gt", value: "" }],
          })
        }
      >
        <Plus className="size-4" aria-hidden="true" />
        Add condition
      </Button>
    </fieldset>
  );
}

function ValueInput({ row, onChange }: { row: ConditionRow; onChange: (value: string) => void }) {
  const options = choices(row.field);
  if (options) {
    return (
      <Select aria-label="Value" value={row.value} onChange={(e) => onChange(e.target.value)}>
        {/* A saved value the form does not know is still shown and kept. */}
        {[...new Set([...options, row.value])].map((o) => (
          <option key={o} value={o}>
            {describeValue(row.field, o)}
          </option>
        ))}
      </Select>
    );
  }
  const list = row.op === "in" || row.op === "notIn";
  return (
    <input
      aria-label="Value"
      inputMode={RULE_FIELDS[row.field] === "number" ? "decimal" : undefined}
      value={row.value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={list ? "Separate with commas" : "Value"}
      className={inputClass}
    />
  );
}

function ActionPicker(props: { actions: RuleAction[]; onChange: (actions: RuleAction[]) => void }) {
  const { actions, onChange } = props;
  const replace = (next: RuleAction) =>
    onChange(actions.map((a) => (a.type === next.type ? next : a)));
  return (
    <fieldset>
      <legend className="mb-3 font-semibold">Then</legend>
      <ul className="grid gap-2 lg:grid-cols-2">
        {ACTIONS.map(({ type, label, hint, make }) => {
          const action = actions.find((a) => a.type === type);
          return (
            <li
              key={type}
              className={`rounded-xl border p-3 text-sm transition-colors ${action ? "border-brand bg-brand-soft/50" : "border-line"}`}
            >
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={Boolean(action)}
                  onChange={(e) =>
                    onChange(
                      e.target.checked
                        ? [...actions, make()]
                        : actions.filter((a) => a.type !== type),
                    )
                  }
                  className="mt-0.5 size-4 shrink-0 accent-(--brand)"
                />
                <span>
                  <span className="block font-medium">{label}</span>
                  <span className="text-[13px] text-ink-3">{hint}</span>
                </span>
              </label>
              {action && <ActionOptions action={action} onChange={replace} />}
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}

function ActionOptions({
  action,
  onChange,
}: {
  action: RuleAction;
  onChange: (a: RuleAction) => void;
}) {
  const small = `${inputClass} h-9`;
  const row = "mt-3 flex flex-wrap items-center gap-2 pl-7";
  switch (action.type) {
    case "REQUIRE_VERIFICATION":
      return (
        <div className={row}>
          <Select
            aria-label="Channel"
            value={action.channel ?? ""}
            onChange={(e) =>
              onChange({
                type: action.type,
                channel: (e.target.value || undefined) as typeof action.channel,
              })
            }
            className="h-9"
          >
            <option value="">Your default channel</option>
            {VERIFICATION_CHANNELS.map((c) => (
              <option key={c} value={c}>
                {c === "WHATSAPP" ? "WhatsApp" : c === "SMS" ? "SMS" : "Email"}
              </option>
            ))}
          </Select>
        </div>
      );
    case "OFFER_PREPAID": {
      const percent = action.discountType === "PERCENT";
      return (
        <div className={row}>
          <input
            type="number"
            min={1}
            aria-label="Discount"
            value={action.value || ""}
            onChange={(e) => onChange({ ...action, value: Number(e.target.value) })}
            className={`${small} w-20`}
          />
          <Select
            aria-label="Discount type"
            value={action.discountType}
            onChange={(e) =>
              onChange({
                type: action.type,
                value: action.value,
                discountType: e.target.value as "PERCENT" | "FLAT",
              })
            }
            className="h-9"
          >
            <option value="PERCENT">% off</option>
            <option value="FLAT">₹ off</option>
          </Select>
          {percent && (
            <label className="flex items-center gap-2 text-ink-2">
              up to ₹
              <input
                type="number"
                min={1}
                placeholder="no limit"
                value={action.maxDiscountRupees ?? ""}
                onChange={(e) =>
                  onChange({ ...action, maxDiscountRupees: Number(e.target.value) || undefined })
                }
                className={`${small} w-24`}
              />
            </label>
          )}
        </div>
      );
    }
    case "HOLD":
    case "AUTO_CANCEL":
      return (
        <div className={row}>
          <input
            aria-label="Reason"
            maxLength={200}
            placeholder="Reason (optional)"
            value={action.reason ?? ""}
            onChange={(e) => onChange({ ...action, reason: e.target.value || undefined })}
            className={`${small} flex-1`}
          />
        </div>
      );
    case "FLAG":
      return (
        <div className={row}>
          <input
            aria-label="Flag note"
            maxLength={200}
            placeholder="Note (optional)"
            value={action.note ?? ""}
            onChange={(e) => onChange({ ...action, note: e.target.value || undefined })}
            className={`${small} flex-1`}
          />
        </div>
      );
    default:
      return null;
  }
}

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** The rule read back as a sentence, so mistakes show before saving. */
function Preview({ draft }: { draft: Draft }) {
  const ready =
    draft.actions.length > 0 &&
    !(draft.form && (draft.form.rows.length === 0 || incomplete(draft.form)));
  return (
    <p className="rounded-xl bg-inset p-4 text-sm leading-relaxed" aria-live="polite">
      {ready ? (
        <>
          <span className="text-ink-3">When</span>{" "}
          {describeCondition(draft.form ? toCondition(draft.form) : draft.conditions)}
          <span className="text-ink-3">, then</span>{" "}
          {draft.actions.map((a) => lowerFirst(describeAction(a))).join(", and ")}.
        </>
      ) : (
        <span className="text-ink-3">
          Your rule reads back here once it has a condition and something to do.
        </span>
      )}
    </p>
  );
}
