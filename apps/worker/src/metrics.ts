import type { Queue } from "bullmq";
import { Counter, collectDefaultMetrics, Gauge, Histogram, Registry } from "prom-client";

/** Worker metrics, served at GET /metrics on the health port. */
export const registry = new Registry();
registry.setDefaultLabels({ service: "worker" });
collectDefaultMetrics({ register: registry });

export const jobDuration = new Histogram({
  name: "ordershield_job_duration_seconds",
  help: "Queue job processing time by queue, job name and result",
  labelNames: ["queue", "job", "result"] as const,
  buckets: [0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
  registers: [registry],
});

export const ordersSwept = new Counter({
  name: "ordershield_orders_swept_total",
  help: "Orders stuck in RECEIVED that the sweeper re-queued for scoring",
  registers: [registry],
});

export const verificationsSwept = new Counter({
  name: "ordershield_verifications_swept_total",
  help: "Verifications whose message jobs were lost and that the sweeper queued again",
  registers: [registry],
});

/** Publishes how many jobs each queue holds by state, read from Redis at scrape time. */
export function trackQueueDepth(queues: readonly Queue[], target: Registry = registry): void {
  new Gauge({
    name: "ordershield_queue_jobs",
    help: "Jobs in each queue by state",
    labelNames: ["queue", "state"] as const,
    registers: [target],
    async collect() {
      for (const queue of queues) {
        const counts = await queue.getJobCounts("waiting", "active", "delayed", "failed");
        for (const [state, n] of Object.entries(counts)) this.set({ queue: queue.name, state }, n);
      }
    },
  });
}

/** Runs a job body, recording its duration and whether it threw. */
export async function timed<T>(queue: string, job: string, fn: () => Promise<T>): Promise<T> {
  const end = jobDuration.startTimer({ queue, job });
  try {
    const result = await fn();
    end({ result: "ok" });
    return result;
  } catch (error) {
    end({ result: "error" });
    throw error;
  }
}
