import "reflect-metadata";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "../../src/app.module";
import { configureApp } from "../../src/app.setup";
import { loadConfig } from "../../src/config";
import { uniq } from "./factories";

export async function createTestApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication({ rawBody: true });
  configureApp(app, loadConfig());
  await app.init();
  return app;
}

export const PASSWORD = "correct-horse-battery-staple";

/** Signs up a fresh synthetic brand; returns a cookie-carrying agent signed in as its OWNER. */
export async function signupAgent(app: INestApplication, label = "brand") {
  const agent = request.agent(app.getHttpServer());
  const email = `${label}-${uniq()}@example.test`;
  const res = await agent
    .post("/auth/signup")
    .send({ brandName: `${label} (synthetic)`, name: "Owner", email, password: PASSWORD })
    .expect(201);
  return { agent, email, brandId: res.body.brand.id as string, userId: res.body.user.id as string };
}

/** Full Set-Cookie header values by cookie name. */
export function setCookies(res: request.Response): Record<string, string> {
  const raw = res.headers["set-cookie"] as unknown as string[] | undefined;
  return Object.fromEntries(
    (raw ?? []).map((header) => [header.slice(0, header.indexOf("=")), header]),
  );
}

/** The `name=value` pair of one Set-Cookie header, ready to send back as a Cookie header. */
export function cookiePair(res: request.Response, name: string): string {
  const header = setCookies(res)[name];
  if (!header) throw new Error(`Response did not set cookie ${name}`);
  return header.split(";", 1)[0] as string;
}
