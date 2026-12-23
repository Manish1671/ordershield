import "reflect-metadata";
import { getQueueToken } from "@nestjs/bullmq";
import { ConsoleLogger, Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { Queue } from "bullmq";
import { loadConfig } from "./config";
import { createHealthServer } from "./health";
import { registry, trackQueueDepth } from "./metrics";
import { SWEEP_JOB } from "./queues/system.processor";
import { QUEUES } from "./queues/queue-names";
import { WorkerModule } from "./worker.module";

async function bootstrap(): Promise<void> {
  const config = loadConfig();
  const json =
    (config.LOG_FORMAT ?? (config.NODE_ENV === "production" ? "json" : "pretty")) === "json";
  const app = await NestFactory.createApplicationContext(WorkerModule, {
    logger: new ConsoleLogger({ json, colors: !json }),
  });
  app.enableShutdownHooks();

  const systemQueue = app.get<Queue>(getQueueToken(QUEUES.system));
  const isRedisUp = async (): Promise<boolean> => {
    const client = await systemQueue.getBackend().client;
    return client.status === "ready";
  };

  trackQueueDepth(
    [QUEUES.orders, QUEUES.messages].map((name) => app.get<Queue>(getQueueToken(name))),
  );
  const server = createHealthServer(isRedisUp, registry);
  server.listen(config.WORKER_HEALTH_PORT, "0.0.0.0", () => {
    Logger.log(`Worker running; health on :${config.WORKER_HEALTH_PORT}`, "Bootstrap");
  });

  // Every minute, re-queue orders whose scoring job was lost (idempotent scheduler).
  await systemQueue.upsertJobScheduler(SWEEP_JOB, { every: 60_000 }, { name: SWEEP_JOB });

  // Smoke job so logs show the queue round-trip on startup.
  await systemQueue.add("ping", { sentAt: new Date().toISOString() }, { removeOnComplete: true });

  const shutdown = (): void => {
    server.close();
    void app.close();
  };
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
}

void bootstrap();
