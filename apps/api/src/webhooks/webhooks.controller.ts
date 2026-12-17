import { Body, Controller, HttpCode, Inject, Post, Req, Res, UseGuards } from "@nestjs/common";
import {
  type OrderIngestResult,
  OrderWebhookPayloadSchema,
  type ParsedOrderWebhookPayload,
} from "@ordershield/shared";
import type { Response } from "express";
import { ApiKeyAuth } from "../auth/decorators";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { OrderIngestionService } from "../orders/order-ingestion.service";
import { type SignedWebhookRequest, WebhookSignatureGuard } from "./webhook-signature.guard";

/**
 * Inbound store webhooks. Each request needs an API key (which brand) and an HMAC signature
 * from the store's webhook secret (which store, and that the body is untampered and fresh).
 */
@ApiKeyAuth()
@UseGuards(WebhookSignatureGuard)
@Controller("webhooks")
export class WebhooksController {
  constructor(@Inject(OrderIngestionService) private readonly ingestion: OrderIngestionService) {}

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
    if (result.duplicate) res.status(200);
    return result;
  }
}
