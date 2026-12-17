import { Global, Inject, Module, type OnApplicationShutdown } from "@nestjs/common";
import { APP_CONFIG, type AppConfig } from "../config";
import { createPrismaClient, type PrismaClient, withTenantScope } from "@ordershield/db";
import { SYSTEM_PRISMA, TENANT_PRISMA } from "./prisma";

@Global()
@Module({
  providers: [
    {
      provide: SYSTEM_PRISMA,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => createPrismaClient(config.DATABASE_URL),
    },
    {
      provide: TENANT_PRISMA,
      inject: [SYSTEM_PRISMA],
      useFactory: (system: PrismaClient) => withTenantScope(system),
    },
  ],
  exports: [SYSTEM_PRISMA, TENANT_PRISMA],
})
export class PrismaModule implements OnApplicationShutdown {
  constructor(@Inject(SYSTEM_PRISMA) private readonly prisma: PrismaClient) {}

  async onApplicationShutdown(): Promise<void> {
    await this.prisma.$disconnect();
  }
}
