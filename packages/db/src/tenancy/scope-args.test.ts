import { describe, expect, it } from "vitest";
import { scopeArgs, TenantScopeViolationError } from "./scope-args";

const A = "brand-a";

describe("scopeArgs", () => {
  it.each([
    "findUnique",
    "findFirst",
    "findMany",
    "count",
    "aggregate",
    "groupBy",
    "update",
    "updateMany",
    "delete",
    "deleteMany",
  ])("adds brandId to where for %s", (op) => {
    expect(scopeArgs("Order", op, { where: { id: "o1" } }, A).where).toEqual({
      id: "o1",
      AND: [{ brandId: A }],
    });
  });

  it("scopes a query with no where at all", () => {
    expect(scopeArgs("Order", "findMany", undefined, A).where).toEqual({ AND: [{ brandId: A }] });
  });

  it("keeps an existing AND (object or array) and appends the tenant filter", () => {
    expect(
      scopeArgs("Order", "findMany", { where: { AND: { status: "RECEIVED" } } }, A).where,
    ).toEqual({
      AND: [{ status: "RECEIVED" }, { brandId: A }],
    });
    expect(scopeArgs("Order", "findMany", { where: { AND: [{ a: 1 }] } }, A).where).toEqual({
      AND: [{ a: 1 }, { brandId: A }],
    });
  });

  it("cannot be widened by an OR or by a caller-supplied brandId", () => {
    const where = scopeArgs(
      "Order",
      "findMany",
      { where: { OR: [{ brandId: "brand-b" }, { brandId: A }] } },
      A,
    ).where;
    expect(where).toEqual({ OR: [{ brandId: "brand-b" }, { brandId: A }], AND: [{ brandId: A }] });
  });

  it("scopes the Brand model by its id", () => {
    expect(scopeArgs("Brand", "findMany", {}, A).where).toEqual({ AND: [{ id: A }] });
  });

  it("refuses to create brands through the tenant client", () => {
    expect(() => scopeArgs("Brand", "create", { data: { name: "x" } }, A)).toThrow(
      TenantScopeViolationError,
    );
  });

  it("stamps brandId on create, createMany and upsert", () => {
    expect(scopeArgs("Customer", "create", { data: { phoneE164: "+91" } }, A).data).toEqual({
      phoneE164: "+91",
      brandId: A,
    });
    expect(scopeArgs("Customer", "createMany", { data: [{ x: 1 }, { x: 2 }] }, A).data).toEqual([
      { x: 1, brandId: A },
      { x: 2, brandId: A },
    ]);
    const upsert = scopeArgs(
      "Customer",
      "upsert",
      { where: { id: "c" }, create: {}, update: {} },
      A,
    );
    expect(upsert.create).toEqual({ brandId: A });
    expect(upsert.where).toEqual({ id: "c", AND: [{ brandId: A }] });
  });

  it("rejects creating a row for another brand", () => {
    expect(() => scopeArgs("Customer", "create", { data: { brandId: "brand-b" } }, A)).toThrow(
      TenantScopeViolationError,
    );
    expect(() =>
      scopeArgs("Customer", "create", { data: { brand: { connect: { id: "brand-b" } } } }, A),
    ).toThrow(TenantScopeViolationError);
  });

  it("rejects moving a row to another brand", () => {
    expect(() =>
      scopeArgs("Order", "update", { where: { id: "o" }, data: { brandId: "brand-b" } }, A),
    ).toThrow(TenantScopeViolationError);
    expect(() =>
      scopeArgs("Order", "upsert", { where: { id: "o" }, create: {}, update: { brandId: "b" } }, A),
    ).toThrow(TenantScopeViolationError);
  });

  it("refuses operations it does not know", () => {
    expect(() => scopeArgs("Order", "somethingNew", {}, A)).toThrow(TenantScopeViolationError);
  });
});
