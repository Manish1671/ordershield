import "reflect-metadata";
import { getQueueToken } from "@nestjs/bullmq";
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { Queue } from "bullmq";
import { loadConfig } from "./config";
import { createHealthServer } from "./health";
import { QUEUES } from "./queues/queue-names";
import { WorkerModule } from "./worker.module";

async function bootstrap(): Promise<void> {
  const config = loadConfig();
  const app = await NestFactory.createApplicationContext(WorkerModule);
  app.enableShutdownHooks();

  const systemQueue = app.get<Queue>(getQueueToken(QUEUES.system));
  const isRedisUp = async (): Promise<boolean> => {
    const client = await systemQueue.getBackend().client;
    return client.status === "ready";
  };

  const server = createHealthServer(isRedisUp);
  server.listen(config.WORKER_HEALTH_PORT, "0.0.0.0", () => {
    Logger.log(`Worker running; health on :${config.WORKER_HEALTH_PORT}`, "Bootstrap");
  });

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
