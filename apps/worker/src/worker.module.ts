import { BullModule } from "@nestjs/bullmq";
import { Global, Module } from "@nestjs/common";
import { QUEUES } from "@ordershield/shared";
import { loadConfig, redisConnectionFromUrl, WORKER_CONFIG, type WorkerConfig } from "./config";
import { DbModule } from "./db/db.module";
import { buildProviders, MESSAGE_PROVIDERS } from "./messaging/providers";
import { OrderPipeline } from "./orders/order-pipeline.service";
import { OrdersProcessor } from "./orders/orders.processor";
import { ScoringService } from "./orders/scoring.service";
import { SystemProcessor } from "./queues/system.processor";
import { HttpRiskClient, RISK_CLIENT } from "./risk/risk.client";
import { MessagesProcessor } from "./verification/messages.processor";
import { VerificationService } from "./verification/verification.service";

@Global()
@Module({
  providers: [{ provide: WORKER_CONFIG, useFactory: () => loadConfig() }],
  exports: [WORKER_CONFIG],
})
class ConfigModule {}

const queueDefaults = {
  attempts: 5,
  backoff: { type: "exponential", delay: 2000 },
  removeOnComplete: 1000,
  removeOnFail: 5000,
};

/** Services shared by the processors; also used directly by the integration tests. */
@Module({
  imports: [
    BullModule.registerQueue(
      { name: QUEUES.system },
      { name: QUEUES.orders, defaultJobOptions: queueDefaults },
      { name: QUEUES.messages, defaultJobOptions: queueDefaults },
    ),
  ],
  providers: [
    ScoringService,
    OrderPipeline,
    VerificationService,
    { provide: RISK_CLIENT, useClass: HttpRiskClient },
    {
      provide: MESSAGE_PROVIDERS,
      inject: [WORKER_CONFIG],
      useFactory: (config: WorkerConfig) => buildProviders(config),
    },
  ],
  exports: [
    BullModule,
    ScoringService,
    OrderPipeline,
    VerificationService,
    RISK_CLIENT,
    MESSAGE_PROVIDERS,
  ],
})
export class CoreModule {}

@Module({
  imports: [
    ConfigModule,
    BullModule.forRootAsync({
      inject: [WORKER_CONFIG],
      useFactory: (config: WorkerConfig) => ({
        connection: redisConnectionFromUrl(config.REDIS_URL),
        prefix: config.QUEUE_PREFIX,
      }),
    }),
    DbModule,
    CoreModule,
  ],
  providers: [SystemProcessor, OrdersProcessor, MessagesProcessor],
})
export class WorkerModule {}
