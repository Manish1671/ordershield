import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client";
import type { withTenantScope } from "./tenancy/tenant-scope.extension";

export function createPrismaClient(databaseUrl: string): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
}

/** Tenant-scoped client: every query is filtered and stamped with the current tenant's brandId. */
export type TenantPrisma = ReturnType<typeof withTenantScope>;
