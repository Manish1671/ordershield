import type { INestApplication } from "@nestjs/common";
import { DEFAULT_RULES } from "@ordershield/shared";
import { createPrismaClient, type PrismaClient } from "@ordershield/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestApp, signupAgent } from "./support/app";
import { orderPayload, postOrder, webhookBrand } from "./support/orders";

describe("rules and settings", () => {
  let app: INestApplication;
  let prisma: PrismaClient;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = createPrismaClient(process.env.DATABASE_URL as string);
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  it("a new brand starts with the default rules", async () => {
    const { agent } = await signupAgent(app, "rules-default");
    const res = await agent.get("/rules").expect(200);
    expect(res.body.map((r: { name: string }) => r.name)).toEqual(
      [...DEFAULT_RULES].sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0)).map((r) => r.name),
    );
  });

  it("creates, updates, validates and deletes rules; other brands cannot see them", async () => {
    const a = await signupAgent(app, "rules-a");
    const b = await signupAgent(app, "rules-b");
    const created = await a.agent
      .post("/rules")
      .send({
        name: "Bihar COD over ₹3k: verify",
        priority: 50,
        conditions: {
          all: [
            { field: "address.state", op: "eq", value: "Bihar" },
            { field: "order.amountRupees", op: "gt", value: 3000 },
          ],
        },
        actions: [{ type: "REQUIRE_VERIFICATION", channel: "SMS" }],
      })
      .expect(201);
    const id = created.body.id as string;
    await a.agent.patch(`/rules/${id}`).send({ enabled: false }).expect(200);
    expect((await a.agent.get(`/rules/${id}`).expect(200)).body.enabled).toBe(false);

    await a.agent
      .post("/rules")
      .send({
        name: "bad",
        conditions: { field: "risk.band", op: "gt", value: 1 },
        actions: [{ type: "FLAG" }],
      })
      .expect(400);

    await b.agent.get(`/rules/${id}`).expect(404);
    await b.agent.delete(`/rules/${id}`).expect(404);
    await a.agent.delete(`/rules/${id}`).expect(204);
    await a.agent.get(`/rules/${id}`).expect(404);
  });

  it("dry-runs rules against a scored order", async () => {
    const b = await webhookBrand(app, "rules-test");
    const { body } = await postOrder(app, b, orderPayload({ amountPaise: 400_000 })).expect(201);
    await b.agent.post("/rules/test").send({ orderId: body.orderId }).expect(400); // not scored yet

    await prisma.riskAssessment.create({
      data: {
        brandId: b.brandId,
        orderId: body.orderId,
        score: 80,
        band: "HIGH",
        reasons: [{ code: "COD", message: "COD", weight: 15 }],
        features: { address_quality: 90 },
        modelVersion: "test",
      },
    });
    const res = await b.agent.post("/rules/test").send({ orderId: body.orderId }).expect(200);
    expect(res.body.facts["order.amountRupees"]).toBe(4000);
    expect(res.body.evaluation.decision).toBe("AWAIT_CUSTOMER");

    const draft = await b.agent
      .post("/rules/test")
      .send({
        orderId: body.orderId,
        draft: {
          conditions: { field: "risk.score", op: "gte", value: 90 },
          actions: [{ type: "HOLD" }],
        },
      })
      .expect(200);
    expect(draft.body.evaluation.decision).toBe("APPROVE");
  });

  it("reads and updates brand settings with defaults", async () => {
    const { agent } = await signupAgent(app, "settings");
    const res = await agent.get("/settings").expect(200);
    expect(res.body).toMatchObject({
      verificationChannel: "WHATSAPP",
      expiryHours: 24,
      rtoCostRupees: null,
    });
    const updated = await agent
      .patch("/settings")
      .send({ expiryHours: 12, rtoCostRupees: 180 })
      .expect(200);
    expect(updated.body).toMatchObject({ expiryHours: 12, rtoCostRupees: 180, onExpiry: "HOLD" });
    await agent.patch("/settings").send({ expiryHours: 0 }).expect(400);
  });
});
