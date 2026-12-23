"use client";

import type { RiskModelInfo } from "@ordershield/shared";
import { AlertTriangle } from "lucide-react";
import { useState } from "react";
import { CalibrationChart, CoefficientBars, TableToggle } from "../../../components/charts";
import { PageHeader } from "../../../components/page-header";
import { Card, ErrorNote, Skeleton } from "../../../components/ui";
import { count, dateTime, humanize, percent } from "../../../lib/format";
import { useApi } from "../../../lib/use-api";

const MODES = [
  {
    mode: "rules",
    label: "Rules only",
    text: "The rules score decides. No trained model is loaded.",
  },
  {
    mode: "shadow",
    label: "Shadow",
    text: "The rules score decides. The trained model scores every order beside it, so the two can be compared on real outcomes before switching.",
  },
  {
    mode: "model",
    label: "Model decides",
    text: "The model's chance of return, as a percentage, is the risk score. Your rule thresholds apply to it.",
  },
] as const;

/** Model inputs in words; anything new falls back to its own name. */
const INPUTS: Record<string, string> = {
  is_cod: "Cash on delivery",
  log_amount: "Order value",
  item_count: "Number of items",
  address_quality: "Address quality",
  address_issue_count: "Address problems",
  pincode_mismatch: "PIN and state differ",
  log_prior_orders: "Earlier orders",
  log_prior_delivered: "Earlier deliveries",
  prior_rto: "Earlier returns",
  prior_cancelled: "Earlier cancellations",
  pincode_rto_rate: "RTO rate in this PIN",
  pincode_known: "PIN has history",
  phone_suspicious: "Fake-looking phone",
  name_suspicious: "Placeholder name",
  has_email: "Gave an email",
  odd_hour: "Placed after midnight",
};

export default function ModelPage() {
  const { data, error, loading } = useApi<RiskModelInfo>("/analytics/model");
  return (
    <>
      <PageHeader
        title="Risk model"
        block="office"
        subtitle="How orders are scored, and how the trained model did on orders it never saw in training."
      />
      <ErrorNote>{error}</ErrorNote>
      {!data && loading && (
        <div role="status" aria-label="Loading model" className="flex flex-col gap-5">
          <Skeleton className="h-32 rounded-2xl" />
          <Skeleton className="h-72 rounded-2xl" />
        </div>
      )}
      {data && (
        <div className="flex flex-col gap-5">
          <Mode data={data} />
          {data.model && <TrainedModel m={data.model} />}
        </div>
      )}
    </>
  );
}

function Mode({ data }: { data: RiskModelInfo }) {
  const now = MODES.find((m) => m.mode === data.mode)!;
  return (
    <Card title="What decides the score today">
      <ol className="grid gap-2 sm:grid-cols-3">
        {MODES.map((m) => (
          <li
            key={m.mode}
            aria-current={m === now ? "true" : undefined}
            className={`rounded-xl px-4 py-3 text-sm font-medium ${m === now ? "bg-brand text-white" : "bg-inset text-ink-3"}`}
          >
            {m.label}
          </li>
        ))}
      </ol>
      <p className="mt-4 max-w-[72ch] text-sm leading-relaxed text-ink-2">{now.text}</p>
      <p className="mt-2 text-[13px] text-ink-3">
        Scoring rules: {data.rulesVersion}
        {data.model && `. Trained model: ${data.model.version}`}
      </p>
    </Card>
  );
}

