"use client";

import {
  type BrandSettings,
  UpdateBrandSettingsSchema,
  VERIFICATION_CHANNELS,
} from "@ordershield/shared";
import { type FormEvent, useState } from "react";
import { Button, Card, ErrorNote, inputClass, PageHeader } from "../../../components/ui";
import { humanize } from "../../../lib/format";
import { useCanEdit } from "../../../lib/session";
import { send, useApi } from "../../../lib/use-api";

export default function SettingsPage() {
  const { data, error, reload } = useApi<BrandSettings>("/settings");
  const canEdit = useCanEdit();
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaved(false);
    const f = new FormData(event.currentTarget);
    const rto = String(f.get("rtoCostRupees") ?? "").trim();
    const input = {
      verificationChannel: f.get("verificationChannel"),
      reminderMinutes: String(f.get("reminderMinutes") ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .map(Number),
      expiryHours: Number(f.get("expiryHours")),
      onExpiry: f.get("onExpiry"),
      rtoCostRupees: rto === "" ? null : Number(rto),
    };
    const check = UpdateBrandSettingsSchema.safeParse(input);
    if (!check.success) {
      return setFormError(
        check.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
      );
    }
    try {
      await send("/settings", "PATCH", check.data);
      setFormError(null);
      setSaved(true);
      reload();
    } catch (e) {
      setFormError((e as Error).message);
    }
  }

  return (
    <>
      <PageHeader
        title="Settings"
        subtitle="How OrderShield talks to your customers, and the numbers it uses for estimates."
      />
      <ErrorNote>{error}</ErrorNote>
      {data && (
        <Card className="max-w-2xl">
          <form onSubmit={(e) => void save(e)} className="flex flex-col gap-5 text-sm">
            <fieldset disabled={!canEdit} className="flex flex-col gap-5">
              <label className="flex flex-col gap-1">
                <span className="font-medium">Default verification channel</span>
                <select
                  name="verificationChannel"
                  defaultValue={data.verificationChannel}
                  className={inputClass}
                >
                  {VERIFICATION_CHANNELS.map((c) => (
                    <option key={c} value={c}>
                      {humanize(c)}
                    </option>
                  ))}
                </select>
                <span className="text-xs text-slate-500">
                  A rule can choose a different channel.
                </span>
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-medium">Reminders (minutes after the first message)</span>
                <input
                  name="reminderMinutes"
                  defaultValue={data.reminderMinutes.join(", ")}
                  className={inputClass}
                />
                <span className="text-xs text-slate-500">
                  Comma separated, up to 5. Leave empty for no reminders.
                </span>
              </label>
              <div className="grid grid-cols-2 gap-4">
                <label className="flex flex-col gap-1">
                  <span className="font-medium">Link expires after (hours)</span>
                  <input
                    name="expiryHours"
                    type="number"
                    min={1}
                    max={168}
                    defaultValue={data.expiryHours}
                    className={inputClass}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-medium">If the customer never answers</span>
                  <select name="onExpiry" defaultValue={data.onExpiry} className={inputClass}>
                    <option value="HOLD">Hold for my review</option>
                    <option value="CANCEL">Cancel the order</option>
                    <option value="APPROVE">Ship anyway</option>
                  </select>
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-medium">Your cost of one RTO (₹)</span>
                <input
                  name="rtoCostRupees"
                  type="number"
                  min={0}
                  step="any"
                  defaultValue={data.rtoCostRupees ?? ""}
                  placeholder="Not set"
                  className={inputClass}
                />
                <span className="text-xs text-slate-500">
                  Forward plus return shipping and handling. Used only for the savings estimate on
                  the overview; with no value there is no estimate.
                </span>
              </label>
            </fieldset>
            <ErrorNote>{formError}</ErrorNote>
            {canEdit && (
              <div className="flex items-center gap-3">
                <Button type="submit">Save settings</Button>
                {saved && <span className="text-emerald-700">Saved.</span>}
              </div>
            )}
          </form>
        </Card>
      )}
    </>
  );
}
