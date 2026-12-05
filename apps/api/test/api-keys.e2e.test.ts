import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hashPassword } from "../src/auth/password";
import type { PrismaClient } from "../src/generated/prisma/client";
import { createTestApp, PASSWORD, signupAgent } from "./support/app";
import { systemClient, uniq } from "./support/factories";

describe("API keys, roles and cross-tenant access over HTTP", () => {
  let app: INestApplication;
  let prisma: PrismaClient;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = systemClient();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  /** Adds a user with `role` to a brand and returns an agent signed in as them. */
  async function memberAgent(brandId: string, role: "ADMIN" | "VIEWER") {
    const email = `${role.toLowerCase()}-${uniq()}@example.test`;
    await prisma.user.create({
      data: { brandId, email, name: role, role, passwordHash: await hashPassword(PASSWORD) },
    });
    const agent = request.agent(app.getHttpServer());
    await agent.post("/auth/login").send({ email, password: PASSWORD }).expect(200);
    return agent;
  }

  it("creates a key shown once, stores only its hash, and authenticates machine calls", async () => {
    const { agent, brandId } = await signupAgent(app, "keys");
    const created = await agent.post("/api-keys").send({ name: "Store webhook" }).expect(201);
    const { key, prefix, id } = created.body;
    expect(key).toMatch(/^osk_[0-9a-f]{12}_/);
    expect(key.startsWith(prefix)).toBe(true);

    const row = await prisma.apiKey.findUniqueOrThrow({ where: { id } });
    expect(row.keyHash).not.toContain(key);
    expect(JSON.stringify(row)).not.toContain(key);

    const list = await agent.get("/api-keys").expect(200);
    expect(list.body).toHaveLength(1);
    expect(list.body[0]).not.toHaveProperty("key");
    expect(list.body[0]).not.toHaveProperty("keyHash");

    const server = app.getHttpServer();
    const who = await request(server)
      .get("/integrations/whoami")
      .set("Authorization", `Bearer ${key}`)
      .expect(200);
    expect(who.body).toMatchObject({ apiKeyId: id, brand: { id: brandId } });
    await request(server).get("/integrations/whoami").set("X-API-Key", key).expect(200);

    const used = await prisma.apiKey.findUniqueOrThrow({ where: { id } });
    expect(used.lastUsedAt).not.toBeNull();
  });

  it("rejects missing, malformed, unknown and revoked keys", async () => {
    const server = app.getHttpServer();
    await request(server).get("/integrations/whoami").expect(401);
    await request(server).get("/integrations/whoami").set("X-API-Key", "nope").expect(401);
    await request(server)
      .get("/integrations/whoami")
      .set("X-API-Key", `osk_000000000000_${"A".repeat(43)}`)
      .expect(401);

    const { agent } = await signupAgent(app, "revoke");
    const { body } = await agent.post("/api-keys").send({ name: "temp" }).expect(201);
    const revoked = await agent.delete(`/api-keys/${body.id}`).expect(200);
    expect(revoked.body.revokedAt).not.toBeNull();
    await request(server).get("/integrations/whoami").set("X-API-Key", body.key).expect(401);
  });

  it("an API key cannot be used on dashboard routes, and a session cannot call machine routes", async () => {
    const { agent } = await signupAgent(app, "separation");
    const { body } = await agent.post("/api-keys").send({ name: "k" }).expect(201);
    const server = app.getHttpServer();
    await request(server).get("/api-keys").set("Authorization", `Bearer ${body.key}`).expect(401);
    await agent.get("/integrations/whoami").expect(401);
  });

  it("roles: VIEWER can list keys but not create or revoke; ADMIN can", async () => {
    const { agent: owner, brandId } = await signupAgent(app, "roles");
    const { body: key } = await owner.post("/api-keys").send({ name: "k" }).expect(201);

    const viewer = await memberAgent(brandId, "VIEWER");
    await viewer.get("/api-keys").expect(200);
    await viewer.post("/api-keys").send({ name: "x" }).expect(403);
    await viewer.delete(`/api-keys/${key.id}`).expect(403);

    const admin = await memberAgent(brandId, "ADMIN");
    await admin.post("/api-keys").send({ name: "x" }).expect(201);
    await admin.delete(`/api-keys/${key.id}`).expect(200);
  });

  it("brand A cannot see or revoke brand B's keys, and B's key resolves only to B", async () => {
    const a = await signupAgent(app, "tenant-a");
    const b = await signupAgent(app, "tenant-b");
    await a.agent.post("/api-keys").send({ name: "a-key" }).expect(201);
    const { body: bKey } = await b.agent.post("/api-keys").send({ name: "b-key" }).expect(201);

    const aList = await a.agent.get("/api-keys").expect(200);
    expect(aList.body.map((k: { name: string }) => k.name)).toEqual(["a-key"]);

    await a.agent.delete(`/api-keys/${bKey.id}`).expect(404);
    const stillLive = await prisma.apiKey.findUniqueOrThrow({ where: { id: bKey.id } });
    expect(stillLive.revokedAt).toBeNull();

    const who = await request(app.getHttpServer())
      .get("/integrations/whoami")
      .set("X-API-Key", bKey.key)
      .expect(200);
    expect(who.body.brand.id).toBe(b.brandId);
  });
});
