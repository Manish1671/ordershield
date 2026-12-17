#!/usr/bin/env node
import { Command } from "commander";
import { loadSimConfig, saveConfig, DEFAULT_CONFIG_PATH } from "./config-file";
import { pingApi } from "./ping";
import { sendOrders } from "./send";
import { setupSimulator } from "./setup";

const program = new Command()
  .name("ordershield-sim")
  .description(
    "Generates SYNTHETIC Indian D2C orders for OrderShield. All generated data is labelled synthetic.",
  )
  .option(
    "--api-url <url>",
    "OrderShield API base URL",
    process.env.API_URL ?? "http://localhost:4000",
  );

const apiUrl = () => program.opts<{ apiUrl: string }>().apiUrl;

function fail(error: unknown): void {
  console.error((error as Error).message ?? String(error));
  process.exitCode = 1;
}

program
  .command("ping")
  .description("Check that the API is reachable and healthy")
  .action(async () => {
    try {
      const health = await pingApi(apiUrl());
      console.log(JSON.stringify(health, null, 2));
      process.exitCode = health.status === "ok" ? 0 : 1;
    } catch (err) {
      console.error(`Could not reach API at ${apiUrl()}: ${(err as Error).message}`);
      process.exitCode = 1;
    }
  });

program
  .command("setup")
  .description("Sign in, create a simulator store + API key, and save them locally")
  .option("--email <email>", "dashboard user email", process.env.SEED_OWNER_EMAIL)
  .option("--password <password>", "dashboard user password", process.env.SEED_OWNER_PASSWORD)
  .option("--config <path>", "where to save credentials", DEFAULT_CONFIG_PATH)
  .action(async (opts: { email?: string; password?: string; config: string }) => {
    try {
      if (!opts.email || !opts.password) {
        throw new Error("Pass --email/--password or set SEED_OWNER_EMAIL/SEED_OWNER_PASSWORD");
      }
      const config = await setupSimulator(apiUrl(), opts.email, opts.password);
      saveConfig(config, opts.config);
      console.log(`Created store ${config.storeId}; credentials saved to ${opts.config}`);
    } catch (err) {
      fail(err);
    }
  });

program
  .command("send")
  .description("Generate synthetic orders and post them to the order webhook")
  .option("-n, --count <n>", "number of orders", "50")
  .option("--seed <n>", "run seed (same seed + index = same order)", "42")
  .option("--from <n>", "index of the first order", "0")
  .option("--rate <n>", "orders per second (0 = unpaced)", "5")
  .option("--concurrency <n>", "max requests in flight", "4")
  .option("--cod-share <x>", "share of genuine buyers paying COD (0-1)", "0.65")
  .option("--days-ago <n>", "place the first order this many days in the past", "0")
  .option("--config <path>", "credentials file", DEFAULT_CONFIG_PATH)
  .option("-q, --quiet", "only print the summary")
  .action(
    async (opts: {
      count: string;
      seed: string;
      from: string;
      rate: string;
      concurrency: string;
      codShare: string;
      daysAgo: string;
      config: string;
      quiet?: boolean;
    }) => {
      try {
        const config = loadSimConfig(apiUrl(), opts.config);
        const summary = await sendOrders(
          config,
          {
            count: Number(opts.count),
            seed: Number(opts.seed),
            from: Number(opts.from),
            rate: Number(opts.rate),
            concurrency: Math.max(1, Number(opts.concurrency)),
            codShare: Number(opts.codShare),
            startAt: new Date(Date.now() - Number(opts.daysAgo) * 86_400_000),
          },
          (order, outcome) => {
            if (!opts.quiet) {
              const p = order.payload;
              console.log(
                `${p.externalId}  ${p.paymentMethod.padEnd(7)} ₹${(p.amountPaise / 100).toFixed(0).padStart(6)}  ${order.city.city.padEnd(12)} ${order.persona.padEnd(14)} ${outcome}`,
              );
            }
          },
        );
        console.log(
          `\nSent ${summary.sent} synthetic orders in ${summary.seconds.toFixed(1)}s: ` +
            `${summary.created} created, ${summary.duplicates} duplicates, ${summary.failed} failed. ` +
            `COD ${summary.cod}. Personas ${JSON.stringify(summary.byPersona)}`,
        );
        if (summary.failed > 0) process.exitCode = 1;
      } catch (err) {
        fail(err);
      }
    },
  );

void program.parseAsync();
