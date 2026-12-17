import { Controller, Get, Inject, Query, ServiceUnavailableException } from "@nestjs/common";
import {
  type AnalyticsOverview,
  type AnalyticsQuery,
  AnalyticsQuerySchema,
  type PincodeHeatmap,
  type RiskModelInfo,
} from "@ordershield/shared";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { API_RISK_CLIENT, type AddressQualityClient } from "../public/risk.client";
import { AnalyticsService } from "./analytics.service";

@Controller("analytics")
export class AnalyticsController {
  constructor(
    @Inject(AnalyticsService) private readonly analytics: AnalyticsService,
    @Inject(API_RISK_CLIENT) private readonly risk: AddressQualityClient,
  ) {}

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

  /** The active risk scorer and the trained model's held-out metrics (from its training run). */
  @Get("model")
  async model(): Promise<RiskModelInfo> {
    const info = await this.risk.modelInfo();
    if (!info) throw new ServiceUnavailableException("Risk service unavailable");
    return info;
  }
}
