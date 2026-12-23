import {
  type Comparison,
  PAYMENT_METHODS,
  RISK_BANDS,
  RULE_FIELDS,
  type RuleCondition,
  type RuleField,
  type RuleOperator,
} from "@ordershield/shared";

/**
 * The part of the rule language the form can edit: one flat list of comparisons joined by "all" or
 * "any". Deeper trees stay editable as JSON.
 */
export interface ConditionForm {
  join: "all" | "any";
  rows: ConditionRow[];
}

/** Values are kept as typed text; `toCondition` turns them into numbers and lists. */
export interface ConditionRow {
  field: RuleField;
  op: RuleOperator;
  value: string;
}

const NUMBER_OPS: RuleOperator[] = ["gte", "gt", "lte", "lt", "eq", "neq"];
const TEXT_OPS: RuleOperator[] = ["eq", "neq", "in", "notIn", "startsWith"];

/** Reason codes the risk service gives (services/risk scoring.py). */
export const REASON_CODES = [
  "PHONE_SUSPICIOUS",
  "NAME_SUSPICIOUS",
  "ADDRESS_POOR",
  "ADDRESS_WEAK",
  "PINCODE_STATE_MISMATCH",
  "PINCODE_HIGH_RTO",
  "PINCODE_ELEVATED_RTO",
  "CUSTOMER_PRIOR_RTO",
  "CUSTOMER_CANCELS",
  "NEW_CUSTOMER",
  "HIGH_VALUE",
  "ELEVATED_VALUE",
  "ODD_HOUR",
] as const;

/** Fixed choices for a field, or null when any value can be typed. */
export function choices(field: RuleField): readonly string[] | null {
  if (field === "risk.band") return RISK_BANDS;
  if (field === "order.paymentMethod") return PAYMENT_METHODS;
  if (field === "risk.reasons") return REASON_CODES;
  return null;
}

export function operatorsFor(field: RuleField): RuleOperator[] {
  if (RULE_FIELDS[field] === "list") return ["contains"];
  if (RULE_FIELDS[field] === "number") return NUMBER_OPS;
  return choices(field) ? ["eq", "neq"] : TEXT_OPS;
}

/** Changing the field keeps the operator and value only while they still make sense. */
export function changeField(row: ConditionRow, field: RuleField): ConditionRow {
  const ops = operatorsFor(field);
  const sameKind =
    RULE_FIELDS[field] === RULE_FIELDS[row.field] && !choices(field) && !choices(row.field);
  return {
    field,
    op: ops.includes(row.op) ? row.op : ops[0]!,
    value: sameKind ? row.value : (choices(field)?.[0] ?? ""),
  };
}

function toRow(c: RuleCondition): ConditionRow | null {
  if (!("field" in c)) return null;
  // Operators the form does not offer for this field (e.g. a list of risk bands) stay as JSON.
  if (!operatorsFor(c.field).includes(c.op)) return null;
  return {
    field: c.field,
    op: c.op,
    value: Array.isArray(c.value) ? c.value.join(", ") : String(c.value),
  };
}

/** The condition as form rows, or null when it is nested too deeply for the form. */
export function toForm(condition: RuleCondition): ConditionForm | null {
  const join = "any" in condition ? "any" : "all";
  const list =
    "all" in condition ? condition.all : "any" in condition ? condition.any : [condition];
  const rows = list.map(toRow);
  return rows.every((r) => r !== null) ? { join, rows } : null;
}

export function toCondition({ join, rows }: ConditionForm): RuleCondition {
  const list = rows.map((row): Comparison => {
    const number = RULE_FIELDS[row.field] === "number";
    const text = row.value.trim();
    const value =
      row.op === "in" || row.op === "notIn"
        ? text
            .split(",")
            .map((v) => v.trim())
            .filter(Boolean)
        : // An empty or non-numeric entry stays text, so validation reports it instead of saving 0.
          number && text !== "" && Number.isFinite(Number(text))
          ? Number(text)
          : text;
    return { field: row.field, op: row.op, value };
  });
  return join === "all" ? { all: list } : { any: list };
}

/** Rows with nothing typed in the value box. */
export const incomplete = (form: ConditionForm): boolean => form.rows.some((r) => !r.value.trim());
