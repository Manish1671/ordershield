import "reflect-metadata";
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { configureApp } from "./app.setup";
import { loadConfig } from "./config";

async function bootstrap(): Promise<void> {
  const config = loadConfig();
  const app = await NestFactory.create(AppModule, { rawBody: true });
  configureApp(app, config);
  app.enableShutdownHooks();
  await app.listen(config.API_PORT, "0.0.0.0");
  Logger.log(`API listening on :${config.API_PORT}`, "Bootstrap");
}

void bootstrap();
