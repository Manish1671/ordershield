import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { loadConfig, redisConnectionFromUrl } from "./config";
import { QUEUES } from "./queues/queue-names";
import { SystemProcessor } from "./queues/system.processor";

@Module({
  imports: [
    BullModule.forRootAsync({
      useFactory: () => ({ connection: redisConnectionFromUrl(loadConfig().REDIS_URL) }),
    }),
    BullModule.registerQueue({ name: QUEUES.system }),
  ],
  providers: [SystemProcessor],
})
export class WorkerModule {}
