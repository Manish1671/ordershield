import type { INestApplication } from "@nestjs/common";
import { createPrismaClient, type PrismaClient } from "@ordershield/db";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestApp } from "./support/app";
import { orderPayload, postOrder, postOutcome, webhookBrand } from "./support/orders";

describe("delivery outcomes", () => {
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

  async function shipped(status: "APPROVED" | "CONFIRMED" | "AWAITING_CUSTOMER" = "APPROVED") {
    const b = await webhookBrand(app, "outcomes");
    const payload = orderPayload();
    const { body } = await postOrder(app, b, payload).expect(201);
    await prisma.order.update({ where: { id: body.orderId }, data: { status } });
    return { ...b, orderId: body.orderId as string, externalId: payload.externalId };
  }

  it("webhook records an outcome once, redelivery is a no-op, a change is a correction", async () => {
    const b = await shipped();
    const first = await postOutcome(app, b, {
      externalId: b.externalId,
      status: "RTO",
      reason: "Customer refused",
    }).expect(200);
    expect(first.body).toEqual({ orderId: b.orderId, status: "RTO", changed: true });
    await postOutcome(app, b, { externalId: b.externalId, status: "RTO" })
      .expect(200)
      .expect((res) => expect(res.body.changed).toBe(false));
    await postOutcome(app, b, { externalId: b.externalId, status: "DELIVERED" }).expect(200);

    const order = await prisma.order.findUniqueOrThrow({
      where: { id: b.orderId },
      include: { outcome: true, events: { orderBy: { createdAt: "asc" } } },
    });
    expect(order.outcome).toMatchObject({ status: "DELIVERED", source: "integration" });
    expect(order.events.filter((e) => e.type.startsWith("outcome.")).map((e) => e.type)).toEqual([
      "outcome.recorded",
      "outcome.corrected",
    ]);
  });

  it("only shipped orders take an outcome; unknown or other-store ids are 404", async () => {
    const waiting = await shipped("AWAITING_CUSTOMER");
    await postOutcome(app, waiting, { externalId: waiting.externalId, status: "DELIVERED" }).expect(
      409,
    );
    const other = await shipped();
    await postOutcome(app, other, { externalId: waiting.externalId, status: "DELIVERED" }).expect(
      404,
    );
    await postOutcome(app, other, { externalId: "nope", status: "RTO" }).expect(404);
    await postOutcome(app, other, { externalId: other.externalId, status: "CANCELLED" }).expect(
      400,
    );
  });

  it("ready-to-ship lists shipped orders without an outcome", async () => {
    const b = await shipped("CONFIRMED");
    const list = () =>
      request(app.getHttpServer())
        .get("/integrations/orders/ready-to-ship")
        .set("x-api-key", b.apiKey)
        .expect(200);
    expect((await list()).body.items).toEqual([
      expect.objectContaining({
        id: b.orderId,
        externalId: b.externalId,
        status: "CONFIRMED",
        addressUpdated: false,
      }),
    ]);
    await postOutcome(app, b, { externalId: b.externalId, status: "DELIVERED" }).expect(200);
    expect((await list()).body.items).toEqual([]);
  });

  it("merchants record outcomes from the dashboard", async () => {
    const b = await shipped();
    await b.agent
      .put(`/orders/${b.orderId}/outcome`)
      .send({ status: "RTO", reason: "Address not found" })
      .expect(200);
    const detail = await b.agent.get(`/orders/${b.orderId}`).expect(200);
    expect(detail.body.outcome).toMatchObject({
      status: "RTO",
      source: "merchant",
      reason: "Address not found",
    });
    expect(detail.body.events.at(-1)).toMatchObject({
      type: "outcome.recorded",
      actorType: "USER",
      actorId: b.userId,
    });
  });
});
