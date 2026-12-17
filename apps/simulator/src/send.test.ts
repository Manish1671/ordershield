import { verifyWebhookSignature } from "@ordershield/shared/node";
import { describe, expect, it } from "vitest";
import { sendOrders } from "./send";

const config = {
  apiUrl: "http://api:4000",
  apiKey: "osk_x",
  storeId: "s-1",
  webhookSecret: "whsec_t",
};

describe("sendOrders", () => {
  it("signs every request and counts created, duplicate and failed", async () => {
    let calls = 0;
    const fakeFetch = (async (url: URL, init: RequestInit) => {
      calls++;
      const headers = init.headers as Record<string, string>;
      expect(url.toString()).toBe("http://api:4000/webhooks/orders");
      expect(headers["x-api-key"]).toBe("osk_x");
      expect(headers["x-ordershield-store"]).toBe("s-1");
      expect(
        verifyWebhookSignature("whsec_t", init.body as string, headers["x-ordershield-signature"]),
      ).toBe("ok");
      if (calls === 2) return new Response("nope", { status: 500 });
      return new Response(JSON.stringify({ orderId: "o", duplicate: calls === 3 }), {
        status: 201,
      });
    }) as unknown as typeof fetch;

    const summary = await sendOrders(
      config,
      { count: 4, from: 0, seed: 1, rate: 0, concurrency: 1, codShare: 0.6, startAt: new Date() },
      () => undefined,
      fakeFetch,
    );
    expect(summary).toMatchObject({ sent: 4, created: 2, duplicates: 1, failed: 1 });
  });
});
