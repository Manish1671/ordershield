import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Inject, Logger } from "@nestjs/common";
import { runInTenant } from "@ordershield/db";
import { JOBS, QUEUES, type VerificationJob } from "@ordershield/shared";
import type { Job } from "bullmq";
import { timed } from "../metrics";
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
    return timed(QUEUES.messages, job.name, () => this.run(job.name, brandId, verificationId));
  }

  private run(name: string, brandId: string, verificationId: string): Promise<unknown> {
    return runInTenant(brandId, () => {
      switch (name) {
        case JOBS.sendVerification:
          return this.verifications.send(verificationId, "verification");
        case JOBS.sendReminder:
          return this.verifications.send(verificationId, "reminder");
        case JOBS.expireVerification:
          return this.verifications.expire(verificationId);
        default:
          this.logger.warn(`Unknown job ${name} on ${QUEUES.messages}`);
          return Promise.resolve(null);
      }
    });
  }
}
