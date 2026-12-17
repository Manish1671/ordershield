import type { CreatedApiKey, StoreWithSecret } from "@ordershield/shared";
import { DashboardSession, type SimConfig } from "./client";

/**
 * Signs in as a dashboard user and creates a SIMULATOR store plus an API key for it, returning
 * the credentials the `send` command needs.
 */
export async function setupSimulator(
  apiUrl: string,
  email: string,
  password: string,
  fetchFn: typeof fetch = fetch,
): Promise<SimConfig> {
  const session = new DashboardSession(apiUrl, fetchFn);
  await session.request("POST", "/auth/login", { email, password });
  const store = await session.request<StoreWithSecret>("POST", "/stores", {
    name: "Simulator store (synthetic)",
    platform: "SIMULATOR",
  });
  const key = await session.request<CreatedApiKey>("POST", "/api-keys", {
    name: "Simulator (synthetic orders)",
  });
  return { apiUrl, apiKey: key.key, storeId: store.id, webhookSecret: store.webhookSecret };
}
