import { Global, Module } from "@nestjs/common";
import { APP_CONFIG, loadConfig } from "./config";
import { HealthModule } from "./health/health.module";

@Global()
@Module({
  providers: [{ provide: APP_CONFIG, useFactory: () => loadConfig() }],
  exports: [APP_CONFIG],
})
class ConfigModule {}

@Module({
  imports: [ConfigModule, HealthModule],
})
export class AppModule {}
