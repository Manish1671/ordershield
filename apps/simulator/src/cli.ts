#!/usr/bin/env node
import { Command } from "commander";
import { loadSimConfig, saveConfig, DEFAULT_CONFIG_PATH } from "./config-file";
import { runLoadTest } from "./load";
import { reportOutcomes } from "./outcomes";
import { pingApi } from "./ping";
import { openLinks, respondToLinks } from "./respond";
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
  .option(
    "--days-ago <n>",
    "spread the orders evenly from this many days ago until now (0 = all placed now)",
    "0",
  )
  .option("--span-days <n>", "spread over this many days instead (default: --days-ago)")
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
      spanDays?: string;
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
            firstIndex: Number(opts.from),
            spacingMs:
              (Number(opts.spanDays ?? opts.daysAgo) * 86_400_000) /
              Math.max(1, Number(opts.count)),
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

program
  .command("load")
  .description("load-test ingestion: unpaced signed orders, latency percentiles, worker drain time")
  .option("-n, --count <n>", "number of orders", "1000")
  .option("--concurrency <n>", "max requests in flight", "32")
  .option("--seed <n>", "run seed", "4242")
  .option("--from <n>", "index of the first order", "0")
  .option("--worker-url <url>", "worker health/metrics address", "http://localhost:4100")
  .option("--drain-timeout <s>", "how long to wait for the worker", "300")
  .option("--json", "print the report as JSON")
  .option("--config <path>", "credentials file", DEFAULT_CONFIG_PATH)
  .action(
    async (opts: {
      count: string;
      concurrency: string;
      seed: string;
      from: string;
      workerUrl: string;
      drainTimeout: string;
      json?: boolean;
      config: string;
    }) => {
      try {
        const config = loadSimConfig(apiUrl(), opts.config);
        const count = Number(opts.count);
        const report = await runLoadTest(config, {
          count,
          seed: Number(opts.seed),
          from: Number(opts.from),
          concurrency: Math.max(1, Number(opts.concurrency)),
          codShare: 0.65,
          startAt: new Date(Date.now() - 86_400_000),
          firstIndex: Number(opts.from),
          spacingMs: 86_400_000 / Math.max(1, count),
          workerUrl: opts.workerUrl,
          drainTimeoutMs: Number(opts.drainTimeout) * 1000,
        });
        if (opts.json) {
          console.log(JSON.stringify(report, null, 2));
        } else {
          const ms = (n: number) => `${n.toFixed(0)} ms`;
          console.log(
            `Webhook: ${report.orders} synthetic orders at concurrency ${report.concurrency} in ` +
              `${report.sendSeconds.toFixed(1)}s (${report.requestsPerSecond.toFixed(0)} req/s), ` +
              `${report.created} created, ${report.failed} failed. Latency p50 ${ms(report.latencyMs.p50)}, ` +
              `p95 ${ms(report.latencyMs.p95)}, p99 ${ms(report.latencyMs.p99)}, max ${ms(report.latencyMs.max)}.`,
          );
          const p = report.pipeline;
          console.log(
            p
              ? `Pipeline: ${p.scored} scored (${p.errors} job errors) within ${p.drainSeconds.toFixed(1)}s of the ` +
                  `first request, ${p.ordersPerSecond.toFixed(0)} orders/s end to end, ${ms(p.avgJobMs)} average job.`
              : "Pipeline: worker metrics not reachable; only webhook numbers measured.",
          );
        }
        if (report.failed > 0) process.exitCode = 1;
      } catch (err) {
        fail(err);
      }
    },
  );

program
  .command("outcomes")
  .description(
    "Act as the courier: report a SYNTHETIC delivered/RTO outcome for this store's orders that are cleared to ship",
  )
  .option("--limit <n>", "maximum orders to report", "10000")
  .option("--concurrency <n>", "max requests in flight", "8")
  .option("--config <path>", "credentials file", DEFAULT_CONFIG_PATH)
  .action(async (opts: { limit: string; concurrency: string; config: string }) => {
    try {
      const config = loadSimConfig(apiUrl(), opts.config);
      const s = await reportOutcomes(config, {
        limit: Number(opts.limit),
        concurrency: Number(opts.concurrency),
      });
      console.log(
        `Reported ${s.delivered + s.rto} synthetic outcomes: ${s.delivered} delivered, ${s.rto} RTO ` +
          `(${s.skipped} skipped, ${s.failed} failed).`,
      );
      for (const [persona, c] of Object.entries(s.byPersona)) {
        const n = c.delivered + c.rto;
        console.log(
          `  ${persona.padEnd(15)} ${String(n).padStart(5)} shipped, RTO ${((c.rto / n) * 100).toFixed(1)}%`,
        );
      }
      if (s.failed > 0) process.exitCode = 1;
    } catch (err) {
      fail(err);
    }
  });

program
  .command("respond")
  .description(
    "Act as the customers: answer verification links (newest 200 messages) with SYNTHETIC replies",
  )
  .option("--email <email>", "dashboard user email", process.env.SEED_OWNER_EMAIL)
  .option("--password <password>", "dashboard user password", process.env.SEED_OWNER_PASSWORD)
  .option("--concurrency <n>", "max customers at once", "4")
  .action(async (opts: { email?: string; password?: string; concurrency: string }) => {
    try {
      if (!opts.email || !opts.password) {
        throw new Error("Pass --email/--password or set SEED_OWNER_EMAIL/SEED_OWNER_PASSWORD");
      }
      const links = await openLinks(apiUrl(), opts.email, opts.password);
      const s = await respondToLinks(apiUrl(), links, Number(opts.concurrency));
      console.log(
        `${s.considered} synthetic customers: ${s.confirmed} confirmed, ${s.addressFixed} fixed their ` +
          `address, ${s.paidOnline} paid online (mock), ${s.cancelled} cancelled, ${s.ignored} ignored ` +
          `it, ${s.alreadyClosed} already closed, ${s.failed} failed.`,
      );
      if (s.failed > 0) process.exitCode = 1;
    } catch (err) {
      fail(err);
    }
  });

void program.parseAsync();
