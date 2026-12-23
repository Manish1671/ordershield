import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { HealthResponseSchema } from "@ordershield/shared";
import { afterEach, describe, expect, it } from "vitest";
import { createHealthServer } from "./health";
import type { Queue } from "bullmq";
import { Registry } from "prom-client";
import { registry, trackQueueDepth } from "./metrics";

let server: Server | undefined;

async function start(isRedisUp: () => Promise<boolean>): Promise<string> {
  server = createHealthServer(isRedisUp);
  await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return `http://127.0.0.1:${port}`;
}

afterEach(() => {
  server?.close();
  server = undefined;
});

describe("worker health server", () => {
  it("reports ok when redis is up", async () => {
    const base = await start(async () => true);
    const body = HealthResponseSchema.parse(await (await fetch(`${base}/health`)).json());
    expect(body).toMatchObject({ service: "worker", status: "ok", checks: { redis: "up" } });
  });

  it("reports degraded when the redis probe throws", async () => {
    const base = await start(async () => {
      throw new Error("ECONNREFUSED");
    });
    const body = HealthResponseSchema.parse(await (await fetch(`${base}/health`)).json());
    expect(body.status).toBe("degraded");
  });

  it("404s other paths", async () => {
    const base = await start(async () => true);
    expect((await fetch(`${base}/nope`)).status).toBe(404);
  });
});

describe("worker metrics endpoint", () => {
  it("serves Prometheus text from the given registry", async () => {
    server = createHealthServer(async () => true, registry);
    await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    const res = await fetch(`http://127.0.0.1:${port}/metrics`);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("ordershield_job_duration_seconds");
  });

  it("reports queue depth by state", async () => {
    const target = new Registry();
    const queue = { name: "orders", getJobCounts: async () => ({ waiting: 7, failed: 1 }) };
    trackQueueDepth([queue as unknown as Queue], target);
    const text = await target.metrics();
    expect(text).toContain('ordershield_queue_jobs{queue="orders",state="waiting"} 7');
    expect(text).toContain('ordershield_queue_jobs{queue="orders",state="failed"} 1');
  });

  it("answers 500 when metrics cannot be collected", async () => {
    const target = new Registry();
    const queue = { name: "orders", getJobCounts: () => Promise.reject(new Error("redis down")) };
    trackQueueDepth([queue as unknown as Queue], target);
    server = createHealthServer(async () => true, target);
    await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    expect((await fetch(`http://127.0.0.1:${port}/metrics`)).status).toBe(500);
  });
});
