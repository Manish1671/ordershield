import type { ExecutionContext } from "@nestjs/common";
import type { INestApplication } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type AppConfig, loadConfig } from "../src/config";
import {
  type CounterStore,
  RateLimitGuard,
  RedisCounterStore,
} from "../src/observability/rate-limit";
import { createTestApp } from "./support/app";

describe("observability", () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it("every response carries a request id; a sane incoming one is kept", async () => {
    const fresh = await request(app.getHttpServer()).get("/health");
    expect(fresh.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
    const kept = await request(app.getHttpServer())
      .get("/health")
      .set("x-request-id", "trace-abc-12345");
    expect(kept.headers["x-request-id"]).toBe("trace-abc-12345");
    const junk = await request(app.getHttpServer()).get("/health").set("x-request-id", "<script>");
    expect(junk.headers["x-request-id"]).not.toBe("<script>");
  });

  it("sends security headers and does not advertise the framework", async () => {
    const res = await request(app.getHttpServer()).get("/health");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["content-security-policy"]).toContain("default-src 'none'");
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });

  it("exposes Prometheus metrics with route templates, not raw paths", async () => {
    await request(app.getHttpServer()).get("/orders/0196c1d2-0000-7000-8000-000000000000");
    const res = await request(app.getHttpServer()).get("/metrics").expect(200);
    expect(res.headers["content-type"]).toContain("text/plain");
    expect(res.text).toContain("http_request_duration_seconds_bucket");
    expect(res.text).toContain('route="/orders/:id"');
    expect(res.text).not.toContain("0196c1d2-0000");
    expect(res.text).toContain("process_cpu_seconds_total");
  });
});

describe("rate limit guard", () => {
  class MemoryStore implements CounterStore {
    counts = new Map<string, number>();
    async incrWithExpiry(key: string): Promise<number> {
      const n = (this.counts.get(key) ?? 0) + 1;
      this.counts.set(key, n);
      return n;
    }
  }

  function context(bucket: string | undefined, ip: string, headers: Record<string, string> = {}) {
    const handler = () => undefined;
    if (bucket) Reflect.defineMetadata("ordershield:rate-limit", bucket, handler);
    return {
      getHandler: () => handler,
      getClass: () => class {},
      switchToHttp: () => ({
        getRequest: () => ({ ip }),
        getResponse: () => ({ setHeader: (k: string, v: string) => (headers[k] = v) }),
      }),
    } as unknown as ExecutionContext;
  }

  const config = { ...loadConfig(), RATE_LIMIT_AUTH_PER_MINUTE: 3 } as AppConfig;

  it("allows the limit per IP and window, then answers 429 with Retry-After", async () => {
    const guard = new RateLimitGuard(new Reflector(), config, new MemoryStore());
    for (let i = 0; i < 3; i++)
      await expect(guard.canActivate(context("auth", "1.1.1.1"))).resolves.toBe(true);
    const headers: Record<string, string> = {};
    await expect(guard.canActivate(context("auth", "1.1.1.1", headers))).rejects.toMatchObject({
      status: 429,
    });
    expect(Number(headers["retry-after"])).toBeGreaterThan(0);
    await expect(guard.canActivate(context("auth", "2.2.2.2"))).resolves.toBe(true);
    await expect(guard.canActivate(context(undefined, "1.1.1.1"))).resolves.toBe(true);
  });

  it("fails open when the counter store is down", async () => {
    const broken: CounterStore = { incrWithExpiry: () => Promise.reject(new Error("redis down")) };
    const guard = new RateLimitGuard(new Reflector(), config, broken);
    await expect(guard.canActivate(context("auth", "1.1.1.1"))).resolves.toBe(true);
  });
});

describe("redis counter store", () => {
  it("counts per key and sets an expiry once", async () => {
    const store = new RedisCounterStore(loadConfig().REDIS_URL);
    const key = `ordershield-test:rl:test:${Date.now()}`;
    expect(await store.incrWithExpiry(key, 5000)).toBe(1);
    expect(await store.incrWithExpiry(key, 5000)).toBe(2);
    await store.onApplicationShutdown();
  });
});
