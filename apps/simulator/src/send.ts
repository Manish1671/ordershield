import type { SimConfig } from "./client";
import { HttpError, postSigned } from "./client";
import { generateOrder, type GeneratorOptions, type SyntheticOrder } from "./generator";

export interface SendOptions extends GeneratorOptions {
  count: number;
  /** Index of the first order (to continue a run). */
  from: number;
  /** Orders per second (0 = as fast as `concurrency` allows). */
  rate: number;
  concurrency: number;
}

export interface SendSummary {
  sent: number;
  created: number;
  duplicates: number;
  failed: number;
  byPersona: Record<string, number>;
  cod: number;
  seconds: number;
  /** Round-trip time of each webhook call, in milliseconds (successful or not). */
  latenciesMs: number[];
}

/** Nearest-rank percentile (p in 0-100) of unsorted values; NaN when empty. */
export function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) return Number.NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.ceil((p / 100) * sorted.length);
  return sorted[Math.min(sorted.length, Math.max(1, rank)) - 1]!;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Generates and posts synthetic orders, paced to `rate`, with bounded concurrency. */
export async function sendOrders(
  config: SimConfig,
  opts: SendOptions,
  onResult: (order: SyntheticOrder, outcome: string) => void = () => undefined,
  fetchFn: typeof fetch = fetch,
): Promise<SendSummary> {
  const summary: SendSummary = {
    sent: 0,
    created: 0,
    duplicates: 0,
    failed: 0,
    byPersona: {},
    cod: 0,
    seconds: 0,
    latenciesMs: [],
  };
  const started = Date.now();
  const interval = opts.rate > 0 ? 1000 / opts.rate : 0;
  const inFlight = new Set<Promise<void>>();

  for (let i = 0; i < opts.count; i++) {
    const order = generateOrder(opts.from + i, opts);
    summary.byPersona[order.persona] = (summary.byPersona[order.persona] ?? 0) + 1;
    if (order.payload.paymentMethod === "COD") summary.cod++;

    const task = (async () => {
      const t0 = performance.now();
      try {
        const result = await postSigned(config, "/webhooks/orders", order.payload, fetchFn);
        if (result.duplicate) summary.duplicates++;
        else summary.created++;
        onResult(order, result.duplicate ? "duplicate" : "created");
      } catch (error) {
        summary.failed++;
        onResult(
          order,
          error instanceof HttpError ? `failed (${error.message})` : `failed (${String(error)})`,
        );
      } finally {
        summary.latenciesMs.push(performance.now() - t0);
        summary.sent++;
      }
    })();
    inFlight.add(task);
    void task.finally(() => inFlight.delete(task));

    if (inFlight.size >= opts.concurrency) await Promise.race(inFlight);
    if (interval > 0) {
      const due = started + (i + 1) * interval;
      const wait = due - Date.now();
      if (wait > 0) await sleep(wait);
    }
  }
  await Promise.all(inFlight);
  summary.seconds = (Date.now() - started) / 1000;
  return summary;
}
