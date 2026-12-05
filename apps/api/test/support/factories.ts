import { randomBytes } from "node:crypto";
import { createPrismaClient } from "../../src/prisma/prisma";
import type { PrismaClient } from "../../src/generated/prisma/client";

/** Unscoped client for arranging test data across brands. */
export function systemClient(): PrismaClient {
  return createPrismaClient(process.env.DATABASE_URL as string);
}

export const uniq = (): string => randomBytes(4).toString("hex");

/** A synthetic brand with one store, customer, address, order (with item, event, assessment, outcome) and API key. */
export async function seedBrand(prisma: PrismaClient, label: string) {
  const u = uniq();
  const brand = await prisma.brand.create({
    data: { name: `${label} (synthetic)`, slug: `${label}-${u}` },
  });
  const brandId = brand.id;
  const store = await prisma.store.create({
    data: { brandId, name: `${label} store`, platform: "SIMULATOR", webhookSecretEnc: "test" },
  });
  const customer = await prisma.customer.create({
    data: {
      brandId,
      phoneE164: `+9198${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`,
    },
  });
  const address = await prisma.address.create({
    data: {
      brandId,
      customerId: customer.id,
      line1: "12 MG Road",
      landmark: "near hanuman mandir",
      city: "Pune",
      state: "MH",
      pincode: "411001",
    },
  });
  const order = await prisma.order.create({
    data: {
      brandId,
      storeId: store.id,
      customerId: customer.id,
      shippingAddressId: address.id,
      externalId: `ext-${u}`,
      amountPaise: 149_900,
      paymentMethod: "COD",
      placedAt: new Date(),
      items: { create: [{ name: "Kurta", quantity: 1, unitPricePaise: 149_900 }] },
      events: { create: [{ type: "order.received", actorType: "SYSTEM" }] },
      riskAssessments: {
        create: [{ score: 72, band: "HIGH", reasons: [], modelVersion: "test" }],
      },
    },
  });
  await prisma.outcome.create({
    data: { brandId, orderId: order.id, status: "RTO", source: "test", occurredAt: new Date() },
  });
  const apiKey = await prisma.apiKey.create({
    data: { brandId, name: "test", prefix: `osk_${u}${u.slice(0, 4)}`, keyHash: `hash-${u}` },
  });
  return { brand, store, customer, address, order, apiKey };
}
