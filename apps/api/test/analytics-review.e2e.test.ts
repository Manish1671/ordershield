import type { INestApplication } from "@nestjs/common";
import { createPrismaClient, type PrismaClient } from "@ordershield/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestApp, signupAgent } from "./support/app";
import { orderPayload, postOrder, webhookBrand } from "./support/orders";

describe("analytics and merchant review", () => {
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

  async function seeded() {
    const b = await webhookBrand(app, "analytics");
    const ids: string[] = [];
    const specs = [
      { band: "HIGH", score: 80, pay: "COD", status: "CANCELLED", pin: "800001", state: "Bihar" },
      { band: "MEDIUM", score: 50, pay: "COD", status: "CONFIRMED", pin: "800002", state: "Bihar" },
      {
        band: "LOW",
        score: 10,
        pay: "PREPAID",
        status: "APPROVED",
        pin: "560001",
        state: "Karnataka",
      },
      { band: "LOW", score: 12, pay: "COD", status: "APPROVED", pin: "560002", state: "Karnataka" },
    ] as const;
    for (const s of specs) {
      const { body } = await postOrder(
        app,
        b,
        orderPayload({
          paymentMethod: s.pay,
          amountPaise: 100_000,
          shippingAddress: {
            name: "Test (synthetic)",
            line1: "Flat 1, Test Apartments",
            line2: "Main Road",
            city: "Somewhere",
            state: s.state,
            pincode: s.pin,
          },
        }),
      ).expect(201);
      await prisma.order.update({
        where: { id: body.orderId },
        data: { riskBand: s.band, riskScore: s.score, status: s.status },
      });
      ids.push(body.orderId as string);
    }
    await prisma.outcome.create({
      data: {
        brandId: b.brandId,
        orderId: ids[1] as string,
        status: "RTO",
        source: "test",
        occurredAt: new Date(),
      },
    });
    await prisma.outcome.create({
      data: {
        brandId: b.brandId,
        orderId: ids[3] as string,
        status: "DELIVERED",
        source: "test",
        occurredAt: new Date(),
      },
    });
    return { ...b, ids };
  }

  it("overview counts what is stored; savings need the brand's own RTO cost", async () => {
    const b = await seeded();
    const res = await b.agent.get("/analytics/overview?days=7").expect(200);
    expect(res.body.orders).toMatchObject({ total: 4, cod: 3, prepaid: 1, amountPaise: 400_000 });
    expect(res.body.riskBands).toEqual({ LOW: 2, MEDIUM: 1, HIGH: 1, UNSCORED: 0 });
    expect(res.body.outcomes).toMatchObject({
      delivered: 1,
      rto: 1,
      rtoRate: 0.5,
      codRtoRate: 0.5,
    });
    expect(res.body.savings).toMatchObject({
      rtoCostRupees: null,
      riskyCancelledBeforeShip: 1,
      estimatedPaise: null,
    });
    expect(res.body.verification.responseRate).toBeNull();
    expect(res.body.daily.reduce((n: number, d: { total: number }) => n + d.total, 0)).toBe(4);

    // Every order appears in exactly one route: band, what was done, where it is now.
    expect(res.body.flow).toHaveLength(4);
    expect(res.body.flow).toEqual(
      expect.arrayContaining([
        { band: "HIGH", step: "CLEARED", result: "CANCELLED", orders: 1 },
        { band: "MEDIUM", step: "CLEARED", result: "RTO", orders: 1 },
        { band: "LOW", step: "CLEARED", result: "OPEN", orders: 1 },
        { band: "LOW", step: "CLEARED", result: "DELIVERED", orders: 1 },
      ]),
    );

    await b.agent.patch("/settings").send({ rtoCostRupees: 180 }).expect(200);
    const after = await b.agent.get("/analytics/overview?days=7").expect(200);
    expect(after.body.savings.estimatedPaise).toBe(18_000);
  });

  it("lists the orders going to one state", async () => {
    const b = await seeded();
    const { body } = await b.agent.get("/orders?state=Bihar").expect(200);
    expect(body.items.map((o: { id: string }) => o.id).sort()).toEqual(b.ids.slice(0, 2).sort());
  });

  it("pincode regions group by the first three PIN digits", async () => {
    const b = await seeded();
    const res = await b.agent.get("/analytics/pincodes?days=30").expect(200);
    const bihar = res.body.regions.find((r: { prefix: string }) => r.prefix === "800");
    expect(bihar).toMatchObject({
      state: "Bihar",
      orders: 2,
      cod: 2,
      highRisk: 1,
      avgScore: 65,
      rto: 1,
      rtoRate: 1,
    });
    const other = await signupAgent(app, "analytics-other");
    const empty = await other.agent.get("/analytics/pincodes").expect(200);
    expect(empty.body.regions).toEqual([]);
  });

  it("merchant approves an order on hold; cancelled orders cannot be reviewed", async () => {
    const b = await seeded();
    const id = b.ids[2] as string;
    await prisma.order.update({ where: { id }, data: { status: "ON_HOLD" } });
    await prisma.orderAction.create({
      data: { brandId: b.brandId, orderId: id, type: "HOLD", status: "IN_PROGRESS" },
    });
    const res = await b.agent
      .post(`/orders/${id}/review`)
      .send({ decision: "APPROVE", note: "Called the customer" })
      .expect(200);
    expect(res.body.status).toBe("CONFIRMED");
    expect(res.body.actions[0].status).toBe("COMPLETED");
    expect(res.body.events.at(-1)).toMatchObject({
      type: "merchant.approved",
      actorType: "USER",
      actorId: b.userId,
    });
    await b.agent.post(`/orders/${b.ids[0]}/review`).send({ decision: "APPROVE" }).expect(409);
    const other = await signupAgent(app, "review-other");
    await other.agent.post(`/orders/${id}/review`).send({ decision: "CANCEL" }).expect(404);
  });
});
