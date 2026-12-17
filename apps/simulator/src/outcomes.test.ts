import { describe, expect, it } from "vitest";
import { CITIES } from "./data";
import { generateOrder } from "./generator";
import { decideOutcome, rtoProbability } from "./outcomes";

const city = CITIES[0]!;

describe("synthetic outcomes", () => {
  it("risky personas, bad addresses and COD raise the simulated RTO probability", () => {
    const base = {
      city: { ...city, rtoFactor: 1 },
      addressQuality: "good",
      paymentMethod: "COD",
      addressUpdated: false,
    } as const;
    const genuine = rtoProbability({ ...base, persona: "genuine" });
    expect(rtoProbability({ ...base, persona: "prankster" })).toBeGreaterThan(genuine);
    expect(rtoProbability({ ...base, persona: "genuine", addressQuality: "poor" })).toBeGreaterThan(
      genuine,
    );
    expect(rtoProbability({ ...base, persona: "genuine", paymentMethod: "PREPAID" })).toBeLessThan(
      genuine,
    );
    expect(rtoProbability({ ...base, persona: "prankster", city: { ...city, rtoFactor: 9 } })).toBe(
      0.95,
    );
  });

  it("is deterministic per order and ignores non-simulator ids", () => {
    const order = generateOrder(7, {
      seed: 3,
      codShare: 0.65,
      startAt: new Date("2026-12-01T00:00:00Z"),
    });
    const ready = {
      id: "x",
      storeId: "s",
      externalId: order.payload.externalId,
      status: "APPROVED" as const,
      paymentMethod: "COD" as const,
      amountPaise: order.payload.amountPaise,
      placedAt: order.payload.placedAt,
      pincode: order.payload.shippingAddress.pincode,
      addressUpdated: false,
    };
    const a = decideOutcome(ready);
    expect(a).toEqual(decideOutcome(ready));
    expect(a?.persona).toBe(order.persona);
    expect(new Date(a!.occurredAt).getTime()).toBeGreaterThan(
      new Date(order.payload.placedAt).getTime(),
    );
    expect(decideOutcome({ ...ready, externalId: "shopify-123" })).toBeNull();
  });

  it("over many orders, simulated RTO rates follow the personas", () => {
    const counts: Record<string, { n: number; rto: number }> = {};
    for (let i = 0; i < 3000; i++) {
      const o = generateOrder(i, {
        seed: 11,
        codShare: 0.65,
        startAt: new Date("2026-12-01T00:00:00Z"),
      });
      const r = decideOutcome({
        id: String(i),
        storeId: "s",
        externalId: o.payload.externalId,
        status: "APPROVED",
        paymentMethod: o.payload.paymentMethod,
        amountPaise: o.payload.amountPaise,
        placedAt: o.payload.placedAt,
        pincode: o.payload.shippingAddress.pincode,
        addressUpdated: false,
      })!;
      const c = (counts[o.persona] ??= { n: 0, rto: 0 });
      c.n++;
      if (r.status === "RTO") c.rto++;
    }
    const rate = (p: string) => counts[p]!.rto / counts[p]!.n;
    expect(rate("prankster")).toBeGreaterThan(rate("impulsive"));
    expect(rate("impulsive")).toBeGreaterThan(rate("genuine"));
  });
});
