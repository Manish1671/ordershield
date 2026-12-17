"use client";

import type { RiskModelInfo } from "@ordershield/shared";
import { Badge, Card, ErrorNote, PageHeader, Stat } from "../../../components/ui";
import { count, dateTime, percent } from "../../../lib/format";
import { useApi } from "../../../lib/use-api";

const MODE_TEXT = {
  rules: "The rules score decides. No trained model is loaded.",
  shadow:
    "The rules score decides; the trained model scores every order alongside it so the two can be compared on real outcomes before switching.",
  model:
    "The trained model's RTO probability (as a percentage) is the risk score. Rule thresholds apply to it.",
} as const;

export default function ModelPage() {
  const { data, error } = useApi<RiskModelInfo>("/analytics/model");
  const m = data?.model;
  return (
    <>
      <PageHeader
        title="Risk model"
        subtitle="How orders are scored, and how the trained model did on orders it never saw in training."
      />
      <ErrorNote>{error}</ErrorNote>
      {data && (
        <div className="flex flex-col gap-6">
          <Card>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="blue">Mode: {data.mode}</Badge>
              <Badge>Rules {data.rulesVersion}</Badge>
              {m && <Badge>Model {m.version}</Badge>}
            </div>
            <p className="mt-3 text-sm text-slate-600">{MODE_TEXT[data.mode]}</p>
          </Card>

          {m && (
            <>
              <Card title="Training data">
                <p className="text-sm text-slate-600">
                  {count(m.data.rows)} orders with a delivery outcome ({percent(m.data.rtoRate, 1)}{" "}
                  RTO), placed {dateTime(m.data.from)} to {dateTime(m.data.to)}. Source:{" "}
                  <strong>{m.data.source}</strong>. Split {m.data.split}: {count(m.data.trainRows)}{" "}
                  to train, {count(m.metrics.testRows)} held out. Trained {dateTime(m.trainedAt)}.
                </p>
                {m.data.source.includes("synthetic") && (
                  <p className="mt-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                    These numbers come from simulated orders and simulated delivery outcomes. They
                    show the pipeline works; they say nothing about real-world accuracy.
                  </p>
                )}
              </Card>

              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <Stat
                  label="ROC AUC (model / rules)"
                  value={`${m.metrics.model.rocAuc.toFixed(3)} / ${m.metrics.rules.rocAuc.toFixed(3)}`}
                  hint="Ranking quality on held-out orders; 0.5 is chance."
                />
                <Stat
                  label="PR AUC (model / rules)"
                  value={`${m.metrics.model.prAuc.toFixed(3)} / ${m.metrics.rules.prAuc.toFixed(3)}`}
                  hint={`Base rate ${percent(m.metrics.testRtoRate, 1)} RTO in the test period.`}
                />
                <Stat
                  label="RTOs in riskiest 20%"
                  value={`${percent(m.metrics.model.rtoCapturedAtTop20pct)} / ${percent(m.metrics.rules.rtoCapturedAtTop20pct)}`}
                  hint="Model / rules: share of all RTOs a 20% review budget would reach."
                />
                <Stat
                  label="Brier score"
                  value={m.metrics.model.brier.toFixed(3)}
                  hint="Probability accuracy; lower is better."
                />
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <Card title="Calibration (held-out orders, by predicted risk)">
                  <table className="w-full text-sm">
                    <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="py-2">Group</th>
                        <th className="py-2 text-right">Orders</th>
                        <th className="py-2 text-right">Predicted RTO</th>
                        <th className="py-2 text-right">Actual RTO</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 tabular-nums">
                      {m.metrics.model.calibration.map((b, i) => (
                        <tr key={i}>
                          <td className="py-2">
                            {i + 1} of {m.metrics.model.calibration.length}
                          </td>
                          <td className="py-2 text-right">{b.n}</td>
                          <td className="py-2 text-right">{percent(b.predicted, 1)}</td>
                          <td className="py-2 text-right">{percent(b.observed, 1)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Card>
                <Card title="What the model learned">
                  <p className="mb-3 text-xs text-slate-500">
                    Coefficients on standardised inputs: positive raises the RTO estimate. Inputs
                    that never varied among shipped orders (e.g. fake phones are held by rules, so
                    never ship) get no weight.
                  </p>
                  <ul className="flex flex-col gap-1.5 text-sm">
                    {Object.entries(m.coefficients)
                      .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
                      .map(([name, c]) => (
                        <li key={name} className="flex items-center gap-3">
                          <span className="w-40 shrink-0 font-mono text-xs">{name}</span>
                          <span className="relative h-2 flex-1 rounded bg-slate-100">
                            <span
                              className={`absolute top-0 h-2 rounded ${c >= 0 ? "left-1/2 bg-red-500" : "right-1/2 bg-emerald-500"}`}
                              style={{ width: `${Math.min(50, Math.abs(c) * 40)}%` }}
                            />
                          </span>
                          <span className="w-14 text-right tabular-nums">{c.toFixed(2)}</span>
                        </li>
                      ))}
                  </ul>
                </Card>
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
}
