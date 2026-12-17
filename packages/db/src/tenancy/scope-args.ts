/**
 * Pure rewrite of Prisma operation arguments so a query can only touch the current tenant's rows.
 * Kept free of Prisma imports so it can be unit-tested exhaustively.
 *
 * - Reads, updates, deletes, counts and aggregates get `AND: [{ brandId }]` added to `where`
 *   (for the Brand model itself, `{ id: brandId }`). AND-ing never widens a caller's filter, and
 *   it is valid inside unique `where` inputs too.
 * - Creates are stamped with brandId; a caller-supplied different brandId is an error.
 * - Updates may not move a row to another brand.
 * - Any operation this function does not know about is refused rather than passed through.
 */

type Args = Record<string, unknown>;

export class TenantScopeViolationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TenantScopeViolationError";
  }
}

const WHERE_SCOPED = new Set([
  "findUnique",
  "findUniqueOrThrow",
  "findFirst",
  "findFirstOrThrow",
  "findMany",
  "count",
  "aggregate",
  "groupBy",
  "update",
  "updateMany",
  "updateManyAndReturn",
  "delete",
  "deleteMany",
]);

const CREATES = new Set(["create", "createMany", "createManyAndReturn"]);

function scopeWhere(where: unknown, field: string, brandId: string): Args {
  const base = (where ?? {}) as Args;
  const existingAnd = base.AND === undefined ? [] : Array.isArray(base.AND) ? base.AND : [base.AND];
  return { ...base, AND: [...existingAnd, { [field]: brandId }] };
}

function stampCreate(data: unknown, brandId: string, model: string): Args {
  const row = { ...(data as Args) };
  if ("brand" in row) {
    throw new TenantScopeViolationError(
      `${model}: pass brandId (or nothing) instead of a 'brand' relation; it is set from the tenant context`,
    );
  }
  if (row.brandId !== undefined && row.brandId !== brandId) {
    throw new TenantScopeViolationError(`${model}: cannot create a row for another brand`);
  }
  row.brandId = brandId;
  return row;
}

function guardUpdate(data: unknown, brandId: string, model: string): void {
  const row = (data ?? {}) as Args;
  if ("brand" in row || (row.brandId !== undefined && row.brandId !== brandId)) {
    throw new TenantScopeViolationError(`${model}: cannot move a row to another brand`);
  }
}

export function scopeArgs(model: string, operation: string, args: unknown, brandId: string): Args {
  const a: Args = { ...((args ?? {}) as Args) };

  if (model === "Brand") {
    if (!WHERE_SCOPED.has(operation)) {
      throw new TenantScopeViolationError(
        `Brand.${operation} is not allowed with the tenant-scoped client`,
      );
    }
    a.where = scopeWhere(a.where, "id", brandId);
    if ("data" in a) guardUpdate(a.data, brandId, model);
    return a;
  }

  if (WHERE_SCOPED.has(operation)) {
    a.where = scopeWhere(a.where, "brandId", brandId);
    if ("data" in a) guardUpdate(a.data, brandId, model);
    return a;
  }

  if (CREATES.has(operation)) {
    a.data = Array.isArray(a.data)
      ? a.data.map((row) => stampCreate(row, brandId, model))
      : stampCreate(a.data, brandId, model);
    return a;
  }

  if (operation === "upsert") {
    a.where = scopeWhere(a.where, "brandId", brandId);
    a.create = stampCreate(a.create, brandId, model);
    guardUpdate(a.update, brandId, model);
    return a;
  }

  throw new TenantScopeViolationError(`${model}.${operation} is not supported by tenant scoping`);
}
