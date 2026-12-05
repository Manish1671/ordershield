import { z } from "zod";

/** Every OrderShield process that exposes a health endpoint. */
export const ServiceNameSchema = z.enum(["api", "worker", "web", "risk"]);
export type ServiceName = z.infer<typeof ServiceNameSchema>;

export const DependencyStatusSchema = z.enum(["up", "down"]);
export type DependencyStatus = z.infer<typeof DependencyStatusSchema>;

/**
 * Shape returned by every `GET /health` endpoint (the Python risk service
 * mirrors it with a pydantic model).
 */
export const HealthResponseSchema = z.object({
  status: z.enum(["ok", "degraded"]),
  service: ServiceNameSchema,
  version: z.string(),
  timestamp: z.iso.datetime(),
  checks: z.record(z.string(), DependencyStatusSchema).default({}),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

/** Builds a health response; status is "degraded" if any dependency is down. */
export function buildHealthResponse(
  service: ServiceName,
  version: string,
  checks: Record<string, DependencyStatus> = {},
): HealthResponse {
  const allUp = Object.values(checks).every((s) => s === "up");
  return {
    status: allUp ? "ok" : "degraded",
    service,
    version,
    timestamp: new Date().toISOString(),
    checks,
  };
}
