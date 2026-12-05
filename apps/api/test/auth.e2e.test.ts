import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "../src/generated/prisma/client";
import { cookiePair, createTestApp, PASSWORD, setCookies, signupAgent } from "./support/app";
import { systemClient } from "./support/factories";

describe("auth", () => {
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

  it("signup creates a brand and an OWNER, sets httpOnly cookies, and stores an argon2id hash", async () => {
    const server = app.getHttpServer();
    const email = `Owner-${Date.now()}@Example.test`;
    const res = await request(server)
      .post("/auth/signup")
      .send({ brandName: "Acme Apparel (synthetic)", name: "Asha", email, password: PASSWORD })
      .expect(201);

    expect(res.body.user).toMatchObject({ email: email.toLowerCase(), role: "OWNER" });
    expect(res.body.brand.slug).toMatch(/^acme-apparel-synthetic/);
    expect(JSON.stringify(res.body)).not.toMatch(/token|hash/i);

    const cookies = setCookies(res);
    expect(cookies.os_access).toMatch(/HttpOnly/);
    expect(cookies.os_access).toMatch(/SameSite=Lax/);
    expect(cookies.os_refresh).toMatch(/HttpOnly/);
    expect(cookies.os_refresh).toMatch(/Path=\/auth/);
    expect(cookies.os_refresh).toMatch(/SameSite=Strict/);

    const user = await prisma.user.findUniqueOrThrow({ where: { email: email.toLowerCase() } });
    expect(user.passwordHash).toMatch(/^\$argon2id\$/);
  });

  it("rejects a duplicate email and a weak password", async () => {
    const { email } = await signupAgent(app, "dup");
    const server = app.getHttpServer();
    await request(server)
      .post("/auth/signup")
      .send({ brandName: "Other", name: "X", email, password: PASSWORD })
      .expect(409);
    await request(server)
      .post("/auth/signup")
      .send({ brandName: "Other", name: "X", email: "new@example.test", password: "short" })
      .expect(400);
  });

  it("/auth/me requires a session and returns the signed-in user", async () => {
    await request(app.getHttpServer()).get("/auth/me").expect(401);
    const { agent, email } = await signupAgent(app, "me");
    const res = await agent.get("/auth/me").expect(200);
    expect(res.body.user.email).toBe(email);
  });

  it("rejects a tampered access token", async () => {
    await request(app.getHttpServer())
      .get("/auth/me")
      .set("Cookie", "os_access=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.bad")
      .expect(401);
  });

  it("login works with the right password only, with the same error for unknown emails", async () => {
    const { email } = await signupAgent(app, "login");
    const server = app.getHttpServer();
    const wrong = await request(server)
      .post("/auth/login")
      .send({ email, password: "nope-nope-nope" });
    const unknown = await request(server)
      .post("/auth/login")
      .send({ email: "nobody@example.test", password: "nope-nope-nope" });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(unknown.body.message).toBe(wrong.body.message);

    const agent = request.agent(server);
    await agent
      .post("/auth/login")
      .send({ email: email.toUpperCase(), password: PASSWORD })
      .expect(200);
    await agent.get("/auth/me").expect(200);
  });

  it("refresh rotates the token; replaying an old token revokes the whole family", async () => {
    const { agent, userId } = await signupAgent(app, "refresh");
    const server = app.getHttpServer();

    const first = await agent.post("/auth/refresh").expect(200);
    const firstRefresh = cookiePair(first, "os_refresh");
    const second = await agent.post("/auth/refresh").expect(200);
    expect(cookiePair(second, "os_refresh")).not.toBe(firstRefresh);

    // An attacker replays the already-rotated token.
    await request(server).post("/auth/refresh").set("Cookie", firstRefresh).expect(401);

    // The legitimate client's current token is now revoked too.
    await agent.post("/auth/refresh").expect(401);
    const live = await prisma.session.count({ where: { userId, revokedAt: null } });
    expect(live).toBe(0);
  });

  it("logout revokes the refresh session and clears cookies", async () => {
    const { agent, userId } = await signupAgent(app, "logout");
    const res = await agent.post("/auth/logout").expect(204);
    expect(setCookies(res).os_access).toMatch(/Expires=Thu, 01 Jan 1970/);
    expect(await prisma.session.count({ where: { userId, revokedAt: null } })).toBe(0);
    await agent.post("/auth/refresh").expect(401);
  });
});
