import "reflect-metadata";
import { ConsoleLogger, Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { configureApp } from "./app.setup";
import { loadConfig } from "./config";

async function bootstrap(): Promise<void> {
  const config = loadConfig();
  const json =
    (config.LOG_FORMAT ?? (config.NODE_ENV === "production" ? "json" : "pretty")) === "json";
  const app = await NestFactory.create(AppModule, {
    rawBody: true,
    logger: new ConsoleLogger({ json, colors: !json }),
  });
  configureApp(app, config);
  app.enableShutdownHooks();
  await app.listen(config.API_PORT, "0.0.0.0");
  Logger.log(`API listening on :${config.API_PORT}`, "Bootstrap");
}

void bootstrap();
