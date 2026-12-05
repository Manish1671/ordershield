import { Body, Controller, Delete, Get, Inject, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import {
  type ApiKeySummary,
  type CreateApiKeyRequest,
  CreateApiKeyRequestSchema,
  type CreatedApiKey,
} from "@ordershield/shared";
import { CurrentPrincipal, Roles } from "../auth/decorators";
import type { UserPrincipal } from "../auth/principal";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { ApiKeysService } from "./api-keys.service";

@Controller("api-keys")
export class ApiKeysController {
  constructor(@Inject(ApiKeysService) private readonly apiKeys: ApiKeysService) {}

  @Get()
  list(): Promise<ApiKeySummary[]> {
    return this.apiKeys.list();
  }

  @Post()
  @Roles("OWNER", "ADMIN")
  create(
    @Body(new ZodValidationPipe(CreateApiKeyRequestSchema)) body: CreateApiKeyRequest,
    @CurrentPrincipal() principal: UserPrincipal,
  ): Promise<CreatedApiKey> {
    return this.apiKeys.create(body.name, principal.userId);
  }

  @Delete(":id")
  @Roles("OWNER", "ADMIN")
  revoke(@Param("id", new ParseUUIDPipe()) id: string): Promise<ApiKeySummary> {
    return this.apiKeys.revoke(id);
  }
}
