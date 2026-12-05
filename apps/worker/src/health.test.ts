import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { HealthResponseSchema } from "@ordershield/shared";
import { afterEach, describe, expect, it } from "vitest";
import { createHealthServer } from "./health";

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
