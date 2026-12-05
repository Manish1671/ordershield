import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Logger } from "@nestjs/common";
import type { Job } from "bullmq";
import { QUEUES } from "./queue-names";

export interface PingJobData {
  sentAt: string;
}

/**
 * Placeholder processor proving the worker consumes jobs end to end.
 * Real processors (messaging, reminders, scoring) arrive in Phase 4.
 */
@Processor(QUEUES.system)
export class SystemProcessor extends WorkerHost {
  private readonly logger = new Logger(SystemProcessor.name);

  async process(job: Job<PingJobData>): Promise<{ pong: true; receivedAt: string }> {
    this.logger.log(`Processing ${job.name} job ${job.id ?? "?"}`);
    return { pong: true, receivedAt: new Date().toISOString() };
  }
}
