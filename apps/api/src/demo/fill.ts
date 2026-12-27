/**
 * Keeps the public demo's dashboard current: seeds the synthetic brand if it is missing, then has the
 * simulator send the orders since the newest one, answer as the customers and report the deliveries.
 * Runs once each time the free-tier container starts (docker/backend-start.sh).
 */
import { spawn } from "node:child_process";
import { join } from "node:path";
import { createPrismaClient, type PrismaClient } from "@ordershield/db";
import { generateApiKey } from "../api-keys/api-key-format";
import { SecretBox } from "../common/secret-box";
import { loadConfig } from "../config";
import { newWebhookSecret } from "../stores/stores.service";
import { repointLinks } from "./links";
import { fillPlan } from "./plan";
import { DEMO_SLUG, seedDemo } from "./seed-demo";

const STORE = "Simulator store (synthetic)";
const KEY = "Simulator (demo refresh)";
const config = loadConfig();

async function main(): Promise<void> {
  const prisma = createPrismaClient(config.DATABASE_URL);
  try {
    const viewer = { email: config.DEMO_VIEWER_EMAIL ?? "" };
    if (!(await prisma.user.findUnique({ where: viewer }))) await seedDemo(prisma);
    const brand = await prisma.brand.findUniqueOrThrow({ where: { slug: DEMO_SLUG } });
    const { PUBLIC_WEB_URL } = process.env;
    if (PUBLIC_WEB_URL) {
      const repointed = await repointLinks(prisma, brand.id, PUBLIC_WEB_URL);
      if (repointed) console.log(`Pointed ${repointed} customer links at ${PUBLIC_WEB_URL}`);
    }
    const newest = await prisma.order.findFirst({
      where: { brandId: brand.id },
      orderBy: { placedAt: "desc" },
      select: { placedAt: true },
    });
    const now = new Date();
    const plan = fillPlan(newest?.placedAt ?? null, now);
    if (!plan) return console.log("Demo orders are up to date");

    const credentials = await simulatorCredentials(prisma, brand.id);
    // The minute as the seed, kept to five digits for the order numbers: every refresh, even right after
    // an interrupted one, sends different orders.
    const seed = Math.floor(now.getTime() / 60_000) % 100_000;
    const args = ["-n", plan.count, "--seed", seed, "--days-ago", plan.days, "--rate", 4, "-q"];
    await simulate(["send", ...args.map(String)], credentials);
    await untilScored(prisma, brand.id);
    await simulate(["respond"], credentials);
    await simulate(["outcomes"], credentials);
  } finally {
    await prisma.$disconnect();
  }
}

/** The demo's simulator store, with a new API key that replaces the one from the last run. */
async function simulatorCredentials(prisma: PrismaClient, brandId: string) {
  const box = new SecretBox(config.DATA_ENCRYPTION_KEY);
  const store =
    (await prisma.store.findFirst({ where: { brandId, name: STORE, platform: "SIMULATOR" } })) ??
    (await prisma.store.create({
      data: {
        brandId,
        name: STORE,
        platform: "SIMULATOR",
        webhookSecretEnc: box.encrypt(newWebhookSecret()),
      },
    }));
  const { key, prefix, keyHash } = generateApiKey();
  await prisma.apiKey.deleteMany({ where: { brandId, name: KEY } });
  await prisma.apiKey.create({ data: { brandId, name: KEY, prefix, keyHash } });
  return {
    SIM_API_KEY: key,
    SIM_STORE_ID: store.id,
    SIM_WEBHOOK_SECRET: box.decrypt(store.webhookSecretEnc),
  };
}

function simulate(args: string[], credentials: Record<string, string>): Promise<void> {
  const cli = join(__dirname, "../../../simulator/dist/cli.js");
  const env = { ...process.env, ...credentials, API_URL: `http://127.0.0.1:${config.API_PORT}` };
  return new Promise((resolve, reject) => {
    // A few failed orders or replies make the CLI exit with 1; the demo is still worth refreshing.
    spawn(process.execPath, [cli, ...args], { env, stdio: "inherit" })
      .on("exit", () => resolve())
      .on("error", reject);
  });
}

/** Customers can only answer once the worker has scored the orders and written the messages. */
async function untilScored(prisma: PrismaClient, brandId: string): Promise<void> {
  for (let i = 0; i < 120; i++) {
    if ((await prisma.order.count({ where: { brandId, status: "RECEIVED" } })) === 0) return;
    await new Promise((resolve) => setTimeout(resolve, 5_000));
  }
}

main().catch((error: unknown) => {
  console.error("Demo refresh failed", error);
  process.exit(1);
});
