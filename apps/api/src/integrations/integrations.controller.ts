import { Controller, Get, Inject } from "@nestjs/common";
import { ApiKeyAuth, CurrentPrincipal } from "../auth/decorators";
import type { ApiKeyPrincipal } from "../auth/principal";
import { TENANT_PRISMA, type TenantPrisma } from "../prisma/prisma";

/** Machine endpoints, authenticated with an API key. Webhook ingestion joins here in Phase 2. */
@ApiKeyAuth()
@Controller("integrations")
export class IntegrationsController {
  constructor(@Inject(TENANT_PRISMA) private readonly db: TenantPrisma) {}

  /** Lets an integration check its key: returns the brand the key belongs to. */
  @Get("whoami")
  async whoami(@CurrentPrincipal() principal: ApiKeyPrincipal) {
    const brand = await this.db.brand.findFirstOrThrow({
      select: { id: true, name: true, slug: true },
    });
    return { apiKeyId: principal.apiKeyId, brand };
  }
}
