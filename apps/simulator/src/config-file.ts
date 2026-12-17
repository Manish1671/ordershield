import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import type { SimConfig } from "./client";

/**
 * Where `setup` saves the simulator's store credentials. Gitignored (it holds a webhook secret
 * and API key for a local synthetic brand). Env vars override it, for containers.
 */
export const DEFAULT_CONFIG_PATH = resolve(process.env.SIM_CONFIG ?? ".sim/config.json");

export function saveConfig(config: SimConfig, path = DEFAULT_CONFIG_PATH): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
}

export function loadSimConfig(apiUrl: string, path = DEFAULT_CONFIG_PATH): SimConfig {
  const file: Partial<SimConfig> = existsSync(path)
    ? (JSON.parse(readFileSync(path, "utf8")) as Partial<SimConfig>)
    : {};
  const config = {
    apiUrl: process.env.API_URL ?? file.apiUrl ?? apiUrl,
    apiKey: process.env.SIM_API_KEY ?? file.apiKey,
    storeId: process.env.SIM_STORE_ID ?? file.storeId,
    webhookSecret: process.env.SIM_WEBHOOK_SECRET ?? file.webhookSecret,
  };
  if (!config.apiKey || !config.storeId || !config.webhookSecret) {
    throw new Error(
      `No simulator credentials. Run \`ordershield-sim setup\` first (writes ${path}), ` +
        "or set SIM_API_KEY, SIM_STORE_ID and SIM_WEBHOOK_SECRET.",
    );
  }
  return config as SimConfig;
}
