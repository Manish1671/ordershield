import "reflect-metadata";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { HealthResponseSchema } from "@ordershield/shared";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../src/app.module";
import { DEPENDENCY_CHECKS, type DependencyCheck } from "../src/health/dependency-checks";

const fakeCheck = (name: string, up: boolean): DependencyCheck => ({
  name,
  check: async () => up,
  close: async () => undefined,
});

describe("GET /health", () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DEPENDENCY_CHECKS)
      .useValue([fakeCheck("database", true), fakeCheck("redis", false)])
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it("returns a valid health payload with per-dependency status", async () => {
    const res = await request(app.getHttpServer()).get("/health").expect(200);
    const body = HealthResponseSchema.parse(res.body);
    expect(body.service).toBe("api");
    expect(body.checks).toEqual({ database: "up", redis: "down" });
    expect(body.status).toBe("degraded");
  });
});
