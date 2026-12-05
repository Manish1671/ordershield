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
    const config = loadConfig({ NODE_ENV: "production", JWT_ACCESS_SECRET: "x".repeat(40) });
    expect(config.COOKIE_SECURE).toBe(true);
  });
});
