"use client";

import type { RuleDto } from "@ordershield/shared";
import { ArrowDown, ArrowRight, Pencil, Plus, Trash2 } from "lucide-react";
import { Fragment, type ReactNode, useState } from "react";
import { ConfirmDialog } from "../../../components/confirm-dialog";
import { PageHeader } from "../../../components/page-header";
import { QuietShop } from "../../../components/quiet-street";
import { RulePicture } from "../../../components/rule-art";
import { Badge, Button, Empty, ErrorNote, Skeleton, Switch } from "../../../components/ui";
import {
  actionPicture,
  conditionParts,
  conditionPicture,
  type Picture,
} from "../../../lib/rule-picture";
import { describeAction, describeCondition } from "../../../lib/rule-text";
import { useCanEdit } from "../../../lib/session";
import { send, useApi } from "../../../lib/use-api";
import { DryRun } from "./dry-run";
import { RuleEditor } from "./rule-editor";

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

      {!rules ? (
        loading && (
          <div role="status" aria-label="Loading rules" className="flex flex-col gap-5">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-56 rounded-[2rem]" />
            ))}
          </div>
        )
      ) : rules.length === 0 ? (
        <Empty art={<QuietShop />} title="No rules yet">
          Every order is approved after scoring. Add a rule to check risky ones first.
        </Empty>
      ) : (
        <ol className="flex flex-col gap-5">
          {rules.map((rule) => (
            <RuleCard
              key={rule.id}
              rule={rule}
              controls={
                canEdit ? (
                  <>
                    <span className="mr-2 flex h-9 items-center">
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
                      className="grid size-9 place-items-center rounded-full text-ink-3 hover:bg-track hover:text-ink"
                    >
                      <Pencil className="size-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${rule.name}`}
                      title="Delete"
                      onClick={() => setDeleting(rule)}
                      className="grid size-9 place-items-center rounded-full text-ink-3 hover:bg-bad-soft hover:text-bad-ink"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  </>
                ) : (
                  !rule.enabled && <Badge>Off</Badge>
                )
              }
            />
          ))}
        </ol>
      )}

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

/** One rule as a picture sentence: when this, then that. */
function RuleCard({ rule, controls }: { rule: RuleDto; controls: ReactNode }) {
  const { joiner, parts } = conditionParts(rule.conditions);
  const faded = rule.enabled ? "" : "opacity-55 grayscale";
  return (
    <li className="rounded-[2rem] border border-line bg-surface p-5 shadow-card sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className={`flex min-w-0 flex-1 basis-64 items-start gap-4 ${faded}`}>
          {/* The running order, on a street number plate. */}
          <span
            title="Order it runs in"
            className="display grid h-11 min-w-12 shrink-0 place-items-center rounded-lg bg-[#26379f] px-2 text-xl tabular-nums text-white outline-2 -outline-offset-4 outline-white/80"
          >
            {rule.priority}
          </span>
          <div className="min-w-0">
            <h2 className="display text-2xl leading-tight">{rule.name}</h2>
            {rule.description && <p className="mt-1 text-sm text-ink-3">{rule.description}</p>}
          </div>
        </div>
        <div className="flex items-center gap-1">{controls}</div>
      </div>
      <div
        className={`mt-5 grid items-stretch gap-3 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] ${faded}`}
      >
        <Side title="When" className="bg-sky-block">
          {parts.map((part, i) => (
            <Fragment key={i}>
              {i > 0 && <span className="pl-6 text-sm font-semibold text-ink-3">{joiner}</span>}
              <Piece picture={conditionPicture(part)}>{describeCondition(part, true)}</Piece>
            </Fragment>
          ))}
        </Side>
        <span
          aria-hidden="true"
          className="grid size-10 place-items-center place-self-center rounded-full bg-brand text-white"
        >
          <ArrowRight className="size-5 max-md:hidden" />
          <ArrowDown className="size-5 md:hidden" />
        </span>
        <Side title="Then" className="bg-marigold-block">
          {rule.actions.map((action, i) => (
            <Piece key={i} picture={actionPicture(action)}>
              {describeAction(action)}
            </Piece>
          ))}
          {rule.stopOnMatch && <p className="text-sm text-ink-2">Later rules are skipped.</p>}
        </Side>
      </div>
    </li>
  );
}

function Side(props: { title: string; className: string; children: ReactNode }) {
  return (
    <div className={`flex min-w-0 flex-col gap-3 rounded-3xl p-5 ${props.className}`}>
      <p className="text-sm font-semibold text-ink-2">{props.title}</p>
      {props.children}
    </div>
  );
}

function Piece({ picture, children }: { picture: Picture; children: string }) {
  return (
    <div className="flex items-center gap-4">
      <RulePicture picture={picture} />
      <p className="min-w-0 text-lg font-medium leading-snug">
        {children.charAt(0).toUpperCase() + children.slice(1)}
      </p>
    </div>
  );
}
