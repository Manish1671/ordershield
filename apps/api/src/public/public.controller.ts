import { Body, Controller, Get, HttpCode, Inject, Param, Post } from "@nestjs/common";
import {
  AddressInputSchema,
  type AddressInput,
  CancelVerificationSchema,
  type PublicVerificationView,
} from "@ordershield/shared";
import type { z } from "zod";
import { Public } from "../auth/decorators";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { RateLimit } from "../observability/rate-limit";
import { PublicVerificationService } from "./public-verification.service";
import { API_RISK_CLIENT, type AddressQualityClient } from "./risk.client";

/** Customer-facing endpoints behind the verification link. No login: the token is the credential. */
@Public()
@RateLimit("public")
@Controller("public/verifications/:token")
export class PublicController {
  constructor(
    @Inject(PublicVerificationService) private readonly verifications: PublicVerificationService,
    @Inject(API_RISK_CLIENT) private readonly risk: AddressQualityClient,
  ) {}

  @Get()
  view(@Param("token") token: string): Promise<PublicVerificationView> {
    return this.verifications.view(token);
  }

  @Post("confirm")
  @HttpCode(200)
  confirm(@Param("token") token: string): Promise<PublicVerificationView> {
    return this.verifications.confirm(token);
  }

  @Post("cancel")
  @HttpCode(200)
  cancel(
    @Param("token") token: string,
    @Body(new ZodValidationPipe(CancelVerificationSchema))
    body: z.infer<typeof CancelVerificationSchema>,
  ): Promise<PublicVerificationView> {
    return this.verifications.cancel(token, body.reason);
  }

  @Post("address")
  @HttpCode(200)
  address(
    @Param("token") token: string,
    @Body(new ZodValidationPipe(AddressInputSchema)) body: AddressInput,
  ): Promise<PublicVerificationView> {
    return this.verifications.updateAddress(token, body);
  }

  /** Live completeness check while the customer types (no state change). */
  @Post("address-quality")
  @HttpCode(200)
  async addressQuality(
    @Param("token") token: string,
    @Body(new ZodValidationPipe(AddressInputSchema)) body: AddressInput,
  ) {
    await this.verifications.view(token); // the link must exist
    return (await this.risk.addressQuality(body)) ?? { score: null, issues: [] };
  }
}
