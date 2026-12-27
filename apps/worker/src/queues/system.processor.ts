import { InjectQueue, Processor, WorkerHost } from "@nestjs/bullmq";
import { Inject, Logger } from "@nestjs/common";
import { type PrismaClient, runInTenant } from "@ordershield/db";
import { JOBS, type ScoreOrderJob, type VerificationJob } from "@ordershield/shared";
import type { Job, Queue } from "bullmq";
import { SYSTEM_PRISMA } from "../db/db.module";
import { ordersSwept, timed, verificationsSwept } from "../metrics";
import { sendJobId, VerificationService } from "../verification/verification.service";
import { QUEUES } from "./queue-names";

export const SWEEP_JOB = "sweep-received";
/** Orders still RECEIVED, or verifications still PENDING, after this long are considered stuck. */
const STUCK_AFTER_MS = 2 * 60_000;
const SWEEP_BATCH = 500;

export interface PingJobData {
  sentAt: string;
}

/**
 * Housekeeping jobs. `sweep-received` (scheduled every minute) re-queues orders whose scoring job
 * was lost, e.g. Redis was down when the API ingested them, and does the same for customer messages.
 * It uses the unscoped client on purpose: it is system code that looks across brands, and only
 * enqueues per-brand jobs.
 */
@Processor(QUEUES.system)
export class SystemProcessor extends WorkerHost {
  private readonly logger = new Logger(SystemProcessor.name);

  constructor(
    @Inject(SYSTEM_PRISMA) private readonly db: PrismaClient,
    @InjectQueue(QUEUES.orders) private readonly orders: Queue<ScoreOrderJob>,
    @InjectQueue(QUEUES.messages) private readonly messages: Queue<VerificationJob>,
    @Inject(VerificationService) private readonly verifications: VerificationService,
  ) {
    super();
  }

  async process(job: Job<PingJobData>): Promise<unknown> {
    if (job.name === SWEEP_JOB) {
      return timed(QUEUES.system, job.name, async () => {
        const [orders, verifications] = await Promise.all([this.sweep(), this.sweepMessages()]);
        return { orders, verifications };
      });
    }
    this.logger.log(`Processing ${job.name} job ${job.id ?? "?"}`);
    return { pong: true, receivedAt: new Date().toISOString() };
  }

  /** Returns how many stuck orders were re-queued. */
  async sweep(now = new Date()): Promise<number> {
    const stuck = await this.db.order.findMany({
      where: { status: "RECEIVED", createdAt: { lt: new Date(now.getTime() - STUCK_AFTER_MS) } },
      select: { id: true, brandId: true },
      orderBy: { createdAt: "asc" },
      take: SWEEP_BATCH,
    });
    let requeued = 0;
    for (const order of stuck) {
      const jobId = `score-${order.id}`;
      const existing = await this.orders.getJob(jobId);
      const state = existing ? await existing.getState() : null;
      if (
        state === "waiting" ||
        state === "active" ||
        state === "delayed" ||
        state === "prioritized"
      ) {
        continue; // still on its way
      }
      if (existing && state === "failed") {
        await existing.retry();
      } else {
        // Missing, or completed without moving the order on: queue a fresh attempt.
        await this.orders.add(
          JOBS.scoreOrder,
          { brandId: order.brandId, orderId: order.id, trigger: "sweeper" },
          { jobId: existing ? `${jobId}-retry-${now.getTime()}` : jobId },
        );
      }
      requeued++;
    }
    if (requeued > 0) {
      ordersSwept.inc(requeued);
      this.logger.warn(`Re-queued ${requeued} order(s) stuck in RECEIVED`);
    }
    return requeued;
  }

  /**
   * Queues the messages of verifications that are still PENDING and have no send job, e.g. the
   * worker stopped right after saving the decision. A send job that failed for good is left alone:
   * its retries are used up, and expiry moves the order on. Returns how many were queued.
   */
  async sweepMessages(now = new Date()): Promise<number> {
    let requeued = 0;
    let after: string | undefined;
    for (;;) {
      const pending = await this.db.verification.findMany({
        where: {
          status: "PENDING",
          createdAt: { lt: new Date(now.getTime() - STUCK_AFTER_MS) },
          ...(after ? { id: { gt: after } } : {}),
        },
        select: { id: true, brandId: true },
        orderBy: { id: "asc" },
        take: SWEEP_BATCH,
      });
      for (const { id, brandId } of pending) {
        if (await this.messages.getJob(sendJobId(id))) continue;
        await runInTenant(brandId, () => this.verifications.schedule(id));
        requeued++;
      }
      after = pending.at(-1)?.id;
      if (pending.length < SWEEP_BATCH) break;
    }
    if (requeued > 0) {
      verificationsSwept.inc(requeued);
      this.logger.warn(`Queued the lost messages of ${requeued} verification(s)`);
    }
    return requeued;
  }
}
