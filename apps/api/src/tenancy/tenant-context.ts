import { AsyncLocalStorage } from "node:async_hooks";

export interface TenantContext {
  readonly brandId: string;
}

const storage = new AsyncLocalStorage<TenantContext>();

/** Thrown when tenant-scoped data is touched outside a tenant context. Fails closed. */
export class TenantContextMissingError extends Error {
  constructor() {
    super(
      "No tenant context: tenant-scoped queries must run inside runInTenant() " +
        "(set per request by TenantContextInterceptor). Use SYSTEM_PRISMA for deliberate cross-tenant access.",
    );
    this.name = "TenantContextMissingError";
  }
}

/**
 * Runs `fn` with `brandId` as the current tenant for everything it (asynchronously) calls.
 *
 * Prisma queries are lazy: a PrismaPromise only executes when `.then` is first called. If `fn`
 * returns one un-awaited, the caller would await it outside the context and the query would run
 * unscoped (and fail closed). So a thenable result is resolved here, inside the context.
 */
export function runInTenant<T>(brandId: string, fn: () => T): T {
  return storage.run({ brandId }, () => {
    const result = fn();
    return isThenable(result) ? (Promise.resolve(result) as T) : result;
  });
}

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return typeof (value as { then?: unknown } | null)?.then === "function";
}

export function currentTenantId(): string | undefined {
  return storage.getStore()?.brandId;
}

export function requireTenantId(): string {
  const brandId = currentTenantId();
  if (!brandId) throw new TenantContextMissingError();
  return brandId;
}
