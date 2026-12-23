"use client";

import type { DailyPoint, FlowRoute } from "@ordershield/shared";
import { DailyChart } from "../charts";
import { FlowChart } from "../flow-chart";
import { Card } from "../ui";

/** Made-up daily orders, labelled as sample data wherever they are shown. */
const POINTS: DailyPoint[] = Array.from({ length: 28 }, (_, i) => {
  const total = 46 + ((i * 7) % 13) + (i % 7 > 4 ? 14 : 0) + Math.floor(i / 3);
  const high = 3 + ((i * 5) % 6);
  const medium = 13 + ((i * 11) % 9);
  return {
    date: new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10),
    total,
    cod: Math.round(total * 0.7),
    low: total - medium - high,
    medium,
    high,
  };
});

const FLOW: FlowRoute[] = [
  { band: "LOW", step: "CLEARED", result: "DELIVERED", orders: 640 },
  { band: "LOW", step: "CLEARED", result: "OPEN", orders: 180 },
  { band: "LOW", step: "CLEARED", result: "RTO", orders: 45 },
  { band: "MEDIUM", step: "ASKED", result: "DELIVERED", orders: 235 },
  { band: "MEDIUM", step: "ASKED", result: "OPEN", orders: 70 },
  { band: "MEDIUM", step: "ASKED", result: "CANCELLED", orders: 85 },
  { band: "MEDIUM", step: "ASKED", result: "RTO", orders: 40 },
  { band: "HIGH", step: "HELD", result: "DELIVERED", orders: 40 },
  { band: "HIGH", step: "HELD", result: "OPEN", orders: 25 },
  { band: "HIGH", step: "HELD", result: "CANCELLED", orders: 95 },
  { band: "HIGH", step: "HELD", result: "RTO", orders: 20 },
];

export function SampleChart() {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
      <Card title="Where every order went" description="Sample data">
        <FlowChart routes={FLOW} />
      </Card>
      <Card title="Orders per day" description="Sample data">
        <DailyChart points={POINTS} />
      </Card>
    </div>
  );
}
