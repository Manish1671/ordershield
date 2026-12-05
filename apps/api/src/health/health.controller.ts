import { Controller, Get, Inject } from "@nestjs/common";
import type { HealthResponse } from "@ordershield/shared";
import { HealthService } from "./health.service";

@Controller("health")
export class HealthController {
  constructor(@Inject(HealthService) private readonly health: HealthService) {}

  @Get()
  get(): Promise<HealthResponse> {
    return this.health.check();
  }
}
