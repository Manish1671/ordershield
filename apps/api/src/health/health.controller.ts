import { Controller, Get, Inject } from "@nestjs/common";
import type { HealthResponse } from "@ordershield/shared";
import { Public } from "../auth/decorators";
import { HealthService } from "./health.service";

@Public()
@Controller("health")
export class HealthController {
  constructor(@Inject(HealthService) private readonly health: HealthService) {}

  @Get()
  get(): Promise<HealthResponse> {
    return this.health.check();
  }
}
