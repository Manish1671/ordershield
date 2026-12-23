"use client";

import type { RuleAction, RuleDto } from "@ordershield/shared";
import { Pencil, Plus, Trash2, Workflow } from "lucide-react";
import { useState } from "react";
import { ConfirmDialog } from "../../../components/confirm-dialog";
import { PageHeader } from "../../../components/page-header";
import {
  Badge,
  Button,
  Card,
  Empty,
  ErrorNote,
  Skeleton,
  Switch,
  type Tone,
} from "../../../components/ui";
import { describeAction, describeCondition } from "../../../lib/rule-text";
import { useCanEdit } from "../../../lib/session";
import { send, useApi } from "../../../lib/use-api";
import { DryRun } from "./dry-run";
import { RuleEditor } from "./rule-editor";

const actionTone = (a: RuleAction): Tone =>
  a.type === "HOLD" || a.type === "FLAG" ? "amber" : a.type === "AUTO_CANCEL" ? "red" : "blue";

export default function RulesPage() {
  const { data: rules, error, loading, reload } = useApi<RuleDto[]>("/rules");
  const canEdit = useCanEdit();
  /** The rule being edited; "new" for a fresh one. */
  const [editing, setEditing] = useState<RuleDto | "new" | null>(null);
  const [deleting, setDeleting] = useState<RuleDto | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  async function change(path: string, method: string, body?: unknown) {
    setActionError(null);
    await send(path, method, body).catch((e: Error) => setActionError(e.message));
    reload();
  }

  function open(rule: RuleDto | "new") {
    setEditing(rule);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <>
      <PageHeader
        title="Rules"
        block="office"
        subtitle="Decide what happens after an order is scored. Rules run from the lowest number up, and a hold or cancel overrides messages to the customer."
        actions={
          canEdit && (
            <Button onClick={() => open("new")}>
              <Plus className="size-4" aria-hidden="true" />
              New rule
            </Button>
          )
        }
      />
      <div className="mb-4 empty:hidden">
        <ErrorNote>{error ?? actionError}</ErrorNote>
      </div>

      {editing && (
        <RuleEditor
          key={editing === "new" ? "new" : editing.id}
          rule={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}

      <Card flush>
        {!rules ? (
          loading && (
            <div role="status" aria-label="Loading rules" className="flex flex-col gap-3 p-5">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-20" />
              ))}
            </div>
          )
        ) : rules.length === 0 ? (
          <Empty icon={Workflow} title="No rules yet">
            Every order is approved after scoring. Add a rule to check risky ones first.
          </Empty>
        ) : (
          <ol className="divide-y divide-line">
            {rules.map((rule) => (
              <li key={rule.id} className="flex gap-4 p-5">
                <span
                  title="Order it runs in"
                  className="display w-9 shrink-0 pt-px text-xl leading-6 tabular-nums text-ink-3"
                >
                  {rule.priority}
                </span>
                <div className={`min-w-0 flex-1 ${rule.enabled ? "" : "opacity-55"}`}>
                  <h2 className="font-semibold">{rule.name}</h2>
                  <p className="mt-1 text-sm leading-relaxed text-ink-2">
                    <span className="text-ink-3">When</span> {describeCondition(rule.conditions)}
                  </p>
                  {rule.description && (
                    <p className="mt-1 text-[13px] text-ink-3">{rule.description}</p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {rule.actions.map((a, i) => (
                      <Badge key={i} tone={actionTone(a)}>
                        {describeAction(a)}
                      </Badge>
                    ))}
                    {rule.stopOnMatch && <Badge>Skips later rules</Badge>}
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2 sm:flex-row sm:items-start sm:gap-1">
                  {canEdit ? (
                    <>
                      <span className="flex h-9 items-center sm:mr-2">
                        <Switch
                          label={`${rule.name}: turned on`}
                          checked={rule.enabled}
                          onChange={(enabled) =>
                            void change(`/rules/${rule.id}`, "PATCH", { enabled })
                          }
                        />
                      </span>
                      <button
                        type="button"
                        aria-label={`Edit ${rule.name}`}
                        title="Edit"
                        onClick={() => open(rule)}
                        className="grid size-9 place-items-center rounded-lg text-ink-3 hover:bg-track hover:text-ink"
                      >
                        <Pencil className="size-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${rule.name}`}
                        title="Delete"
                        onClick={() => setDeleting(rule)}
                        className="grid size-9 place-items-center rounded-lg text-ink-3 hover:bg-bad-soft hover:text-bad-ink"
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </button>
                    </>
                  ) : (
                    !rule.enabled && <Badge>Off</Badge>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
      </Card>

      <DryRun />

      {deleting && (
        <ConfirmDialog
          title="Delete this rule?"
          confirmLabel="Delete rule"
          onConfirm={() => void change(`/rules/${deleting.id}`, "DELETE")}
          onClose={() => setDeleting(null)}
        >
          “{deleting.name}” stops applying to new orders. To pause it instead, turn it off.
        </ConfirmDialog>
      )}
    </>
  );
}
