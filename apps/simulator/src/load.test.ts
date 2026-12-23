import { describe, expect, it } from "vitest";
import { parseJobCounters } from "./load";
import { percentile } from "./send";

describe("load test helpers", () => {
  it("nearest-rank percentiles", () => {
    const v = [5, 1, 4, 2, 3, 10, 9, 8, 7, 6];
    expect(percentile(v, 50)).toBe(5);
    expect(percentile(v, 95)).toBe(10);
    expect(percentile(v, 10)).toBe(1);
    expect(percentile([], 50)).toBeNaN();
  });

  it("reads score-order counters from worker metrics", () => {
    const text = [
      "# HELP ordershield_job_duration_seconds x",
      'ordershield_job_duration_seconds_bucket{le="0.1",queue="orders",job="score-order",result="ok",service="worker"} 3',
      'ordershield_job_duration_seconds_sum{queue="orders",job="score-order",result="ok",service="worker"} 1.5',
      'ordershield_job_duration_seconds_count{queue="orders",job="score-order",result="ok",service="worker"} 30',
      'ordershield_job_duration_seconds_count{queue="orders",job="score-order",result="error",service="worker"} 2',
      'ordershield_job_duration_seconds_count{queue="messages",job="send-verification",result="ok",service="worker"} 9',
    ].join("\n");
    expect(parseJobCounters(text)).toEqual({ ok: 30, error: 2, okSeconds: 1.5 });
  });
});
