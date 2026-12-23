"use client";

import type { DailyPoint } from "@ordershield/shared";
import { DailyChart, RiskMix } from "../charts";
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

const sum = (key: "low" | "medium" | "high" | "total") => POINTS.reduce((n, p) => n + p[key], 0);

export function SampleChart() {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]">
      <Card title="Orders per day" description="Sample data">
        <DailyChart points={POINTS} />
      </Card>
      <Card title="Risk mix" description="Sample data">
        <RiskMix
          counts={{ LOW: sum("low"), MEDIUM: sum("medium"), HIGH: sum("high") }}
          total={sum("total")}
        />
      </Card>
    </div>
  );
}
