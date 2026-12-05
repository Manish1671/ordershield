import "reflect-metadata";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "../src/generated/prisma/client";
import { TenantScopeViolationError } from "../src/tenancy/scope-args";
import { runInTenant, TenantContextMissingError } from "../src/tenancy/tenant-context";
import { withTenantScope } from "../src/tenancy/tenant-scope.extension";
import { seedBrand, systemClient } from "./support/factories";

/**
 * Proves, against a real Postgres, that the tenant-scoped client run as brand A can never read,
 * count, change or delete brand B's rows, and that the database rejects cross-brand references.
 */
describe("tenant isolation", () => {
  let system: PrismaClient;
  let db: ReturnType<typeof withTenantScope>;
  let a: Awaited<ReturnType<typeof seedBrand>>;
  let b: Awaited<ReturnType<typeof seedBrand>>;
  const asA = <T>(fn: () => Promise<T>) => runInTenant(a.brand.id, fn);

  beforeAll(async () => {
    system = systemClient();
    db = withTenantScope(system);
    a = await seedBrand(system, "brand-a");
    b = await seedBrand(system, "brand-b");
  });

  afterAll(async () => {
    await system.$disconnect();
  });

  // Every tenant-owned model, with the id of brand B's row (or a lookup for it).
  const models = () =>
    [
      ["store", b.store.id],
      ["customer", b.customer.id],
      ["address", b.address.id],
      ["order", b.order.id],
      ["apiKey", b.apiKey.id],
    ] as const;

  it("refuses to run any tenant query without a tenant context", async () => {
    await expect(db.order.findMany()).rejects.toThrow(TenantContextMissingError);
    await expect(db.brand.findMany()).rejects.toThrow(TenantContextMissingError);
  });

  it("findMany and count only see the current brand's rows, for every model", async () => {
    await asA(async () => {
      for (const delegate of [
        db.store,
        db.customer,
        db.address,
        db.order,
        db.orderItem,
        db.riskAssessment,
        db.orderEvent,
        db.outcome,
        db.apiKey,
      ] as unknown as Array<{
        findMany(): Promise<Array<{ brandId: string }>>;
        count(): Promise<number>;
      }>) {
        const rows = await delegate.findMany();
        expect(rows.length).toBeGreaterThan(0);
        expect(rows.every((r) => r.brandId === a.brand.id)).toBe(true);
      }
      expect(await db.order.count({ where: { brandId: b.brand.id } })).toBe(0);
    });
  });

  it("findUnique by brand B's primary key returns null", async () => {
    await asA(async () => {
      for (const [model, id] of models()) {
        const delegate = db[model] as unknown as { findUnique(a: object): Promise<unknown> };
        expect(await delegate.findUnique({ where: { id } }), model).toBeNull();
      }
    });
  });

  it("findUnique by brand B's other unique keys returns null", async () => {
    await asA(async () => {
      expect(
        await db.order.findUnique({
          where: { storeId_externalId: { storeId: b.store.id, externalId: b.order.externalId } },
        }),
      ).toBeNull();
      expect(
        await db.customer.findUnique({
          where: { brandId_phoneE164: { brandId: b.brand.id, phoneE164: b.customer.phoneE164 } },
        }),
      ).toBeNull();
    });
  });

  it("an explicit brandId filter or OR cannot widen the scope", async () => {
    await asA(async () => {
      expect(await db.order.findMany({ where: { brandId: b.brand.id } })).toEqual([]);
      const rows = await db.order.findMany({
        where: { OR: [{ brandId: b.brand.id }, { id: b.order.id }] },
      });
      expect(rows).toEqual([]);
    });
  });

  it("includes never pull in another brand's children", async () => {
    await asA(async () => {
      const orders = await db.order.findMany({
        include: {
          items: true,
          events: true,
          riskAssessments: true,
          outcome: true,
          customer: true,
        },
      });
      for (const o of orders) {
        expect(o.customer.brandId).toBe(a.brand.id);
        for (const child of [...o.items, ...o.events, ...o.riskAssessments]) {
          expect(child.brandId).toBe(a.brand.id);
        }
      }
    });
  });

  it("the Brand model only exposes the current brand", async () => {
    await asA(async () => {
      expect((await db.brand.findMany()).map((x) => x.id)).toEqual([a.brand.id]);
      expect(await db.brand.findUnique({ where: { id: b.brand.id } })).toBeNull();
    });
  });

  it("aggregate and groupBy only cover the current brand", async () => {
    await asA(async () => {
      const agg = await db.order.aggregate({ _count: true });
      expect(agg._count).toBe(await system.order.count({ where: { brandId: a.brand.id } }));
      const groups = await db.order.groupBy({ by: ["brandId"], _count: true });
      expect(groups.map((g) => g.brandId)).toEqual([a.brand.id]);
    });
  });

  it("update and delete of brand B's rows fail and change nothing", async () => {
    await asA(async () => {
      await expect(
        db.order.update({ where: { id: b.order.id }, data: { status: "CANCELLED" } }),
      ).rejects.toMatchObject({ code: "P2025" });
      await expect(db.apiKey.delete({ where: { id: b.apiKey.id } })).rejects.toMatchObject({
        code: "P2025",
      });
      expect(
        (await db.order.updateMany({ where: { id: b.order.id }, data: { status: "CANCELLED" } }))
          .count,
      ).toBe(0);
      expect((await db.apiKey.deleteMany({ where: { id: b.apiKey.id } })).count).toBe(0);
    });
    const order = await system.order.findUniqueOrThrow({ where: { id: b.order.id } });
    expect(order.status).toBe("RECEIVED");
    expect(await system.apiKey.findUnique({ where: { id: b.apiKey.id } })).not.toBeNull();
  });

  it("upsert on brand B's row cannot touch it", async () => {
    await asA(async () => {
      await expect(
        db.customer.upsert({
          where: { id: b.customer.id },
          create: { brandId: a.brand.id, phoneE164: b.customer.phoneE164 },
          update: { name: "hijacked" },
        }),
      ).resolves.toMatchObject({ brandId: a.brand.id });
    });
    const original = await system.customer.findUniqueOrThrow({ where: { id: b.customer.id } });
    expect(original.name).toBeNull();
  });

  it("creates are stamped with the current brand, and writing for brand B is refused", async () => {
    await asA(async () => {
      const created = await db.customer.create({
        data: { brandId: a.brand.id, phoneE164: "+919000000001" },
      });
      expect(created.brandId).toBe(a.brand.id);
      await expect(
        db.customer.create({ data: { brandId: b.brand.id, phoneE164: "+919000000002" } }),
      ).rejects.toThrow(TenantScopeViolationError);
      await expect(
        db.order.update({ where: { id: a.order.id }, data: { brandId: b.brand.id } }),
      ).rejects.toThrow(TenantScopeViolationError);
    });
  });

  it("raw SQL is refused on the tenant client", async () => {
    await asA(async () => {
      await expect(db.$queryRaw`SELECT 1`).rejects.toThrow(TenantScopeViolationError);
    });
  });

  it("the database rejects an order that references another brand's store, customer or address", async () => {
    // Even the unscoped client cannot create a cross-brand reference: composite FKs forbid it.
    await expect(
      system.order.create({
        data: {
          brandId: a.brand.id,
          storeId: b.store.id,
          customerId: a.customer.id,
          shippingAddressId: a.address.id,
          externalId: "cross-brand",
          amountPaise: 100,
          paymentMethod: "COD",
          placedAt: new Date(),
        },
      }),
    ).rejects.toMatchObject({ code: "P2003" });
    await expect(
      system.orderEvent.create({
        data: { brandId: a.brand.id, orderId: b.order.id, type: "x", actorType: "SYSTEM" },
      }),
    ).rejects.toMatchObject({ code: "P2003" });
  });

  it("order events are append-only in the database", async () => {
    await expect(
      system.orderEvent.updateMany({ where: { orderId: a.order.id }, data: { type: "edited" } }),
    ).rejects.toThrow(/append-only/);
  });

  it("CHECK constraints reject out-of-range values", async () => {
    await expect(
      system.riskAssessment.create({
        data: {
          brandId: a.brand.id,
          orderId: a.order.id,
          score: 101,
          band: "HIGH",
          reasons: [],
          modelVersion: "t",
        },
      }),
    ).rejects.toThrow();
  });

  it("concurrent requests for different brands keep separate contexts", async () => {
    const [ra, rb] = await Promise.all([
      runInTenant(a.brand.id, async () => {
        await new Promise((r) => setTimeout(r, 20));
        return db.brand.findMany();
      }),
      runInTenant(b.brand.id, () => db.brand.findMany()),
    ]);
    expect(ra.map((x) => x.id)).toEqual([a.brand.id]);
    expect(rb.map((x) => x.id)).toEqual([b.brand.id]);
  });
});