function TrainedModel({ m }: { m: NonNullable<RiskModelInfo["model"]> }) {
  const [table, setTable] = useState(false);
  const { model, rules, testRows, testRtoRate } = m.metrics;
  return (
    <>
      {m.data.source.includes("synthetic") && (
        <p className="flex gap-3 rounded-2xl bg-warn-soft px-5 py-4 text-sm leading-relaxed text-warn-ink">
          <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <span>
            <span className="font-semibold">Trained on simulated orders and outcomes.</span> These
            numbers show the pipeline works. They say nothing about accuracy on real orders.
          </span>
        </p>
      )}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card
          title="Model against rules"
          description={`On ${count(testRows)} held-out orders, ${percent(testRtoRate, 1)} of which came back`}
        >
          <div className="flex flex-col gap-6">
            <Compare
              label="Puts risky orders first (ROC AUC)"
              hint="0.5 is a coin toss, 1 is perfect."
              model={model.rocAuc}
              rules={rules.rocAuc}
              show={(v) => v.toFixed(3)}
            />
            <Compare
              label="Precision across thresholds (PR AUC)"
              hint={`Guessing would score ${testRtoRate.toFixed(3)}.`}
              model={model.prAuc}
              rules={rules.prAuc}
              show={(v) => v.toFixed(3)}
            />
            <Compare
              label="Returns caught by checking the riskiest 20%"
              hint="Share of all returns you would reach."
              model={model.rtoCapturedAtTop20pct}
              rules={rules.rtoCapturedAtTop20pct}
              show={(v) => percent(v)}
            />
          </div>
        </Card>
        <Card title="Training data">
          <dl className="divide-y divide-line text-sm">
            <Fact label="Orders with an outcome">{count(m.data.rows)}</Fact>
            <Fact label="Came back">{percent(m.data.rtoRate, 1)}</Fact>
            <Fact label="Used to train">{count(m.data.trainRows)}</Fact>
            <Fact label="Held out to test">{count(testRows)}</Fact>
            <Fact label="Split">{m.data.split}</Fact>
            <Fact label="Source">{m.data.source}</Fact>
            <Fact label="Orders from">{dateTime(m.data.from)}</Fact>
            <Fact label="Orders to">{dateTime(m.data.to)}</Fact>
            <Fact label="Trained">{dateTime(m.trainedAt)}</Fact>
          </dl>
        </Card>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card
          title="Do its percentages hold up?"
          description={`Held-out orders grouped by predicted risk. On the dashed line, the estimate is exactly right. Brier score ${model.brier.toFixed(3)} (lower is better).`}
          actions={<TableToggle table={table} onChange={setTable} />}
        >
          <CalibrationChart groups={model.calibration} table={table} />
        </Card>
        <Card
          title="What moves the estimate"
          description="Weights on standardised inputs. An input that never varied among shipped orders gets no weight: fake phones, for example, are held by rules and never ship."
        >
          <CoefficientBars
            items={Object.entries(m.coefficients)
              .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
              .map(([name, value]) => ({ label: INPUTS[name] ?? humanize(name), value }))}
          />
        </Card>
      </div>
    </>
  );
}

function Compare(props: {
  label: string;
  hint: string;
  model: number;
  rules: number;
  show: (v: number) => string;
}) {
  const rows = [
    { name: "Model", value: props.model, color: "bg-brand" },
    { name: "Rules", value: props.rules, color: "bg-unscored" },
  ];
  return (
    <div className="text-sm">
      <p className="font-medium">{props.label}</p>
      <p className="text-[13px] text-ink-3">{props.hint}</p>
      <dl className="mt-2 flex flex-col gap-1.5">
        {rows.map((r) => (
          <div key={r.name} className="grid grid-cols-[3rem_1fr_3rem] items-center gap-3">
            <dt className="text-ink-2">{r.name}</dt>
            <span className="h-2.5 rounded-full bg-track" aria-hidden="true">
              <span
                className={`block h-full rounded-full ${r.color}`}
                style={{ width: `${r.value * 100}%` }}
              />
            </span>
            <dd className="text-right font-medium tabular-nums">{props.show(r.value)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-2 first:pt-0 last:pb-0">
      <dt className="shrink-0 text-ink-3">{label}</dt>
      <dd className="min-w-0 break-words text-right">{children}</dd>
    </div>
  );
}
