import { HealthResponseSchema } from "@ordershield/shared";
import { describe, expect, it } from "vitest";
import { GET } from "./route";

describe("GET /api/health", () => {
  it("returns an ok health payload", async () => {
    const res = GET();
    expect(res.status).toBe(200);
    const body = HealthResponseSchema.parse(await res.json());
    expect(body).toMatchObject({ service: "web", status: "ok" });
  });
});
