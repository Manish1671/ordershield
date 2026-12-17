import { Body, Controller, Get, Inject, Patch } from "@nestjs/common";
import {
  type BrandSettings,
  parseBrandSettings,
  type UpdateBrandSettings,
  UpdateBrandSettingsSchema,
} from "@ordershield/shared";
import { Roles } from "../auth/decorators";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { TENANT_PRISMA, type TenantPrisma } from "../prisma/prisma";

/** Brand-level settings: verification channel, reminders, expiry policy, RTO cost. */
@Controller("settings")
export class SettingsController {
  constructor(@Inject(TENANT_PRISMA) private readonly db: TenantPrisma) {}

  @Get()
  async get(): Promise<BrandSettings> {
    const brand = await this.db.brand.findFirstOrThrow({ select: { settings: true } });
    return parseBrandSettings(brand.settings);
  }

  @Patch()
  @Roles("OWNER", "ADMIN")
  async update(
    @Body(new ZodValidationPipe(UpdateBrandSettingsSchema)) body: UpdateBrandSettings,
  ): Promise<BrandSettings> {
    const current = await this.get();
    const next = { ...current, ...body };
    await this.db.brand.updateMany({ data: { settings: next } });
    return next;
  }
}
