import { Controller, Get, Inject, Query } from "@nestjs/common";
import {
  type ReadyToShipQuery,
  ReadyToShipQuerySchema,
  type ReadyToShipResponse,
} from "@ordershield/shared";
import { ApiKeyAuth, CurrentPrincipal } from "../auth/decorators";
import type { ApiKeyPrincipal } from "../auth/principal";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { OutcomesService } from "../orders/outcomes.service";
import { TENANT_PRISMA, type TenantPrisma } from "../prisma/prisma";

/** Machine endpoints for integrations, authenticated with an API key. */
@ApiKeyAuth()
@Controller("integrations")
export class IntegrationsController {
  constructor(
    @Inject(TENANT_PRISMA) private readonly db: TenantPrisma,
    @Inject(OutcomesService) private readonly outcomes: OutcomesService,
  ) {}

  /** Lets an integration check its key: returns the brand the key belongs to. */
  @Get("whoami")
  async whoami(@CurrentPrincipal() principal: ApiKeyPrincipal) {
    const brand = await this.db.brand.findFirstOrThrow({
      select: { id: true, name: true, slug: true },
    });
    return { apiKeyId: principal.apiKeyId, brand };
  }

  /** Orders cleared to ship that have no delivery outcome yet (for fulfilment / courier sync). */
  @Get("orders/ready-to-ship")
  readyToShip(
    @Query(new ZodValidationPipe(ReadyToShipQuerySchema)) query: ReadyToShipQuery,
  ): Promise<ReadyToShipResponse> {
    return this.outcomes.readyToShip(query);
  }
}
