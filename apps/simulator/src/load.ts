import type { SimConfig } from "./client";
import { percentile, sendOrders, type SendOptions } from "./send";

export interface LoadReport {
  orders: number;
  concurrency: number;
  created: number;
  failed: number;
  sendSeconds: number;
  requestsPerSecond: number;
  latencyMs: { p50: number; p95: number; p99: number; max: number };
  /** From the worker's Prometheus counters; null when the worker could not be scraped. */
  pipeline: {
    scored: number;
    /** From the first request until the worker had scored every created order. */
    drainSeconds: number;
    ordersPerSecond: number;
    avgJobMs: number;
    errors: number;
  } | null;
}

interface JobCounters {
  ok: number;
  error: number;
  okSeconds: number;
}

const ORDERS_JOB = /^ordershield_job_duration_seconds_(count|sum)\{([^}]*)\} ([\d.e+-]+)$/;

/** Reads the worker's score-order counters from its /metrics text. */
export function parseJobCounters(text: string): JobCounters {
  const counters: JobCounters = { ok: 0, error: 0, okSeconds: 0 };
  for (const line of text.split("\n")) {
    const m = ORDERS_JOB.exec(line.trim());
    if (!m || !m[2]!.includes('queue="orders"') || !m[2]!.includes('job="score-order"')) continue;
    const value = Number(m[3]);
    const ok = m[2]!.includes('result="ok"');
    if (m[1] === "count") {
      if (ok) counters.ok += value;
      else counters.error += value;
    } else if (ok) counters.okSeconds += value;
  }
  return counters;
}

async function scrape(workerUrl: string, fetchFn: typeof fetch): Promise<JobCounters | null> {
  try {
    const res = await fetchFn(`${workerUrl}/metrics`);
    return res.ok ? parseJobCounters(await res.text()) : null;
  } catch {
    return null;
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Load test of the ingestion path: posts `count` signed synthetic orders as fast as `concurrency`
 * allows, reports webhook latency percentiles, then watches the worker's metrics until it has
 * scored them all. The numbers describe this machine and this run only.
 */
export async function runLoadTest(
  config: SimConfig,
  opts: Omit<SendOptions, "rate"> & { workerUrl: string; drainTimeoutMs: number },
  fetchFn: typeof fetch = fetch,
): Promise<LoadReport> {
  const before = await scrape(opts.workerUrl, fetchFn);
  const started = Date.now();
  const sent = await sendOrders(config, { ...opts, rate: 0 }, () => undefined, fetchFn);
  const l = sent.latenciesMs;
  const report: LoadReport = {
    orders: sent.sent,
    concurrency: opts.concurrency,
    created: sent.created,
    failed: sent.failed,
    sendSeconds: sent.seconds,
    requestsPerSecond: sent.sent / Math.max(sent.seconds, 0.001),
    latencyMs: {
      p50: percentile(l, 50),
      p95: percentile(l, 95),
      p99: percentile(l, 99),
      max: Math.max(...l),
    },
    pipeline: null,
  };
  if (!before) return report;

  const deadline = Date.now() + opts.drainTimeoutMs;
  let after = before;
  while (Date.now() < deadline) {
    after = (await scrape(opts.workerUrl, fetchFn)) ?? after;
    if (after.ok + after.error - before.ok - before.error >= sent.created) break;
    await sleep(250);
  }
  const scored = after.ok - before.ok;
  const drainSeconds = (Date.now() - started) / 1000;
  report.pipeline = {
    scored,
    drainSeconds,
    ordersPerSecond: scored / Math.max(drainSeconds, 0.001),
    avgJobMs: scored > 0 ? ((after.okSeconds - before.okSeconds) / scored) * 1000 : Number.NaN,
    errors: after.error - before.error,
  };
  return report;
}
