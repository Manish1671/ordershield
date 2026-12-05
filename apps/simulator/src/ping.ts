import { HealthResponseSchema, type HealthResponse } from "@ordershield/shared";

/** Calls the API health endpoint and validates the response shape. */
export async function pingApi(
  apiUrl: string,
  fetchFn: typeof fetch = fetch,
): Promise<HealthResponse> {
  const res = await fetchFn(new URL("/health", apiUrl));
  if (!res.ok) throw new Error(`API health returned HTTP ${res.status}`);
  return HealthResponseSchema.parse(await res.json());
}
