import { Module } from "@nestjs/common";
import { APP_CONFIG, type AppConfig } from "../config";
import { PublicModule } from "../public/public.module";
import { MockPaymentProvider, PAYMENT_PROVIDER, RazorpayProvider } from "./payment-provider";
import { PublicPaymentsController, RazorpayWebhookController } from "./payments.controller";
import { PaymentsService } from "./payments.service";

@Module({
  imports: [PublicModule],
  controllers: [PublicPaymentsController, RazorpayWebhookController],
  providers: [
    PaymentsService,
    {
      provide: PAYMENT_PROVIDER,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) =>
        config.PAYMENT_PROVIDER === "razorpay"
          ? new RazorpayProvider(
              config.RAZORPAY_KEY_ID as string,
              config.RAZORPAY_KEY_SECRET as string,
              config.RAZORPAY_WEBHOOK_SECRET,
            )
          : new MockPaymentProvider(),
    },
  ],
  exports: [PaymentsService, PAYMENT_PROVIDER],
})
export class PaymentsModule {}
