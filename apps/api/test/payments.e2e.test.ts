import type { INestApplication } from "@nestjs/common";
import { createPrismaClient, type PrismaClient } from "@ordershield/db";
import { createHash, randomBytes } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { MockPaymentProvider } from "../src/payments/payment-provider";
import { PAYMENT_PROVIDER } from "../src/payments/payment-provider";
import { PaymentsService } from "../src/payments/payments.service";
import { createTestApp } from "./support/app";
import { orderPayload, postOrder, webhookBrand } from "./support/orders";

describe("COD -> prepaid payments (mock provider)", () => {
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

  async function offer(
    opts: {
      discount?: number | null;
      paymentMethod?: "COD" | "PREPAID";
      addressFix?: boolean;
    } = {},
  ) {
    const b = await webhookBrand(app, "pay");
    const { body } = await postOrder(
      app,
      b,
      orderPayload({ amountPaise: 200_000, paymentMethod: opts.paymentMethod ?? "COD" }),
    ).expect(201);
    await prisma.order.update({
      where: { id: body.orderId },
      data: { status: "AWAITING_CUSTOMER" },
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
        channel: "SMS",
        status: "SENT",
        tokenHash: createHash("sha256").update(token).digest("hex"),
        prepaidDiscountPaise: opts.discount === undefined ? 10_000 : opts.discount,
        requiresAddressFix: opts.addressFix ?? false,
        expiresAt: new Date(Date.now() + 3_600_000),
      },
    });
    const base = `/public/verifications/${token}/pay`;
    return {
      orderId: body.orderId as string,
      token,
      base,
      http: () => request(app.getHttpServer()),
    };
  }

  it("charges order total minus the discount and reuses the provider order on retry", async () => {
    const { base, http, orderId } = await offer();
    const first = await http().post(base).expect(200);
    expect(first.body).toMatchObject({
      provider: "mock",
      keyId: null,
      amountPaise: 190_000,
      discountPaise: 10_000,
      currency: "INR",
    });
    const second = await http().post(base).expect(200);
    expect(second.body.providerOrderId).toBe(first.body.providerOrderId);
    expect(await prisma.payment.count({ where: { orderId } })).toBe(1);
  });

  it("a successful payment converts the order to prepaid and confirms it", async () => {
    const { base, http, orderId, token } = await offer();
    const { body: intent } = await http().post(base).expect(200);
    const res = await http()
      .post(`${base}/mock`)
      .send({ providerOrderId: intent.providerOrderId, outcome: "success" })
      .expect(200);
    expect(res.body).toMatchObject({ status: "PAID", paidPaise: 190_000 });

    const order = await prisma.order.findUniqueOrThrow({
      where: { id: orderId },
      include: { payments: true, actions: true, events: true, verifications: true },
    });
    expect(order).toMatchObject({ paymentMethod: "PREPAID", status: "CONFIRMED" });
    expect(order.payments[0]).toMatchObject({ status: "PAID", amountPaise: 190_000 });
    expect(order.actions[0]?.status).toBe("COMPLETED");
    expect(order.verifications[0]?.status).toBe("CONFIRMED");
    expect(order.events.map((e) => e.type)).toEqual(
      expect.arrayContaining(["payment.started", "payment.captured"]),
    );
    expect((await http().get(`/public/verifications/${token}`).expect(200)).body.status).toBe(
      "PAID",
    );
  });

  it("marking paid is idempotent (checkout and webhook racing)", async () => {
    const { base, http, orderId } = await offer();
    const { body: intent } = await http().post(base).expect(200);
    const payments = app.get(PaymentsService);
    const results = await Promise.all([
      payments.markPaid(intent.providerOrderId, "pay_1", "checkout"),
      payments.markPaid(intent.providerOrderId, "pay_1", "webhook"),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
    const captured = await prisma.orderEvent.count({
      where: { orderId, type: "payment.captured" },
    });
    expect(captured).toBe(1);
  });

  it("rejects a forged checkout signature", async () => {
    const { base, http } = await offer();
    const { body: intent } = await http().post(base).expect(200);
    await http()
      .post(`${base}/confirm`)
      .send({
        providerOrderId: intent.providerOrderId,
        providerPaymentId: "pay_x",
        signature: "a".repeat(64),
      })
      .expect(400);
    const provider = app.get<MockPaymentProvider>(PAYMENT_PROVIDER);
    await http()
      .post(`${base}/confirm`)
      .send({
        providerOrderId: intent.providerOrderId,
        providerPaymentId: "pay_x",
        signature: provider.sign(intent.providerOrderId, "pay_x"),
      })
      .expect(200);
  });

  it("a failed payment leaves the order awaiting the customer (they can still confirm COD)", async () => {
    const { base, http, orderId, token } = await offer();
    const { body: intent } = await http().post(base).expect(200);
    await http()
      .post(`${base}/mock`)
      .send({ providerOrderId: intent.providerOrderId, outcome: "failure" })
      .expect(200);
    const order = await prisma.order.findUniqueOrThrow({
      where: { id: orderId },
      include: { payments: true },
    });
    expect(order.status).toBe("AWAITING_CUSTOMER");
    expect(order.payments[0]?.status).toBe("FAILED");
    await http().post(`/public/verifications/${token}/confirm`).expect(200);
  });

  it("no offer, or another token's payment, is refused", async () => {
    const none = await offer({ discount: null });
    await none.http().post(none.base).expect(400);
    const a = await offer();
    const b = await offer();
    const { body: intent } = await a.http().post(a.base).expect(200);
    await b
      .http()
      .post(`${b.base}/mock`)
      .send({ providerOrderId: intent.providerOrderId, outcome: "success" })
      .expect(404);
  });

  it("with an address fix pending, saving the address keeps the pay-online choice open", async () => {
    const { base, http, token } = await offer({ addressFix: true });
    await http().post(base).expect(409);
    const saved = await http()
      .post(`/public/verifications/${token}/address`)
      .send({
        name: "Asha Verma (synthetic)",
        line1: "Flat 402, Shanti Apartments",
        line2: "MG Road, Shivajinagar",
        city: "Pune",
        state: "Maharashtra",
        pincode: "411005",
      })
      .expect(200);
    expect(saved.body).toMatchObject({ status: "OPEN", requiresAddressFix: false });
    await http().post(base).expect(200);
  });

  it("the Razorpay webhook rejects unsigned calls", async () => {
    await request(app.getHttpServer())
      .post("/webhooks/razorpay")
      .set("content-type", "application/json")
      .send('{"event":"payment.captured"}')
      .expect(400);
  });
});
