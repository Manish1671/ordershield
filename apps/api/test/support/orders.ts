import type { INestApplication } from "@nestjs/common";
import type { OrderWebhookPayload } from "@ordershield/shared";
import { SIGNATURE_HEADER, STORE_HEADER, signWebhook } from "@ordershield/shared/node";
import request from "supertest";
import type TestAgent from "supertest/lib/agent";
import { signupAgent } from "./app";
import { uniq } from "./factories";

/** A signed-up brand with a store and an API key, ready to post webhooks. */
export async function webhookBrand(app: INestApplication, label = "hooks") {
  const owner = await signupAgent(app, label);
  const store = await owner.agent
    .post("/stores")
    .send({ name: "Main store", platform: "SIMULATOR" })
    .expect(201);
  const key = await owner.agent.post("/api-keys").send({ name: "webhooks" }).expect(201);
  return {
    ...owner,
    storeId: store.body.id as string,
    secret: store.body.webhookSecret as string,
    apiKey: key.body.key as string,
  };
}

let phoneCounter = 0;
/** A distinct synthetic mobile number per call. */
export function syntheticPhone(): string {
  phoneCounter += 1;
  return `9${String(Date.now() % 1e5).padStart(5, "0")}${String(phoneCounter).padStart(4, "0")}`;
}

export function orderPayload(overrides: Partial<OrderWebhookPayload> = {}): OrderWebhookPayload {
  return {
    externalId: `SIM-${uniq()}`,
    orderNumber: "#1001",
    placedAt: new Date().toISOString(),
    paymentMethod: "COD",
    amountPaise: 129_900,
    customer: { phone: `+91 ${syntheticPhone()}`, name: "Asha Verma", email: "asha@example.test" },
    shippingAddress: {
      name: "Asha Verma",
      line1: "Flat 302, Shanti Residency, 14 MG Road",
      landmark: "near hanuman mandir",
      city: "Pune",
      state: "Maharashtra",
      pincode: "411001",
    },
    items: [
      { sku: "KRT-M-BLU", name: "Cotton kurta (synthetic)", quantity: 1, unitPricePaise: 129_900 },
    ],
    ...overrides,
  };
}

/** Posts a payload with a valid API key and signature (overridable for negative tests). */
export function postOrder(
  app: INestApplication,
  b: { storeId: string; secret: string; apiKey: string },
  payload: unknown,
  opts: { signature?: string; storeId?: string; apiKey?: string; path?: string } = {},
): request.Test {
  const raw = JSON.stringify(payload);
  return (request(app.getHttpServer()) as unknown as TestAgent)
    .post(opts.path ?? "/webhooks/orders")
    .set("content-type", "application/json")
    .set("x-api-key", opts.apiKey ?? b.apiKey)
    .set(STORE_HEADER, opts.storeId ?? b.storeId)
    .set(SIGNATURE_HEADER, opts.signature ?? signWebhook(b.secret, raw))
    .send(raw);
}

/** Signed POST to the outcome webhook. */
export function postOutcome(
  app: INestApplication,
  b: { storeId: string; secret: string; apiKey: string },
  payload: unknown,
): request.Test {
  return postOrder(app, b, payload, { path: "/webhooks/outcomes" });
}
