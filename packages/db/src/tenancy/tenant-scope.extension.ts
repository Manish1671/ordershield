import { Prisma, type PrismaClient } from "../generated/prisma/client";
import { scopeArgs, TenantScopeViolationError } from "./scope-args";
import { requireTenantId } from "./tenant-context";

const rawRefused = (): never => {
  throw new TenantScopeViolationError(
    "Raw SQL bypasses tenant scoping; use SYSTEM_PRISMA and filter by brandId explicitly",
  );
};

/**
 * Wraps a PrismaClient so that every model query is scoped to the brand in the current
 * tenant context (see tenant-context.ts). With no tenant context, queries throw.
 *
 * Nested reads and writes (include / nested create) need no rewriting: every child table
 * references its parent with a composite (parentId, brandId) foreign key, so the database
 * guarantees children always belong to the same brand as the parent the query was scoped to.
 */
export function withTenantScope(client: PrismaClient) {
  return client.$extends(
    Prisma.defineExtension({
      name: "tenant-scope",
      query: {
        $allModels: {
          $allOperations({ model, operation, args, query }) {
            const brandId = requireTenantId();
            return query(scopeArgs(model, operation, args, brandId) as typeof args);
          },
        },
        $queryRaw: rawRefused,
        $executeRaw: rawRefused,
        $queryRawUnsafe: rawRefused,
        $executeRawUnsafe: rawRefused,
      },
    }),
  );
}
