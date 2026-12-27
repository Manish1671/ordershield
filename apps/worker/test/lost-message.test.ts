import { getQueueToken } from "@nestjs/bullmq";
import type { TestingModule } from "@nestjs/testing";
import { type PrismaClient, runInTenant } from "@ordershield/db";
import { QUEUES } from "@ordershield/shared";
import type { Queue } from "bullmq";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { OrderPipeline } from "../src/orders/order-pipeline.service";
import { SystemProcessor } from "../src/queues/system.processor";
import { VerificationService } from "../src/verification/verification.service";
import { createWorkerTestModule, FakeRiskClient, seedBrand, systemClient } from "./support";

describe("an order never waits on a customer who was not messaged", () => {
  let prisma: PrismaClient;
  let moduleRef: TestingModule;
  let messagesQueue: Queue;
  let pipeline: OrderPipeline;
  let verifications: VerificationService;
  let sweeper: SystemProcessor;
  const risk = new FakeRiskClient();

  beforeAll(async () => {
    // Its own queues: the other test files clear theirs while this one runs.
    vi.stubEnv("QUEUE_PREFIX", "ordershield-test-lost-message");
    prisma = systemClient();
    ({ moduleRef, messagesQueue } = await createWorkerTestModule(risk));
    pipeline = moduleRef.get(OrderPipeline);
    verifications = moduleRef.get(VerificationService);
    sweeper = new SystemProcessor(
      prisma,
      moduleRef.get<Queue>(getQueueToken(QUEUES.orders)),
      messagesQueue,
      verifications,
    );
    risk.next = { score: 82, band: "HIGH", reasons: [] };
  });

  afterEach(() => vi.restoreAllMocks());

  afterAll(async () => {
    await messagesQueue.obliterate({ force: true });
    await moduleRef.close();
    await prisma.$disconnect();
    vi.unstubAllEnvs();
  });

  /** Runs the pipeline while Redis refuses the message jobs, as if it had just gone down. */
  async function orderWithLostJobs() {
    const b = await seedBrand(prisma);
    const order = await b.addOrder();
    const down = new Error("Redis is down (test)");
    vi.spyOn(messagesQueue, "add").mockRejectedValue(down);
    vi.spyOn(messagesQueue, "addBulk").mockRejectedValue(down);
    await runInTenant(b.brand.id, () => pipeline.run(order.id, "order.received")).catch(
      () => undefined,
    );
    vi.restoreAllMocks();
    const v = await prisma.verification.findFirstOrThrow({ where: { orderId: order.id } });
    return { brandId: b.brand.id, order, v };
  }

  const age = (id: string) =>
    prisma.verification.update({
      where: { id },
      data: { createdAt: new Date(Date.now() - 10 * 60_000) },
    });

  const jobIds = async (verificationId: string) =>
    (await messagesQueue.getJobs(["waiting", "delayed"]))
      .map((j) => j.id)
      .filter((id) => id?.includes(verificationId))
      .sort();

  it("if the verification cannot be saved, the order stays RECEIVED and a retry completes it", async () => {
    const b = await seedBrand(prisma);
    const order = await b.addOrder();
    vi.spyOn(verifications, "create").mockRejectedValueOnce(new Error("crashed (test)"));
    const run = () => runInTenant(b.brand.id, () => pipeline.run(order.id, "order.received"));

    await expect(run()).rejects.toThrow("crashed");
    const after = await prisma.order.findUniqueOrThrow({
      where: { id: order.id },
      include: { actions: true },
    });
    expect(after.status).toBe("RECEIVED");
    expect(after.actions).toHaveLength(0);

    const retry = await run();
    expect(retry.verificationId).toBeTruthy();
    expect(await jobIds(retry.verificationId!)).toContain(`send-${retry.verificationId}`);
  });

  it("if the message jobs were lost, the sweeper queues them all, once", async () => {
    const { v } = await orderWithLostJobs();
    expect(await jobIds(v.id)).toEqual([]);

    await sweeper.sweepMessages(); // too fresh: its job may still be on the way
    expect(await jobIds(v.id)).toEqual([]);

    await age(v.id);
    await sweeper.sweepMessages();
    const all = [`expire-${v.id}`, `reminder-${v.id}-1`, `reminder-${v.id}-2`, `send-${v.id}`];
    expect(await jobIds(v.id)).toEqual(all);
    await sweeper.sweepMessages();
    expect(await jobIds(v.id)).toEqual(all);
  });

  it("does not message again once the customer has been messaged", async () => {
    const { brandId, v } = await orderWithLostJobs();
    await runInTenant(brandId, () => verifications.send(v.id, "verification"));
    await age(v.id);
    await sweeper.sweepMessages();
    expect(await jobIds(v.id)).toEqual([]);
  });

  it("if the link expired before the jobs were recovered, the order still moves on", async () => {
    const { brandId, order, v } = await orderWithLostJobs();
    await age(v.id);
    await prisma.verification.update({
      where: { id: v.id },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });
    await sweeper.sweepMessages();
    expect(await jobIds(v.id)).toContain(`expire-${v.id}`);
    expect(await runInTenant(brandId, () => verifications.send(v.id, "verification"))).toBeNull();
    await runInTenant(brandId, () => verifications.expire(v.id));
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe(
      "ON_HOLD",
    );
  });
});
