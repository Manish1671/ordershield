#!/usr/bin/env node
import { Command } from "commander";
import { pingApi } from "./ping";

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

program
  .command("ping")
  .description("Check that the API is reachable and healthy")
  .action(async () => {
    const { apiUrl } = program.opts<{ apiUrl: string }>();
    try {
      const health = await pingApi(apiUrl);
      console.log(JSON.stringify(health, null, 2));
      process.exitCode = health.status === "ok" ? 0 : 1;
    } catch (err) {
      console.error(`Could not reach API at ${apiUrl}: ${(err as Error).message}`);
      process.exitCode = 1;
    }
  });

// `send` (synthetic order generation + webhook delivery) arrives in Phase 2.

void program.parseAsync();
