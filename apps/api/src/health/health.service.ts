import { Inject, Injectable, type OnApplicationShutdown } from "@nestjs/common";
import {
  buildHealthResponse,
  type DependencyStatus,
  type HealthResponse,
} from "@ordershield/shared";
import { DEPENDENCY_CHECKS, type DependencyCheck } from "./dependency-checks";

const VERSION = process.env.npm_package_version ?? "0.0.0";

@Injectable()
export class HealthService implements OnApplicationShutdown {
  constructor(@Inject(DEPENDENCY_CHECKS) private readonly checks: DependencyCheck[]) {}

  async check(): Promise<HealthResponse> {
    const results = await Promise.all(
      this.checks.map(async (c) => [c.name, (await c.check()) ? "up" : "down"] as const),
    );
    return buildHealthResponse(
      "api",
      VERSION,
      Object.fromEntries(results) as Record<string, DependencyStatus>,
    );
  }

  async onApplicationShutdown(): Promise<void> {
    await Promise.all(this.checks.map((c) => c.close()));
  }
}
