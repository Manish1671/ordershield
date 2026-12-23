import { Counter, collectDefaultMetrics, Histogram, Registry } from "prom-client";

/** One registry per process, exposed at GET /metrics in Prometheus text format. */
export const registry = new Registry();
registry.setDefaultLabels({ service: "api" });
collectDefaultMetrics({ register: registry });

export const httpDuration = new Histogram({
  name: "http_request_duration_seconds",
  help: "HTTP request duration by route template and status",
  labelNames: ["method", "route", "status"] as const,
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
  registers: [registry],
});

export const ordersIngested = new Counter({
  name: "ordershield_orders_ingested_total",
  help: "Orders received through the webhook",
  labelNames: ["result"] as const,
  registers: [registry],
});

export const webhookRejections = new Counter({
  name: "ordershield_webhook_rejections_total",
  help: "Store webhook calls rejected before processing",
  labelNames: ["reason"] as const,
  registers: [registry],
});

export const outcomesRecorded = new Counter({
  name: "ordershield_outcomes_recorded_total",
  help: "Delivery outcomes recorded or corrected",
  labelNames: ["status", "source"] as const,
  registers: [registry],
});

export const paymentsCompleted = new Counter({
  name: "ordershield_payments_total",
  help: "Online payments for COD-to-prepaid offers by final status",
  labelNames: ["status", "provider"] as const,
  registers: [registry],
});

export const rateLimited = new Counter({
  name: "ordershield_rate_limited_total",
  help: "Requests refused by the rate limiter",
  labelNames: ["bucket"] as const,
  registers: [registry],
});
