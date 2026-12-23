import { Body, Controller, Headers, HttpCode, Inject, Param, Post, Req } from "@nestjs/common";
import {
  type ConfirmPayment,
  ConfirmPaymentSchema,
  MockPaymentSchema,
  type PaymentIntentView,
  type PublicVerificationView,
} from "@ordershield/shared";
import type { Request } from "express";
import type { z } from "zod";
import { Public } from "../auth/decorators";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { RateLimit } from "../observability/rate-limit";
import { PaymentsService } from "./payments.service";

/** Customer pays online from the verification page (the token is the credential). */
@Public()
@RateLimit("public")
@Controller("public/verifications/:token/pay")
export class PublicPaymentsController {
  constructor(@Inject(PaymentsService) private readonly payments: PaymentsService) {}

  @Post()
  @HttpCode(200)
  start(@Param("token") token: string): Promise<PaymentIntentView> {
    return this.payments.start(token);
  }

  @Post("confirm")
  @HttpCode(200)
  confirm(
    @Param("token") token: string,
    @Body(new ZodValidationPipe(ConfirmPaymentSchema)) body: ConfirmPayment,
  ): Promise<PublicVerificationView> {
    return this.payments.confirm(token, body);
  }

  /** Only exists with PAYMENT_PROVIDER=mock (404 otherwise). */
  @Post("mock")
  @HttpCode(200)
  mock(
    @Param("token") token: string,
    @Body(new ZodValidationPipe(MockPaymentSchema)) body: z.infer<typeof MockPaymentSchema>,
  ): Promise<PublicVerificationView> {
    return this.payments.completeMock(token, body.providerOrderId, body.outcome);
  }
}

/** Razorpay → OrderShield payment events, authenticated by X-Razorpay-Signature. */
@Public()
@RateLimit("webhook")
@Controller("webhooks/razorpay")
export class RazorpayWebhookController {
  constructor(@Inject(PaymentsService) private readonly payments: PaymentsService) {}

  @Post()
  @HttpCode(200)
  async handle(
    @Req() req: Request & { rawBody?: Buffer },
    @Headers("x-razorpay-signature") signature: string | undefined,
  ): Promise<{ ok: true }> {
    await this.payments.handleWebhook(req.rawBody, signature);
    return { ok: true };
  }
}
