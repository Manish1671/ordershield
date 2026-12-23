import { Body, Controller, HttpCode, Inject, Post, Req, Res, UseGuards } from "@nestjs/common";
import {
  type OrderIngestResult,
  type OutcomeResult,
  type OutcomeWebhook,
  OutcomeWebhookSchema,
  OrderWebhookPayloadSchema,
  type ParsedOrderWebhookPayload,
} from "@ordershield/shared";
import type { Response } from "express";
import { ApiKeyAuth } from "../auth/decorators";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { OrderIngestionService } from "../orders/order-ingestion.service";
import { ordersIngested } from "../observability/metrics";
import { RateLimit } from "../observability/rate-limit";
import { OutcomesService } from "../orders/outcomes.service";
import { type SignedWebhookRequest, WebhookSignatureGuard } from "./webhook-signature.guard";

/**
 * Inbound store webhooks. Each request needs an API key (which brand) and an HMAC signature
 * from the store's webhook secret (which store, and that the body is untampered and fresh).
 */
@ApiKeyAuth()
@RateLimit("webhook")
@UseGuards(WebhookSignatureGuard)
@Controller("webhooks")
export class WebhooksController {
  constructor(
    @Inject(OrderIngestionService) private readonly ingestion: OrderIngestionService,
    @Inject(OutcomesService) private readonly outcomes: OutcomesService,
  ) {}

  /** 201 for a new order, 200 for a redelivery of one already ingested. */
  @Post("orders")
  @HttpCode(201)
  async order(
    @Req() req: SignedWebhookRequest,
    @Body(new ZodValidationPipe(OrderWebhookPayloadSchema)) body: ParsedOrderWebhookPayload,
    @Res({ passthrough: true }) res: Response,
  ): Promise<OrderIngestResult> {
    const result = await this.ingestion.ingest(req.storeId as string, body, {
      type: "API_KEY",
      id: req.principal?.kind === "apiKey" ? req.principal.apiKeyId : "unknown",
    });
    ordersIngested.inc({ result: result.duplicate ? "duplicate" : "created" });
    if (result.duplicate) res.status(200);
    return result;
  }

  /** Delivery outcome for an order of this store (e.g. from the courier): delivered or RTO. */
  @Post("outcomes")
  @HttpCode(200)
  outcome(
    @Req() req: SignedWebhookRequest,
    @Body(new ZodValidationPipe(OutcomeWebhookSchema)) body: OutcomeWebhook,
  ): Promise<OutcomeResult> {
    const principal = req.principal;
    if (principal?.kind !== "apiKey") throw new Error("API key principal expected");
    const { externalId, ...outcome } = body;
    return this.outcomes.record(
      { storeId: req.storeId as string, externalId },
      outcome,
      { type: "API_KEY", id: principal.apiKeyId },
      principal.brandId,
    );
  }
}
