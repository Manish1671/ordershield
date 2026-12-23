import { runInTenant } from "@ordershield/db";
import type { Queue } from "bullmq";
import { describe, expect, it } from "vitest";
import type { TenantPrisma } from "../prisma/prisma";
import { OrderIngestionService } from "./order-ingestion.service";

describe("enqueueScoring", () => {
  it("gives up on an unresponsive queue instead of holding the webhook open", async () => {
    const hangingQueue = { add: () => new Promise(() => undefined) } as unknown as Queue;
    const service = new OrderIngestionService({} as TenantPrisma, hangingQueue);
    const started = Date.now();
    await runInTenant("brand-1", () => service.enqueueScoring("order-1"));
    expect(Date.now() - started).toBeLessThan(3000);
  });
});
