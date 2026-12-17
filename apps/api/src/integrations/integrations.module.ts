import { Module } from "@nestjs/common";
import { OrdersModule } from "../orders/orders.module";
import { IntegrationsController } from "./integrations.controller";

@Module({ imports: [OrdersModule], controllers: [IntegrationsController] })
export class IntegrationsModule {}
