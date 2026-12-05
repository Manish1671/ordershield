import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import type { withTenantScope } from "../tenancy/tenant-scope.extension";

export function createPrismaClient(databaseUrl: string): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
}

/**
 * Unscoped client. Sees every brand's rows, so it is only for the few places that run before a
 * tenant is known: signup, login, refresh-token rotation, API-key lookup, seeding and health.
 * Inject it as `SYSTEM_PRISMA`; grep for that token to audit every cross-tenant access.
 */
export const SYSTEM_PRISMA = Symbol("SYSTEM_PRISMA");

/** Tenant-scoped client: every query is filtered and stamped with the current request's brandId. */
export const TENANT_PRISMA = Symbol("TENANT_PRISMA");

export type TenantPrisma = ReturnType<typeof withTenantScope>;
