import { createHmac } from "node:crypto";
import { OrderWebhookPayloadSchema } from "@ordershield/shared";
import { SIGNATURE_HEADER, STORE_HEADER, verifyWebhookSignature } from "@ordershield/shared/node";
import { expect, it, vi } from "vitest";
import { webhookExample } from "./webhook-example";

it("sends a valid, correctly signed order", async () => {
  const code = webhookExample("https://api.example.test").replace(/^import .*$/m, "");
  const fetchMock = vi.fn();
  const env = {
    ORDERSHIELD_API_KEY: "key",
    ORDERSHIELD_STORE_ID: "store",
    ORDERSHIELD_SECRET: "secret",
  };
  // Runs the exact text shown to merchants, with a stand-in for the network.
  const run = new Function("createHmac", "process", "fetch", `return (async () => {${code}})()`);
  await run(createHmac, { env }, fetchMock);

  const [url, init] = fetchMock.mock.calls[0] as [
    string,
    { headers: Record<string, string>; body: string },
  ];
  expect(url).toBe("https://api.example.test/webhooks/orders");
  expect(init.headers).toMatchObject({ "x-api-key": "key", [STORE_HEADER]: "store" });
  expect(verifyWebhookSignature("secret", init.body, init.headers[SIGNATURE_HEADER])).toBe("ok");
  expect(OrderWebhookPayloadSchema.safeParse(JSON.parse(init.body)).success).toBe(true);
});
