import type { INestApplication } from "@nestjs/common";
import { createPrismaClient, type PrismaClient } from "@ordershield/db";
import { createHash, randomBytes } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestApp } from "./support/app";
import { orderPayload, postOrder, webhookBrand } from "./support/orders";

describe("public verification link", () => {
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

  /** An order awaiting the customer, with a verification whose link token we know. */
  async function awaiting(
    opts: { requiresAddressFix?: boolean; noPrepaidOffer?: boolean; expired?: boolean } = {},
  ) {
    const b = await webhookBrand(app, "public");
    const { body } = await postOrder(app, b, orderPayload()).expect(201);
    await prisma.order.update({
      where: { id: body.orderId },
      data: { status: "AWAITING_CUSTOMER" },
    });
    const action = await prisma.orderAction.create({
      data: {
        brandId: b.brandId,
        orderId: body.orderId,
        type: "REQUIRE_VERIFICATION",
        status: "IN_PROGRESS",
      },
    });
    await prisma.orderAction.create({
      data: {
        brandId: b.brandId,
        orderId: body.orderId,
        type: "OFFER_PREPAID",
        status: "IN_PROGRESS",
      },
    });
    const token = randomBytes(32).toString("base64url");
    await prisma.verification.create({
      data: {
        brandId: b.brandId,
        orderId: body.orderId,
        actionId: action.id,
        channel: "WHATSAPP",
        status: "SENT",
        tokenHash: createHash("sha256").update(token).digest("hex"),
        requiresAddressFix: opts.requiresAddressFix ?? false,
        prepaidDiscountPaise: opts.noPrepaidOffer ? null : 6_500,
        expiresAt: new Date(Date.now() + (opts.expired ? -1 : 1) * 3_600_000),
      },
    });
    return { b, orderId: body.orderId as string, token, http: () => request(app.getHttpServer()) };
  }

  it("shows the order without exposing internal ids or the phone number", async () => {
    const { token, http } = await awaiting();
    const res = await http().get(`/public/verifications/${token}`).expect(200);
    expect(res.body).toMatchObject({
      status: "OPEN",
      orderNumber: "#1001",
      amountPaise: 129_900,
      prepaidDiscountPaise: 6_500,
      address: { city: "Pune", pincode: "411001" },
    });
    const text = JSON.stringify(res.body);
    expect(text).not.toMatch(/brandId|orderId|\+91/);
  });

  it("unknown and malformed tokens are 404", async () => {
    const server = app.getHttpServer();
    await request(server)
      .get(`/public/verifications/${randomBytes(32).toString("base64url")}`)
      .expect(404);
    await request(server).get("/public/verifications/x").expect(404);
  });

  it("confirm: order CONFIRMED, verification closed, prepaid offer marked not taken; second answer 409", async () => {
    const { token, orderId, http } = await awaiting();
    const res = await http().post(`/public/verifications/${token}/confirm`).expect(200);
    expect(res.body.status).toBe("CONFIRMED");
    const order = await prisma.order.findUniqueOrThrow({
      where: { id: orderId },
      include: { actions: true, events: true },
    });
    expect(order.status).toBe("CONFIRMED");
    expect(order.actions.find((a) => a.type === "REQUIRE_VERIFICATION")?.status).toBe("COMPLETED");
    expect(order.actions.find((a) => a.type === "OFFER_PREPAID")?.status).toBe("SKIPPED");
    expect(order.events.find((e) => e.type === "verification.confirmed")?.actorType).toBe(
      "CUSTOMER",
    );
    await http().post(`/public/verifications/${token}/cancel`).send({}).expect(409);
  });

  it("cancel: order CANCELLED with the reason recorded", async () => {
    const { token, orderId, http } = await awaiting();
    await http()
      .post(`/public/verifications/${token}/cancel`)
      .send({ reason: "Ordered by mistake" })
      .expect(200);
    const order = await prisma.order.findUniqueOrThrow({
      where: { id: orderId },
      include: { events: true },
    });
    expect(order.status).toBe("CANCELLED");
    expect(order.events.find((e) => e.type === "verification.cancelled")?.payload).toMatchObject({
      reason: "Ordered by mistake",
    });
  });

  it("address fix required: confirm is refused until the address is updated; old address kept", async () => {
    const { token, orderId, http } = await awaiting({
      requiresAddressFix: true,
      noPrepaidOffer: true,
    });
    const before = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
    await http().post(`/public/verifications/${token}/confirm`).expect(409);
    await http()
      .post(`/public/verifications/${token}/address`)
      .send({ line1: "", city: "Pune", state: "Maharashtra", pincode: "411001" })
      .expect(400);
    const res = await http()
      .post(`/public/verifications/${token}/address`)
      .send({
        line1: "Flat 7, Green Valley Apartments",
        line2: "Baner Road",
        landmark: "opposite HDFC Bank",
        city: "Pune",
        state: "Maharashtra",
        pincode: "411045",
      })
      .expect(200);
    expect(res.body.status).toBe("ADDRESS_UPDATED");
    const after = await prisma.order.findUniqueOrThrow({
      where: { id: orderId },
      include: { shippingAddress: true },
    });
    expect(after.status).toBe("CONFIRMED");
    expect(after.shippingAddress.pincode).toBe("411045");
    expect(
      await prisma.address.findUnique({ where: { id: before.shippingAddressId } }),
    ).not.toBeNull();
  });

  it("an expired link cannot be answered", async () => {
    const { token, http } = await awaiting({ expired: true });
    expect((await http().get(`/public/verifications/${token}`).expect(200)).body.status).toBe(
      "EXPIRED",
    );
    await http().post(`/public/verifications/${token}/confirm`).expect(410);
  });
});
