import { Global, Module } from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { ApiKeysModule } from "./api-keys/api-keys.module";
import { AuthModule } from "./auth/auth.module";
import { SECRET_BOX, SecretBox } from "./common/secret-box";
import { APP_CONFIG, type AppConfig, loadConfig } from "./config";
import { HealthModule } from "./health/health.module";
import { ObservabilityModule } from "./observability/observability.module";
import { IntegrationsModule } from "./integrations/integrations.module";
import { OrdersModule } from "./orders/orders.module";
import { PrismaModule } from "./prisma/prisma.module";
import { AnalyticsModule } from "./analytics/analytics.module";
import { PaymentsModule } from "./payments/payments.module";
import { PublicModule } from "./public/public.module";
import { QueueModule } from "./queue/queue.module";
import { RulesModule } from "./rules/rules.module";
import { SettingsModule } from "./settings/settings.module";
import { StoresModule } from "./stores/stores.module";
import { WebhooksModule } from "./webhooks/webhooks.module";
import { TenantContextInterceptor } from "./tenancy/tenant-context.interceptor";

@Global()
@Module({
  providers: [
    { provide: APP_CONFIG, useFactory: () => loadConfig() },
    {
      provide: SECRET_BOX,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => new SecretBox(config.DATA_ENCRYPTION_KEY),
    },
  ],
  exports: [APP_CONFIG, SECRET_BOX],
})
class ConfigModule {}

@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    QueueModule,
    AuthModule,
    ApiKeysModule,
    IntegrationsModule,
    StoresModule,
    OrdersModule,
    WebhooksModule,
    RulesModule,
    SettingsModule,
    PublicModule,
    PaymentsModule,
    AnalyticsModule,
    HealthModule,
    ObservabilityModule,
  ],
  providers: [{ provide: APP_INTERCEPTOR, useClass: TenantContextInterceptor }],
})
export class AppModule {}
