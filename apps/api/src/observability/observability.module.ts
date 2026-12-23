import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { APP_CONFIG, type AppConfig } from "../config";
import { MetricsController } from "./metrics.controller";
import { RATE_LIMIT_REDIS, RateLimitGuard, RedisCounterStore } from "./rate-limit";

@Module({
  controllers: [MetricsController],
  providers: [
    {
      provide: RATE_LIMIT_REDIS,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => new RedisCounterStore(config.REDIS_URL),
    },
    { provide: APP_GUARD, useClass: RateLimitGuard },
  ],
})
export class ObservabilityModule {}
