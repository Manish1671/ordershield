import type { INestApplication } from "@nestjs/common";
import cookieParser from "cookie-parser";
import type { AppConfig } from "./config";

/** HTTP-level setup shared by main.ts and the e2e tests, so tests exercise the real app. */
export function configureApp(app: INestApplication, config: AppConfig): void {
  app.use(cookieParser());
  app.enableCors({ origin: config.WEB_ORIGIN, credentials: true });
}
