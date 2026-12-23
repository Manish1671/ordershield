import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Inject, Logger } from "@nestjs/common";
import { runInTenant } from "@ordershield/db";
import { JOBS, QUEUES, type ScoreOrderJob } from "@ordershield/shared";
import type { Job } from "bullmq";
import { timed } from "../metrics";
import { OrderPipeline } from "./order-pipeline.service";

/** Consumes the `orders` queue: score an order, then apply the brand's rules. */
@Processor(QUEUES.orders, { concurrency: Number(process.env.ORDERS_CONCURRENCY ?? 8) })
export class OrdersProcessor extends WorkerHost {
  private readonly logger = new Logger(OrdersProcessor.name);

  constructor(@Inject(OrderPipeline) private readonly pipeline: OrderPipeline) {
    super();
  }

  async process(job: Job<ScoreOrderJob>): Promise<unknown> {
    if (job.name !== JOBS.scoreOrder) {
      this.logger.warn(`Unknown job ${job.name} on ${QUEUES.orders}`);
      return null;
    }
    const { brandId, orderId, trigger } = job.data;
    return timed(QUEUES.orders, job.name, () =>
      runInTenant(brandId, () => this.pipeline.run(orderId, trigger)),
    );
  }
}
