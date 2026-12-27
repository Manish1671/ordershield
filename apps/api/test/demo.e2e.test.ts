import type { INestApplication } from "@nestjs/common";
import type { PrismaClient } from "@ordershield/db";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { APP_CONFIG, type AppConfig } from "../src/config";
import { repointLinks } from "../src/demo/links";
import { createTestApp, setCookies, signupAgent } from "./support/app";
import { seedBrand, systemClient } from "./support/factories";

describe("public demo", () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  let config: AppConfig;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = systemClient();
    config = app.get<AppConfig>(APP_CONFIG);
  });
  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  const enter = () => request.agent(app.getHttpServer()).post("/auth/demo");

  it("does not exist unless the server names a demo account", async () => {
    config.DEMO_VIEWER_EMAIL = undefined;
    await enter().expect(404);
    config.DEMO_VIEWER_EMAIL = "nobody@example.test";
    await enter().expect(404);
  });

  it("never opens an account that can make changes", async () => {
    const { email } = await signupAgent(app, "demo-owner");
    config.DEMO_VIEWER_EMAIL = email;
    const res = await enter().expect(404);
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  it("lets a visitor look at the brand but change nothing", async () => {
    const { brandId, userId } = await signupAgent(app, "demo");
    const email = `visitor-${userId}@example.test`;
    await prisma.user.create({
      data: { brandId, email, name: "Demo visitor", passwordHash: "unusable", role: "VIEWER" },
    });
    config.DEMO_VIEWER_EMAIL = email;

    const visitor = request.agent(app.getHttpServer());
    const res = await visitor.post("/auth/demo").expect(200);
    expect(res.body).toMatchObject({ user: { role: "VIEWER" }, brand: { id: brandId } });

    // Behind the web app's /backend path, the browser must send the refresh cookie back there.
    config.PUBLIC_BASE_PATH = "/backend";
    expect(setCookies(await enter().expect(200)).os_refresh).toContain("Path=/backend/auth;");
    config.PUBLIC_BASE_PATH = "";

    const rules = await visitor.get("/rules").expect(200);
    for (const path of ["/orders", "/messages", "/analytics/overview", "/settings", "/stores"]) {
      await visitor.get(path).expect(200);
    }

    const id = rules.body[0].id as string;
    await visitor.patch(`/rules/${id}`).send({ enabled: false }).expect(403);
    await visitor.delete(`/rules/${id}`).expect(403);
    await visitor.post("/rules").send({}).expect(403);
    await visitor.patch("/settings").send({}).expect(403);
    await visitor.post("/stores").send({}).expect(403);
    await visitor.post("/api-keys").send({}).expect(403);
    await visitor.delete(`/api-keys/${id}`).expect(403);
    await visitor.post(`/stores/${id}/rotate-secret`).expect(403);
    await visitor.post(`/orders/${id}/review`).send({}).expect(403);
    await visitor.put(`/orders/${id}/outcome`).send({}).expect(403);
  });

  it("repoints stored customer links when the web app's address changes, for its own brand only", async () => {
    const [demo, other] = [
      await seedBrand(prisma, "links"),
      await seedBrand(prisma, "links-other"),
    ];
    const old = "Confirm: https://old.example.test/v/abc_-1 Shop: https://shop.example.test/help";
    const add = ({ brand, order }: typeof demo) =>
      prisma.message.create({
        data: {
          brandId: brand.id,
          orderId: order.id,
          channel: "WHATSAPP",
          recipient: "+919000000000",
          purpose: "verification",
          body: old,
          provider: "log",
        },
      });
    const [mine, theirs] = [await add(demo), await add(other)];
    const body = async (id: string) =>
      (await prisma.message.findUniqueOrThrow({ where: { id } })).body;

    expect(await repointLinks(prisma, demo.brand.id, "https://new.example.test")).toBe(1);
    expect(await body(mine.id)).toBe(old.replace("old.example", "new.example"));
    expect(await body(theirs.id)).toBe(old);
    expect(await repointLinks(prisma, demo.brand.id, "https://new.example.test")).toBe(0);
  });
});
