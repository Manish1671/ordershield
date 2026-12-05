import { Module } from "@nestjs/common";
import { APP_CONFIG, type AppConfig } from "../config";
import type { PrismaClient } from "../generated/prisma/client";
import { SYSTEM_PRISMA } from "../prisma/prisma";
import { DEPENDENCY_CHECKS, postgresCheck, redisCheck } from "./dependency-checks";
import { HealthController } from "./health.controller";
import { HealthService } from "./health.service";

@Module({
  controllers: [HealthController],
  providers: [
    HealthService,
    {
      provide: DEPENDENCY_CHECKS,
      inject: [APP_CONFIG, SYSTEM_PRISMA],
      useFactory: (config: AppConfig, prisma: PrismaClient) => [
        postgresCheck(prisma),
        redisCheck(config.REDIS_URL),
      ],
    },
  ],
})
export class HealthModule {}
