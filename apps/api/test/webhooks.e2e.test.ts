import type { INestApplication } from "@nestjs/common";
import type { PrismaClient } from "@ordershield/db";
import { signWebhook } from "@ordershield/shared/node";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestApp } from "./support/app";
import { systemClient } from "./support/factories";
import { orderPayload, postOrder, webhookBrand } from "./support/orders";

describe("store webhooks: order ingestion", () => {
  let app: INestApplication;
  let prisma: PrismaClient;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = systemClient();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  it("stores the webhook secret encrypted and shows it only at creation", async () => {
    const b = await webhookBrand(app, "secret");
    expect(b.secret).toMatch(/^whsec_/);
    const row = await prisma.store.findUniqueOrThrow({ where: { id: b.storeId } });
    expect(row.webhookSecretEnc).not.toContain(b.secret);
    const list = await b.agent.get("/stores").expect(200);
    expect(JSON.stringify(list.body)).not.toContain("whsec_");
  });

  it("ingests an order: customer, address, items, event, normalized phone", async () => {
    const b = await webhookBrand(app, "ingest");
    const payload = orderPayload({ customer: { phone: "098765 43210", name: "Ravi" } });
    const res = await postOrder(app, b, payload).expect(201);
    expect(res.body).toMatchObject({ duplicate: false });

    const order = await prisma.order.findUniqueOrThrow({
      where: { id: res.body.orderId },
      include: { customer: true, shippingAddress: true, items: true, events: true },
    });
    expect(order.brandId).toBe(b.brandId);
    expect(order.status).toBe("RECEIVED");
    expect(order.customer.phoneE164).toBe("+919876543210");
    expect(order.shippingAddress.landmark).toBe("near hanuman mandir");
    expect(order.items).toHaveLength(1);
    expect(order.events.map((e) => e.type)).toEqual(["order.received"]);
    expect(order.events[0]?.actorType).toBe("API_KEY");
  });

  it("is idempotent on redelivery, including concurrent redelivery", async () => {
    const b = await webhookBrand(app, "idem");
    const payload = orderPayload();
    const results = await Promise.all([1, 2, 3, 4].map(() => postOrder(app, b, payload)));
    const ids = new Set(results.map((r) => r.body.orderId));
    expect(ids.size).toBe(1);
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(results.filter((r) => r.status === 200).every((r) => r.body.duplicate)).toBe(true);
    const count = await prisma.order.count({
      where: { brandId: b.brandId, externalId: payload.externalId },
    });
    expect(count).toBe(1);
  });

  it("reuses the customer for repeat orders from the same phone", async () => {
    const b = await webhookBrand(app, "repeat");
    const first = orderPayload();
    await postOrder(app, b, first).expect(201);
    await postOrder(app, b, orderPayload({ customer: first.customer })).expect(201);
    const customers = await prisma.customer.count({ where: { brandId: b.brandId } });
    expect(customers).toBe(1);
  });

  it("rejects bad signatures, stale timestamps, missing store and wrong brand's store", async () => {
    const a = await webhookBrand(app, "sig-a");
    const other = await webhookBrand(app, "sig-b");
    const payload = orderPayload();
    const raw = JSON.stringify(payload);

    await postOrder(app, a, payload, { signature: signWebhook("whsec_wrong", raw) }).expect(401);
    const stale = signWebhook(a.secret, raw, Math.floor(Date.now() / 1000) - 3600);
    await postOrder(app, a, payload, { signature: stale }).expect(401);
    await postOrder(app, a, payload, { storeId: "not-a-uuid" }).expect(400);
    // Brand A's key naming brand B's store: the store is invisible to A.
    await postOrder(app, a, payload, {
      storeId: other.storeId,
      signature: signWebhook(other.secret, raw),
    }).expect(401);
    await postOrder(app, a, payload, { apiKey: "osk_bad" }).expect(401);
    expect(await prisma.order.count({ where: { externalId: payload.externalId } })).toBe(0);
  });

  it("validates the payload after the signature", async () => {
    const b = await webhookBrand(app, "validate");
    const res = await postOrder(app, b, orderPayload({ customer: { phone: "12345" } })).expect(400);
    expect(JSON.stringify(res.body)).toContain("customer.phone");
    await postOrder(app, b, { ...orderPayload(), items: [] }).expect(400);
  });

  it("refuses a disabled store and accepts again after re-enabling; rotation kills the old secret", async () => {
    const b = await webhookBrand(app, "disable");
    await b.agent.patch(`/stores/${b.storeId}`).send({ isActive: false }).expect(200);
    await postOrder(app, b, orderPayload()).expect(403);
    await b.agent.patch(`/stores/${b.storeId}`).send({ isActive: true }).expect(200);
    await postOrder(app, b, orderPayload()).expect(201);

    const rotated = await b.agent.post(`/stores/${b.storeId}/rotate-secret`).expect(201);
    await postOrder(app, b, orderPayload()).expect(401);
    await postOrder(app, { ...b, secret: rotated.body.webhookSecret }, orderPayload()).expect(201);
  });

  it("lists and shows orders only to their own brand", async () => {
    const a = await webhookBrand(app, "list-a");
    const b = await webhookBrand(app, "list-b");
    const { body } = await postOrder(app, a, orderPayload({ orderNumber: "#A-77" })).expect(201);
    await postOrder(app, b, orderPayload()).expect(201);

    const list = await a.agent.get("/orders").expect(200);
    expect(list.body.items).toHaveLength(1);
    expect(list.body.items[0]).toMatchObject({
      id: body.orderId,
      orderNumber: "#A-77",
      city: "Pune",
    });
    const search = await a.agent.get("/orders?q=A-77").expect(200);
    expect(search.body.items).toHaveLength(1);
    const byName = await a.agent.get("/orders?q=asha").expect(200);
    expect(byName.body.items).toHaveLength(1);

    const detail = await a.agent.get(`/orders/${body.orderId}`).expect(200);
    expect(detail.body.items).toHaveLength(1);
    expect(JSON.stringify(detail.body)).not.toContain("tokenHash");
    await b.agent.get(`/orders/${body.orderId}`).expect(404);
  });

  it("paginates with a cursor", async () => {
    const b = await webhookBrand(app, "page");
    for (let i = 0; i < 3; i++) await postOrder(app, b, orderPayload()).expect(201);
    const p1 = await b.agent.get("/orders?limit=2").expect(200);
    expect(p1.body.items).toHaveLength(2);
    expect(p1.body.nextCursor).toBeTruthy();
    const p2 = await b.agent.get(`/orders?limit=2&cursor=${p1.body.nextCursor}`).expect(200);
    expect(p2.body.items).toHaveLength(1);
    expect(p2.body.nextCursor).toBeNull();
  });
});
