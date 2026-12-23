"use client";

import {
  type BrandSettings,
  UpdateBrandSettingsSchema,
  VERIFICATION_CHANNELS,
} from "@ordershield/shared";
import { Check } from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";
import { PageHeader } from "../../../components/page-header";
import {
  Button,
  Card,
  ErrorNote,
  Field,
  inputClass,
  Select,
  Skeleton,
} from "../../../components/ui";
import { useCanEdit } from "../../../lib/session";
import { send, useApi } from "../../../lib/use-api";

const CHANNEL_NAMES = { WHATSAPP: "WhatsApp", SMS: "SMS", EMAIL: "Email" } as const;

const ON_EXPIRY = {
  HOLD: "Hold it for my review",
  CANCEL: "Cancel the order",
  APPROVE: "Ship it anyway",
} as const;

const parseMinutes = (text: string) =>
  text
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map(Number);

export default function SettingsPage() {
  const { data, error, loading, reload } = useApi<BrandSettings>("/settings");
  return (
    <>
      <PageHeader
        title="Settings"
        block="homes"
        subtitle="How OrderShield talks to your customers, and the figures behind its estimates."
      />
      <ErrorNote>{error}</ErrorNote>
      {!data && loading && <Skeleton className="h-96 max-w-4xl rounded-2xl" />}
      {data && <SettingsForm initial={data} onSaved={reload} />}
    </>
  );
}

function SettingsForm({ initial, onSaved }: { initial: BrandSettings; onSaved: () => void }) {
  const canEdit = useCanEdit();
  const [channel, setChannel] = useState<string>(initial.verificationChannel);
  const [reminders, setReminders] = useState(initial.reminderMinutes.join(", "));
  const [expiry, setExpiry] = useState(String(initial.expiryHours));
  const [onExpiry, setOnExpiry] = useState<string>(initial.onExpiry);
  const [cost, setCost] = useState(initial.rtoCostRupees?.toString() ?? "");
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  /** Any edit makes the "Saved" note out of date. */
  const edit = (set: (value: string) => void) => (e: { target: { value: string } }) => {
    setSaved(false);
    set(e.target.value);
  };

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaved(false);
    const check = UpdateBrandSettingsSchema.safeParse({
      verificationChannel: channel,
      reminderMinutes: parseMinutes(reminders),
      expiryHours: Number(expiry),
      onExpiry,
      rtoCostRupees: cost.trim() === "" ? null : Number(cost),
    });
    if (!check.success) {
      return setFormError(
        check.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
      );
    }
    try {
      await send("/settings", "PATCH", check.data);
      setFormError(null);
      setSaved(true);
      onSaved();
    } catch (e) {
      setFormError((e as Error).message);
    }
  }

  return (
    <form onSubmit={(e) => void save(e)} className="max-w-4xl">
      <Card flush>
        <fieldset disabled={!canEdit} className="divide-y divide-line">
          <Section
            title="Messages"
            text="Sent when a rule asks the customer to confirm or fix something."
          >
            <Field label="Send by" hint="A rule can choose a different channel.">
              <Select value={channel} onChange={edit(setChannel)}>
                {VERIFICATION_CHANNELS.map((c) => (
                  <option key={c} value={c}>
                    {CHANNEL_NAMES[c]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label="Remind after (minutes)"
              hint="Separate with commas, up to 5. Leave empty for no reminders."
            >
              <input value={reminders} onChange={edit(setReminders)} className={inputClass} />
            </Field>
          </Section>
          <Section title="No reply" text="What happens to an order when the customer stays silent.">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Link expires after (hours)">
                <input
                  type="number"
                  min={1}
                  max={168}
                  value={expiry}
                  onChange={edit(setExpiry)}
                  className={inputClass}
                />
              </Field>
              <Field label="Then">
                <Select value={onExpiry} onChange={edit(setOnExpiry)}>
                  {Object.entries(ON_EXPIRY).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Schedule
              channel={CHANNEL_NAMES[channel as keyof typeof CHANNEL_NAMES]}
              reminders={parseMinutes(reminders)}
              hours={Number(expiry)}
              end={ON_EXPIRY[onExpiry as keyof typeof ON_EXPIRY]}
            />
          </Section>
          <Section
            title="Cost of a return"
            text="Used only for the savings estimate on the overview. Without it there is no estimate."
          >
            <Field
              label="One returned order costs you (₹)"
              hint="Shipping both ways, plus handling."
            >
              <input
                type="number"
                min={0}
                step="any"
                value={cost}
                onChange={edit(setCost)}
                placeholder="Not set"
                className={inputClass}
              />
            </Field>
          </Section>
        </fieldset>
        {canEdit && (
          <div className="flex flex-wrap items-center gap-4 rounded-b-2xl border-t border-line bg-inset px-6 py-4">
            <Button type="submit">Save settings</Button>
            <span role="status" className="text-sm text-good-ink">
              {saved && (
                <span className="inline-flex items-center gap-1.5">
                  <Check className="size-4" aria-hidden="true" /> Settings saved
                </span>
              )}
            </span>
            {formError && (
              <div className="w-full">
                <ErrorNote>{formError}</ErrorNote>
              </div>
            )}
          </div>
        )}
      </Card>
    </form>
  );
}

function Section(props: { title: string; text: string; children: ReactNode }) {
  return (
    <div className="grid gap-x-10 gap-y-4 p-6 md:grid-cols-[15rem_minmax(0,1fr)]">
      <div>
        <h2 className="font-semibold">{props.title}</h2>
        <p className="mt-1 text-sm leading-relaxed text-ink-3">{props.text}</p>
      </div>
      <div className="flex min-w-0 flex-col gap-5">{props.children}</div>
    </div>
  );
}

const after = (minutes: number) =>
  minutes % 60 === 0
    ? `${minutes / 60} h`
    : minutes > 60
      ? `${(minutes / 60).toFixed(1)} h`
      : `${minutes} min`;

/** What a customer who never answers would receive with the values in the form. */
function Schedule(props: { channel: string; reminders: number[]; hours: number; end: string }) {
  const valid = props.hours > 0 && props.reminders.every((m) => Number.isFinite(m) && m > 0);
  if (!valid) return null;
  const sent = props.reminders.filter((m) => m < props.hours * 60).sort((a, b) => a - b);
  const steps = [
    { at: "Now", text: `${props.channel} message` },
    ...sent.map((m, i) => ({ at: after(m), text: `Reminder ${i + 1}` })),
    { at: after(props.hours * 60), text: props.end },
  ];
  return (
    <div className="rounded-xl bg-inset p-4 text-[13px]">
      <p className="mb-3 text-ink-3">If they never reply:</p>
      <ol className="flex flex-wrap gap-y-3">
        {steps.map((s, i) => (
          <li key={i} className="relative min-w-24 flex-1 pr-3">
            {i < steps.length - 1 && (
              <span
                aria-hidden="true"
                className="absolute left-2 right-0 top-[3px] h-0.5 bg-line-strong"
              />
            )}
            <span aria-hidden="true" className="relative block size-2 rounded-full bg-brand" />
            <span className="mt-2 block font-medium tabular-nums">{s.at}</span>
            <span className="block text-ink-3">{s.text}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
