import type { INestApplication } from "@nestjs/common";
import cookieParser from "cookie-parser";
import type { Express } from "express";
import helmet from "helmet";
import type { AppConfig } from "./config";
import { requestLogging } from "./observability/request-logging";

/** HTTP-level setup shared by main.ts and the e2e tests, so tests exercise the real app. */
export function configureApp(app: INestApplication, config: AppConfig): void {
  if (config.TRUST_PROXY > 0) {
    (app.getHttpAdapter().getInstance() as Express).set("trust proxy", config.TRUST_PROXY);
  }
  app.use(requestLogging);
  // A JSON API never needs to load or frame anything, so the policy is as tight as it gets.
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
      },
    }),
  );
  app.use(cookieParser());
  app.enableCors({ origin: config.WEB_ORIGIN, credentials: true });
}
