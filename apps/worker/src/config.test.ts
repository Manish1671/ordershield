import { describe, expect, it } from "vitest";
import { redisConnectionFromUrl } from "./config";

describe("redisConnectionFromUrl", () => {
  it("parses host and port", () => {
    expect(redisConnectionFromUrl("redis://redis:6380")).toEqual({ host: "redis", port: 6380 });
  });

  it("defaults the port and decodes credentials", () => {
    expect(redisConnectionFromUrl("redis://user:p%40ss@localhost")).toEqual({
      host: "localhost",
      port: 6379,
      username: "user",
      password: "p@ss",
    });
  });
});
