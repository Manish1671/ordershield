import type { RiskBand } from "@ordershield/shared";
import { humanize } from "../lib/format";
import { Tween } from "./tween";

const BAND_COLOR: Record<RiskBand, string> = {
  LOW: "var(--low)",
  MEDIUM: "var(--medium)",
  HIGH: "var(--high)",
};
/** Where a band starts on the 0-100 scale (services/risk scoring.py: LOW ≤ 34, MEDIUM ≤ 64). */
const BAND_STARTS = [
  { at: 0, label: "Low" },
  { at: 35, label: "Medium" },
  { at: 65, label: "High" },
];

/** The score as a big number over a 0-100 scale that marks where each band starts. */
export function RiskScore({ risk }: { risk: { score: number; band: RiskBand } }) {
  return (
    <div>
      <div className="flex items-end gap-4">
        <p className="display text-[4.5rem] leading-[0.8] tabular-nums">
          <Tween value={risk.score} />
        </p>
        <p className="pb-0.5 text-sm">
          <span className="block font-semibold">{humanize(risk.band)} risk</span>
          <span className="text-ink-3">out of 100</span>
        </p>
      </div>
      <div className="relative mt-5 h-2.5 rounded-full bg-track" aria-hidden="true">
        <span
          className="absolute inset-y-0 left-0 rounded-full transition-[width,background-color] duration-500"
          style={{ width: `${Math.max(risk.score, 2)}%`, background: BAND_COLOR[risk.band] }}
        />
        {BAND_STARTS.slice(1).map((b) => (
          <span
            key={b.at}
            className="absolute inset-y-0 w-0.5 bg-surface"
            style={{ left: `${b.at}%` }}
          />
        ))}
      </div>
      <div className="relative mt-1.5 h-5 text-xs text-ink-3" aria-hidden="true">
        {BAND_STARTS.map((b) => (
          <span key={b.at} className="absolute" style={{ left: `${b.at}%` }}>
            {b.label}
          </span>
        ))}
      </div>
    </div>
  );
}
