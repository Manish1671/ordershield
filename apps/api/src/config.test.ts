import { describe, expect, it } from "vitest";
import { DEV_JWT_SECRET, loadConfig } from "./config";

describe("loadConfig", () => {
  it("applies defaults", () => {
    const config = loadConfig({});
    expect(config.API_PORT).toBe(4000);
    expect(config.COOKIE_SECURE).toBe(false);
  });

  it("rejects an invalid port", () => {
    expect(() => loadConfig({ API_PORT: "not-a-port" })).toThrow();
  });

  it("refuses the dev JWT secret in production", () => {
    expect(() => loadConfig({ NODE_ENV: "production", JWT_ACCESS_SECRET: DEV_JWT_SECRET })).toThrow(
      /JWT_ACCESS_SECRET/,
    );
  });

  it("rejects a short JWT secret", () => {
    expect(() => loadConfig({ JWT_ACCESS_SECRET: "too-short" })).toThrow();
  });

  it("defaults secure cookies on in production", () => {
    const config = loadConfig({
      NODE_ENV: "production",
      JWT_ACCESS_SECRET: "x".repeat(40),
      DATA_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
      PAYMENT_PROVIDER: "razorpay",
      RAZORPAY_KEY_ID: "rzp_test_x",
      RAZORPAY_KEY_SECRET: "secret",
    });
    expect(config.COOKIE_SECURE).toBe(true);
  });
});

describe("DATA_ENCRYPTION_KEY", () => {
  it("must be 32 bytes and not the dev key in production", () => {
    expect(() =>
      loadConfig({ DATA_ENCRYPTION_KEY: Buffer.alloc(16).toString("base64") }),
    ).toThrow();
    expect(() => loadConfig({ NODE_ENV: "production", JWT_ACCESS_SECRET: "x".repeat(40) })).toThrow(
      /DATA_ENCRYPTION_KEY/,
    );
  });
});

describe("PAYMENT_PROVIDER", () => {
  it("razorpay needs keys; mock is refused in production", () => {
    expect(() => loadConfig({ PAYMENT_PROVIDER: "razorpay" })).toThrow(/RAZORPAY_KEY_ID/);
    expect(loadConfig({}).PAYMENT_PROVIDER).toBe("mock");
    expect(() =>
      loadConfig({
        NODE_ENV: "production",
        JWT_ACCESS_SECRET: "x".repeat(40),
        DATA_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
      }),
    ).toThrow(/mock payment provider/);
  });

  it("allows practice payments in production only when asked to", () => {
    const production = {
      NODE_ENV: "production",
      JWT_ACCESS_SECRET: "a-real-secret-that-is-long-enough-000000",
      DATA_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
    };
    expect(() => loadConfig(production)).toThrow(/mock payment provider/);
    expect(() => loadConfig({ ...production, ALLOW_MOCK_PAYMENTS: "false" })).toThrow();
    expect(loadConfig({ ...production, ALLOW_MOCK_PAYMENTS: "true" }).PAYMENT_PROVIDER).toBe(
      "mock",
    );
  });

  it("accepts a base path only in the form the cookies need", () => {
    expect(loadConfig({}).PUBLIC_BASE_PATH).toBe("");
    expect(loadConfig({ PUBLIC_BASE_PATH: "/backend" }).PUBLIC_BASE_PATH).toBe("/backend");
    expect(() => loadConfig({ PUBLIC_BASE_PATH: "backend/" })).toThrow();
  });
});
