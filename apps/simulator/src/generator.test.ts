import { OrderWebhookPayloadSchema } from "@ordershield/shared";
import { describe, expect, it } from "vitest";
import { externalIdFor, generateOrder, parseExternalId } from "./generator";

const opts = { seed: 7, codShare: 0.65, startAt: new Date("2026-12-01T10:00:00Z") };

describe("synthetic order generator", () => {
  it("is deterministic per (seed, index)", () => {
    expect(generateOrder(3, opts)).toEqual(generateOrder(3, opts));
    expect(generateOrder(3, opts).payload).not.toEqual(generateOrder(4, opts).payload);
  });

  it("produces payloads the webhook schema accepts, labelled synthetic", () => {
    for (let i = 0; i < 300; i++) {
      const { payload } = generateOrder(i, opts);
      const parsed = OrderWebhookPayloadSchema.safeParse(payload);
      if (!parsed.success) throw new Error(`order ${i}: ${parsed.error.message}`);
      expect(payload.externalId).toMatch(/^SIM-/);
      expect(payload.items.every((item) => item.name.includes("(synthetic)"))).toBe(true);
      const itemsTotal = payload.items.reduce((s, x) => s + x.quantity * x.unitPricePaise, 0);
      expect(payload.amountPaise).toBeGreaterThanOrEqual(itemsTotal);
    }
  });

  it("mixes personas, payment methods and address qualities", () => {
    const orders = Array.from({ length: 500 }, (_, i) => generateOrder(i, opts));
    const personas = new Set(orders.map((o) => o.persona));
    expect(personas).toEqual(new Set(["genuine", "impulsive", "prankster", "serial_refuser"]));
    const cod = orders.filter((o) => o.payload.paymentMethod === "COD").length / orders.length;
    expect(cod).toBeGreaterThan(0.55);
    expect(cod).toBeLessThan(0.85);
    expect(new Set(orders.map((o) => o.addressQuality)).size).toBe(3);
  });

  it("repeats some customers (returning buyers share phones)", () => {
    const phones = Array.from(
      { length: 400 },
      (_, i) => generateOrder(i, opts).payload.customer.phone,
    );
    const normalized = phones.map((p) => p.replace(/\D/g, "").slice(-10));
    expect(new Set(normalized).size).toBeLessThan(normalized.length);
  });

  it("encodes seed and index in the external id", () => {
    expect(parseExternalId(externalIdFor(42, 17))).toEqual({ seed: 42, index: 17 });
    expect(parseExternalId("SHOP-1")).toBeNull();
  });
});

describe("placement times", () => {
  it("are spaced from the run's first index and never in the future", () => {
    const startAt = new Date(Date.now() - 10 * 86_400_000);
    const opts = { seed: 9, codShare: 0.6, startAt, firstIndex: 1000, spacingMs: 86_400_000 };
    const first = new Date(generateOrder(1000, opts).payload.placedAt).getTime();
    const tenth = new Date(generateOrder(1009, opts).payload.placedAt).getTime();
    expect(first - startAt.getTime()).toBeLessThan(60_001);
    expect(tenth - first).toBeGreaterThan(8 * 86_400_000);
    expect(new Date(generateOrder(1100, opts).payload.placedAt).getTime()).toBeLessThanOrEqual(
      Date.now(),
    );
  });
});
