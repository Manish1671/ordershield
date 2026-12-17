import { Global, Inject, Module, type OnApplicationShutdown } from "@nestjs/common";
import { createPrismaClient, type PrismaClient, withTenantScope } from "@ordershield/db";
import { WORKER_CONFIG, type WorkerConfig } from "../config";

/** Unscoped client: only for sweeps that find work across brands. */
export const SYSTEM_PRISMA = Symbol("SYSTEM_PRISMA");
/** Tenant-scoped client: jobs run inside runInTenant(job.data.brandId). */
export const TENANT_PRISMA = Symbol("TENANT_PRISMA");

@Global()
@Module({
  providers: [
    {
      provide: SYSTEM_PRISMA,
      inject: [WORKER_CONFIG],
      useFactory: (config: WorkerConfig) => createPrismaClient(config.DATABASE_URL),
    },
    {
      provide: TENANT_PRISMA,
      inject: [SYSTEM_PRISMA],
      useFactory: (system: PrismaClient) => withTenantScope(system),
    },
  ],
  exports: [SYSTEM_PRISMA, TENANT_PRISMA],
})
export class DbModule implements OnApplicationShutdown {
  constructor(@Inject(SYSTEM_PRISMA) private readonly prisma: PrismaClient) {}

  async onApplicationShutdown(): Promise<void> {
    await this.prisma.$disconnect();
  }
}
