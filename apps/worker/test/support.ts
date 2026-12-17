import "reflect-metadata";
import { BullModule, getQueueToken } from "@nestjs/bullmq";
import { Global, Module } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { createPrismaClient, type PrismaClient } from "@ordershield/db";
import {
  DEFAULT_RULES,
  QUEUES,
  type RiskScoreRequest,
  type RiskScoreResponse,
  RuleInputSchema,
} from "@ordershield/shared";
import type { Queue } from "bullmq";
import { randomBytes } from "node:crypto";
import { loadConfig, redisConnectionFromUrl, WORKER_CONFIG } from "../src/config";
import { DbModule } from "../src/db/db.module";
import { RISK_CLIENT, type RiskClient } from "../src/risk/risk.client";
import { CoreModule } from "../src/worker.module";

export const uniq = (): string => randomBytes(4).toString("hex");

/** Risk client double: returns whatever the test sets, and records requests. */
export class FakeRiskClient implements RiskClient {
  requests: RiskScoreRequest[] = [];
  next: Partial<RiskScoreResponse> = {};

  async score(request: RiskScoreRequest): Promise<RiskScoreResponse> {
    this.requests.push(request);
    return {
      score: 20,
      band: "LOW",
      reasons: [{ code: "PREPAID", message: "Paid online", weight: -10 }],
      addressQuality: { score: 90, issues: [] },
      features: { is_cod: request.order.paymentMethod === "COD" },
      modelVersion: "test",
      ...this.next,
    };
  }
}

@Global()
@Module({
  providers: [{ provide: WORKER_CONFIG, useFactory: () => loadConfig() }],
  exports: [WORKER_CONFIG],
})
class TestConfigModule {}

/** The worker's services without its queue consumers, so tests drive each step directly. */
export async function createWorkerTestModule(risk: FakeRiskClient) {
  const config = loadConfig();
  const moduleRef = await Test.createTestingModule({
    imports: [
      TestConfigModule,
      BullModule.forRoot({
        connection: redisConnectionFromUrl(config.REDIS_URL),
        prefix: config.QUEUE_PREFIX,
      }),
      DbModule,
      CoreModule,
    ],
  })
    .overrideProvider(RISK_CLIENT)
    .useValue(risk)
    .compile();
  await moduleRef.init();
  return {
    moduleRef,
    messagesQueue: moduleRef.get<Queue>(getQueueToken(QUEUES.messages)),
  };
}

export function systemClient(): PrismaClient {
  return createPrismaClient(process.env.DATABASE_URL as string);
}

/** A synthetic brand with the default rules, a store and helpers to add orders. */
export async function seedBrand(prisma: PrismaClient, settings: object = {}) {
  const u = uniq();
  const brand = await prisma.brand.create({
    data: { name: `Worker test ${u} (synthetic)`, slug: `worker-${u}`, settings },
  });
  for (const rule of DEFAULT_RULES) {
    const r = RuleInputSchema.parse(rule);
    await prisma.rule.create({
      data: {
        brandId: brand.id,
        name: r.name,
        description: r.description ?? null,
        priority: r.priority,
        enabled: r.enabled,
        stopOnMatch: r.stopOnMatch,
        conditions: r.conditions as object,
        actions: r.actions as object[],
      },
    });
  }
  const store = await prisma.store.create({
    data: { brandId: brand.id, name: "s", platform: "SIMULATOR", webhookSecretEnc: "x" },
  });

  async function addOrder(
    opts: {
      phone?: string;
      pincode?: string;
      paymentMethod?: "COD" | "PREPAID";
      amountPaise?: number;
      email?: string | null;
      outcome?: "DELIVERED" | "RTO";
    } = {},
  ) {
    const phoneE164 =
      opts.phone ?? `+9198${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
    const customer = await prisma.customer.upsert({
      where: { brandId_phoneE164: { brandId: brand.id, phoneE164 } },
      create: {
        brandId: brand.id,
        phoneE164,
        name: "Asha Verma",
        email: opts.email === undefined ? "asha@example.test" : opts.email,
      },
      update: {},
    });
    const address = await prisma.address.create({
      data: {
        brandId: brand.id,
        customerId: customer.id,
        line1: "Flat 2, Lake View",
        city: "Patna",
        state: "Bihar",
        pincode: opts.pincode ?? "800001",
      },
    });
    const order = await prisma.order.create({
      data: {
        brandId: brand.id,
        storeId: store.id,
        customerId: customer.id,
        shippingAddressId: address.id,
        externalId: `ext-${uniq()}`,
        orderNumber: "#T-1",
        amountPaise: opts.amountPaise ?? 199_900,
        paymentMethod: opts.paymentMethod ?? "COD",
        placedAt: new Date(),
        items: {
          create: [
            { name: "Kurta (synthetic)", quantity: 1, unitPricePaise: opts.amountPaise ?? 199_900 },
          ],
        },
      },
    });
    if (opts.outcome) {
      await prisma.outcome.create({
        data: {
          brandId: brand.id,
          orderId: order.id,
          status: opts.outcome,
          source: "test",
          occurredAt: new Date(),
        },
      });
    }
    return order;
  }

  return { brand, store, addOrder };
}
