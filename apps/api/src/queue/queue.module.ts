import { Global, Inject, Module, type OnApplicationShutdown } from "@nestjs/common";
import { QUEUES } from "@ordershield/shared";
import { Queue } from "bullmq";
import { APP_CONFIG, type AppConfig } from "../config";

export const ORDERS_QUEUE = Symbol("ORDERS_QUEUE");
export const MESSAGES_QUEUE = Symbol("MESSAGES_QUEUE");

/** BullMQ wants host/port options; derive them from a redis:// URL. */
export function redisConnection(url: string) {
  const u = new URL(url);
  return {
    host: u.hostname,
    port: u.port ? Number(u.port) : 6379,
    ...(u.password ? { password: decodeURIComponent(u.password) } : {}),
    ...(u.username ? { username: decodeURIComponent(u.username) } : {}),
  };
}

function queueFactory(name: string) {
  return (config: AppConfig) =>
    new Queue(name, {
      connection: redisConnection(config.REDIS_URL),
      prefix: config.QUEUE_PREFIX,
      defaultJobOptions: {
        attempts: 5,
        backoff: { type: "exponential", delay: 2000 },
        removeOnComplete: 1000,
        removeOnFail: 5000,
      },
    });
}

/** Producer side of the job queues; the worker process consumes them. */
@Global()
@Module({
  providers: [
    { provide: ORDERS_QUEUE, inject: [APP_CONFIG], useFactory: queueFactory(QUEUES.orders) },
    { provide: MESSAGES_QUEUE, inject: [APP_CONFIG], useFactory: queueFactory(QUEUES.messages) },
  ],
  exports: [ORDERS_QUEUE, MESSAGES_QUEUE],
})
export class QueueModule implements OnApplicationShutdown {
  constructor(
    @Inject(ORDERS_QUEUE) private readonly orders: Queue,
    @Inject(MESSAGES_QUEUE) private readonly messages: Queue,
  ) {}

  async onApplicationShutdown(): Promise<void> {
    await Promise.all([this.orders.close(), this.messages.close()]);
  }
}
