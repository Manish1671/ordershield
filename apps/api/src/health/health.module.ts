import { Module } from "@nestjs/common";
import { APP_CONFIG, type AppConfig } from "../config";
import { DEPENDENCY_CHECKS, postgresCheck, redisCheck } from "./dependency-checks";
import { HealthController } from "./health.controller";
import { HealthService } from "./health.service";

@Module({
  controllers: [HealthController],
  providers: [
    HealthService,
    {
      provide: DEPENDENCY_CHECKS,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => [
        postgresCheck(config.DATABASE_URL),
        redisCheck(config.REDIS_URL),
      ],
    },
  ],
})
export class HealthModule {}
