import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Inject, Logger } from "@nestjs/common";
import { runInTenant } from "@ordershield/db";
import { JOBS, QUEUES, type VerificationJob } from "@ordershield/shared";
import type { Job } from "bullmq";
import { VerificationService } from "./verification.service";

/** Consumes the `messages` queue: first message, reminders and expiry of verifications. */
@Processor(QUEUES.messages, { concurrency: 8 })
export class MessagesProcessor extends WorkerHost {
  private readonly logger = new Logger(MessagesProcessor.name);

  constructor(@Inject(VerificationService) private readonly verifications: VerificationService) {
    super();
  }

  async process(job: Job<VerificationJob>): Promise<unknown> {
    const { brandId, verificationId } = job.data;
    return runInTenant(brandId, () => {
      switch (job.name) {
        case JOBS.sendVerification:
          return this.verifications.send(verificationId, "verification");
        case JOBS.sendReminder:
          return this.verifications.send(verificationId, "reminder");
        case JOBS.expireVerification:
          return this.verifications.expire(verificationId);
        default:
          this.logger.warn(`Unknown job ${job.name} on ${QUEUES.messages}`);
          return null;
      }
    });
  }
}
