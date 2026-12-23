import { Controller, Get, Header, Headers, Inject, UnauthorizedException } from "@nestjs/common";
import { timingSafeEqual } from "node:crypto";
import { Public } from "../auth/decorators";
import { APP_CONFIG, type AppConfig } from "../config";
import { registry } from "./metrics";

/** Prometheus scrape endpoint. With METRICS_TOKEN set, it needs `Authorization: Bearer <token>`. */
@Public()
@Controller("metrics")
export class MetricsController {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  @Get()
  @Header("content-type", "text/plain; version=0.0.4; charset=utf-8")
  async metrics(@Headers("authorization") authorization?: string): Promise<string> {
    const token = this.config.METRICS_TOKEN;
    if (token) {
      const given = Buffer.from(authorization ?? "");
      const expected = Buffer.from(`Bearer ${token}`);
      if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
        throw new UnauthorizedException();
      }
    }
    return registry.metrics();
  }
}
