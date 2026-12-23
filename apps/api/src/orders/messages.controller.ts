import { Controller, Get, Inject, Query } from "@nestjs/common";
import { z } from "zod";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { TENANT_PRISMA, type TenantPrisma } from "../prisma/prisma";

const MessagesQuerySchema = z.object({
  orderId: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

/**
 * Customer messages sent (or, with the dev "log" provider, recorded) for this brand: an audit
 * trail, and the place to read verification links in development.
 */
@Controller("messages")
export class MessagesController {
  constructor(@Inject(TENANT_PRISMA) private readonly db: TenantPrisma) {}

  @Get()
  list(@Query(new ZodValidationPipe(MessagesQuerySchema)) q: z.infer<typeof MessagesQuerySchema>) {
    return this.db.message.findMany({
      where: q.orderId ? { orderId: q.orderId } : {},
      orderBy: { createdAt: "desc" },
      take: q.limit,
      include: {
        order: {
          select: {
            orderNumber: true,
            externalId: true,
            customer: { select: { name: true } },
            verifications: { select: { status: true, respondedAt: true } },
          },
        },
      },
    });
  }
}
