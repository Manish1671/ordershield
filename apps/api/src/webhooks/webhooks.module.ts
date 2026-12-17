import { Module } from "@nestjs/common";
import { OrdersModule } from "../orders/orders.module";
import { WebhooksController } from "./webhooks.controller";
import { WebhookSignatureGuard } from "./webhook-signature.guard";

@Module({
  imports: [OrdersModule],
  controllers: [WebhooksController],
  providers: [WebhookSignatureGuard],
})
export class WebhooksModule {}
