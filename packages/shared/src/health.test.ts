import { describe, expect, it } from "vitest";
import { buildHealthResponse, HealthResponseSchema } from "./health";

describe("buildHealthResponse", () => {
  it("reports ok when every dependency is up", () => {
    const res = buildHealthResponse("api", "0.0.0", { database: "up", redis: "up" });
    expect(res.status).toBe("ok");
    expect(HealthResponseSchema.parse(res)).toEqual(res);
  });

  it("reports degraded when any dependency is down", () => {
    const res = buildHealthResponse("worker", "0.0.0", { redis: "down" });
    expect(res.status).toBe("degraded");
  });

  it("reports ok with no dependencies", () => {
    expect(buildHealthResponse("web", "0.0.0").status).toBe("ok");
  });
});
