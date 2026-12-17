import { Controller, Get, Inject, Query } from "@nestjs/common";
import {
  type AnalyticsOverview,
  type AnalyticsQuery,
  AnalyticsQuerySchema,
  type PincodeHeatmap,
} from "@ordershield/shared";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { AnalyticsService } from "./analytics.service";

@Controller("analytics")
export class AnalyticsController {
  constructor(@Inject(AnalyticsService) private readonly analytics: AnalyticsService) {}

  @Get("overview")
  overview(
    @Query(new ZodValidationPipe(AnalyticsQuerySchema)) q: AnalyticsQuery,
  ): Promise<AnalyticsOverview> {
    return this.analytics.overview(q.days);
  }

  @Get("pincodes")
  pincodes(
    @Query(new ZodValidationPipe(AnalyticsQuerySchema)) q: AnalyticsQuery,
  ): Promise<PincodeHeatmap> {
    return this.analytics.pincodes(q.days);
  }
}
