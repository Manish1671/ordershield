import { getQueueToken } from "@nestjs/bullmq";
import type { TestingModule } from "@nestjs/testing";
import type { PrismaClient } from "@ordershield/db";
import { QUEUES } from "@ordershield/shared";
import { type Queue, Worker } from "bullmq";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadConfig, redisConnectionFromUrl } from "../src/config";
import { SystemProcessor } from "../src/queues/system.processor";
import { VerificationService } from "../src/verification/verification.service";
import { createWorkerTestModule, FakeRiskClient, seedBrand, systemClient } from "./support";

describe("stuck-order sweeper", () => {
  let prisma: PrismaClient;
  let moduleRef: TestingModule;
  let ordersQueue: Queue;
  let sweeper: SystemProcessor;

  beforeAll(async () => {
    prisma = systemClient();
    const created = await createWorkerTestModule(new FakeRiskClient());
    ({ moduleRef } = created);
    const { messagesQueue } = created;
    ordersQueue = moduleRef.get<Queue>(getQueueToken(QUEUES.orders));
    await ordersQueue.obliterate({ force: true });
    sweeper = new SystemProcessor(
      prisma,
      ordersQueue,
      messagesQueue,
      moduleRef.get(VerificationService),
    );
  });

  afterAll(async () => {
    await ordersQueue.obliterate({ force: true });
    await moduleRef.close();
    await prisma.$disconnect();
  });

  it("re-queues orders left in RECEIVED, once, and leaves fresh ones alone", async () => {
    const b = await seedBrand(prisma);
    const stuck = await b.addOrder();
    const fresh = await b.addOrder();
    await prisma.order.update({
      where: { id: stuck.id },
      data: { createdAt: new Date(Date.now() - 10 * 60_000) },
    });

    expect(await sweeper.sweep()).toBeGreaterThanOrEqual(1);
    const job = await ordersQueue.getJob(`score-${stuck.id}`);
    expect(job?.data).toEqual({ brandId: b.brand.id, orderId: stuck.id, trigger: "sweeper" });
    expect(await ordersQueue.getJob(`score-${fresh.id}`)).toBeUndefined();

    // Its job is now waiting, so a second sweep does not queue it again.
    const before = await ordersQueue.getJobCounts("waiting");
    await sweeper.sweep();
    const jobs = await ordersQueue.getJobs(["waiting"]);
    expect(jobs.filter((j) => j.data.orderId === stuck.id)).toHaveLength(1);
    expect((await ordersQueue.getJobCounts("waiting")).waiting).toBe(before.waiting);
  });

  it("retries a failed scoring job instead of adding a duplicate", async () => {
    const b = await seedBrand(prisma);
    const stuck = await b.addOrder();
    await prisma.order.update({
      where: { id: stuck.id },
      data: { createdAt: new Date(Date.now() - 10 * 60_000) },
    });
    const config = loadConfig();
    const failing = new Worker(
      QUEUES.orders,
      () => Promise.reject(new Error("risk service down (test)")),
      {
        connection: redisConnectionFromUrl(config.REDIS_URL),
        prefix: config.QUEUE_PREFIX,
        autorun: false,
      },
    );
    const failed = new Promise<void>((resolve) =>
      failing.on("failed", (j) => {
        if (j?.id === `score-${stuck.id}`) resolve();
      }),
    );
    await ordersQueue.add(
      "score-order",
      { brandId: b.brand.id, orderId: stuck.id, trigger: "order.received" },
      { jobId: `score-${stuck.id}`, attempts: 1 },
    );
    void failing.run();
    await failed;
    await failing.close();

    const job = await ordersQueue.getJob(`score-${stuck.id}`);
    expect(await job!.getState()).toBe("failed");
    await sweeper.sweep();
    expect(await job!.getState()).toBe("waiting");
  });
});
