import type { TestingModule } from "@nestjs/testing";
import { type PrismaClient, runInTenant } from "@ordershield/db";
import type { Queue } from "bullmq";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadConfig } from "../src/config";
import { OrderPipeline } from "../src/orders/order-pipeline.service";
import { ScoringService } from "../src/orders/scoring.service";
import { tokenHash, verificationToken } from "../src/verification/links";
import { VerificationService } from "../src/verification/verification.service";
import { createWorkerTestModule, FakeRiskClient, seedBrand, systemClient } from "./support";

describe("order pipeline (score -> rules -> verification)", () => {
  let prisma: PrismaClient;
  let moduleRef: TestingModule;
  let messagesQueue: Queue;
  let pipeline: OrderPipeline;
  let verifications: VerificationService;
  const risk = new FakeRiskClient();

  beforeAll(async () => {
    prisma = systemClient();
    ({ moduleRef, messagesQueue } = await createWorkerTestModule(risk));
    pipeline = moduleRef.get(OrderPipeline);
    verifications = moduleRef.get(VerificationService);
  });

  afterAll(async () => {
    await messagesQueue.obliterate({ force: true });
    await moduleRef.close();
    await prisma.$disconnect();
  });

  it("approves a low-risk order and records the assessment, risk columns and events", async () => {
    const b = await seedBrand(prisma);
    const order = await b.addOrder({ paymentMethod: "PREPAID" });
    risk.next = { score: 12, band: "LOW" };
    const result = await runInTenant(b.brand.id, () => pipeline.run(order.id, "order.received"));
    expect(result.evaluation?.decision).toBe("APPROVE");

    const saved = await prisma.order.findUniqueOrThrow({
      where: { id: order.id },
      include: { riskAssessments: true, events: true, shippingAddress: true },
    });
    expect(saved).toMatchObject({ status: "APPROVED", riskScore: 12, riskBand: "LOW" });
    expect(saved.riskAssessments).toHaveLength(1);
    expect(saved.shippingAddress.qualityScore).toBe(90);
    expect(saved.events.map((e) => e.type)).toEqual(["risk.scored", "rules.evaluated"]);
  });

  it("high-risk COD: verification with prepaid offer, first message, reminders and expiry queued", async () => {
    const b = await seedBrand(prisma);
    const order = await b.addOrder({ amountPaise: 400_000 });
    risk.next = { score: 82, band: "HIGH", reasons: [{ code: "COD", message: "COD", weight: 15 }] };
    const result = await runInTenant(b.brand.id, () => pipeline.run(order.id, "order.received"));
    expect(result.evaluation?.decision).toBe("AWAIT_CUSTOMER");
    expect(result.verificationId).toBeTruthy();

    const v = await prisma.verification.findUniqueOrThrow({
      where: { id: result.verificationId! },
    });
    // 5% of ₹4,000 = ₹200, capped at ₹150 by the default rule.
    expect(v.prepaidDiscountPaise).toBe(15_000);
    expect(v.channel).toBe("WHATSAPP");
    const token = verificationToken(loadConfig().LINK_SIGNING_SECRET, v.id);
    expect(v.tokenHash).toBe(tokenHash(token));

    const actions = await prisma.orderAction.findMany({ where: { orderId: order.id } });
    expect(actions.map((a) => [a.type, a.status]).sort()).toEqual([
      ["OFFER_PREPAID", "IN_PROGRESS"],
      ["REQUIRE_VERIFICATION", "IN_PROGRESS"],
    ]);

    const jobs = await messagesQueue.getJobs(["waiting", "delayed"]);
    const ids = jobs.map((j) => j.id).filter((id) => id?.includes(v.id));
    expect(ids.sort()).toEqual(
      [`expire-${v.id}`, `reminder-${v.id}-1`, `reminder-${v.id}-2`, `send-${v.id}`].sort(),
    );

    // The send job writes the message (dev "log" provider) with a working link.
    const messageId = await runInTenant(b.brand.id, () => verifications.send(v.id, "verification"));
    const message = await prisma.message.findUniqueOrThrow({ where: { id: messageId! } });
    expect(message).toMatchObject({ status: "SENT", provider: "log", channel: "WHATSAPP" });
    expect(message.body).toContain(`/v/${token}`);
    expect(message.body).toContain("save ₹150");
    expect((await prisma.verification.findUniqueOrThrow({ where: { id: v.id } })).status).toBe(
      "SENT",
    );

    // Rules ran once: a second run (rescoring) does not create a second verification.
    await runInTenant(b.brand.id, () => pipeline.run(order.id, "address.updated"));
    expect(await prisma.verification.count({ where: { orderId: order.id } })).toBe(1);
    expect(await prisma.riskAssessment.count({ where: { orderId: order.id } })).toBe(2);
  });

  it("expiry applies the brand's onExpiry policy and stops reminders", async () => {
    const b = await seedBrand(prisma, { onExpiry: "CANCEL" });
    const order = await b.addOrder();
    risk.next = { score: 75, band: "HIGH", reasons: [] };
    const { verificationId } = await runInTenant(b.brand.id, () =>
      pipeline.run(order.id, "order.received"),
    );
    expect(await runInTenant(b.brand.id, () => verifications.expire(verificationId!))).toBe(true);
    const saved = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(saved.status).toBe("CANCELLED");
    expect(
      await runInTenant(b.brand.id, () => verifications.send(verificationId!, "reminder")),
    ).toBeNull();
    expect(await runInTenant(b.brand.id, () => verifications.expire(verificationId!))).toBe(false);
  });

  it("a fake-looking phone puts the order on hold; customer actions are skipped", async () => {
    const b = await seedBrand(prisma);
    const order = await b.addOrder();
    risk.next = {
      score: 90,
      band: "HIGH",
      reasons: [{ code: "PHONE_SUSPICIOUS", message: "fake", weight: 25 }],
    };
    const result = await runInTenant(b.brand.id, () => pipeline.run(order.id, "order.received"));
    expect(result.evaluation?.decision).toBe("HOLD");
    expect(result.verificationId).toBeNull();
    const actions = await prisma.orderAction.findMany({ where: { orderId: order.id } });
    expect(actions.find((a) => a.type === "REQUIRE_VERIFICATION")?.status).toBe("SKIPPED");
    expect(actions.find((a) => a.type === "HOLD")?.status).toBe("COMPLETED");
  });

  it("email channel without an email address falls back to SMS", async () => {
    const b = await seedBrand(prisma, { verificationChannel: "EMAIL" });
    const order = await b.addOrder({ email: null });
    risk.next = { score: 80, band: "HIGH", reasons: [] };
    const { verificationId } = await runInTenant(b.brand.id, () =>
      pipeline.run(order.id, "order.received"),
    );
    const messageId = await runInTenant(b.brand.id, () =>
      verifications.send(verificationId!, "verification"),
    );
    const message = await prisma.message.findUniqueOrThrow({ where: { id: messageId! } });
    expect(message.channel).toBe("SMS");
  });

  it("builds risk inputs from the brand's own history only", async () => {
    const b = await seedBrand(prisma);
    const other = await seedBrand(prisma);
    const phone = "+919812300001";
    await b.addOrder({ phone, outcome: "RTO", pincode: "846001" });
    await b.addOrder({ phone, outcome: "DELIVERED", pincode: "846001" });
    await b.addOrder({ outcome: "RTO", pincode: "846001" });
    // Another brand's history must not leak in.
    await other.addOrder({ phone, outcome: "RTO", pincode: "846001" });
    const order = await b.addOrder({ phone, pincode: "846001" });

    const scoring = moduleRef.get(ScoringService);
    const req = await runInTenant(b.brand.id, () => scoring.buildRequest(order.id));
    expect(req?.customer).toMatchObject({ priorOrders: 2, priorDelivered: 1, priorRto: 1 });
    expect(req?.pincodeStats).toEqual({ delivered: 1, rto: 2 });
    expect(req?.brandStats).toEqual({ delivered: 1, rto: 2 });
  });
});
