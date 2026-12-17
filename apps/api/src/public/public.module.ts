import { Module } from "@nestjs/common";
import { OrdersModule } from "../orders/orders.module";
import { PublicController } from "./public.controller";
import { PublicVerificationService } from "./public-verification.service";
import { API_RISK_CLIENT, HttpAddressQualityClient } from "./risk.client";

@Module({
  imports: [OrdersModule],
  controllers: [PublicController],
  providers: [
    PublicVerificationService,
    { provide: API_RISK_CLIENT, useClass: HttpAddressQualityClient },
  ],
  exports: [PublicVerificationService, API_RISK_CLIENT],
})
export class PublicModule {}
