import { describe, expect, it } from "vitest";
import { pingApi } from "./ping";

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("pingApi", () => {
  it("calls /health and returns the parsed body", async () => {
    let calledUrl = "";
    const fakeFetch = (async (url: URL) => {
      calledUrl = url.toString();
      return jsonResponse({
        status: "ok",
        service: "api",
        version: "0.0.0",
        timestamp: new Date().toISOString(),
        checks: { database: "up" },
      });
    }) as unknown as typeof fetch;

    const health = await pingApi("http://api:4000", fakeFetch);
    expect(calledUrl).toBe("http://api:4000/health");
    expect(health.status).toBe("ok");
  });

  it("throws on a non-2xx response", async () => {
    const fakeFetch = (async () => jsonResponse({}, 503)) as unknown as typeof fetch;
    await expect(pingApi("http://api:4000", fakeFetch)).rejects.toThrow("HTTP 503");
  });
});
