import { describe, expect, it } from "vitest";
import { journey, type JourneyInput } from "./journey";

const base: JourneyInput = {
  status: "RECEIVED",
  placedAt: "2026-12-01T10:00:00Z",
  risk: null,
  verification: null,
  outcome: null,
};
const risk = { score: 72, createdAt: "2026-12-01T10:00:01Z" };
const states = (o: Partial<JourneyInput>) => journey({ ...base, ...o }).map((s) => s.state);

describe("journey", () => {
  it("waits at scoring for a new order", () => {
    expect(states({})).toEqual(["done", "current", "upcoming", "upcoming", "upcoming"]);
  });

  it("skips the customer when no rule asked for them", () => {
    expect(states({ status: "APPROVED", risk })).toEqual([
      "done",
      "done",
      "skipped",
      "done",
      "current",
    ]);
  });

  it("waits for the customer's reply", () => {
    expect(
      states({
        status: "AWAITING_CUSTOMER",
        risk,
        verification: { status: "PENDING", respondedAt: null },
      }),
    ).toEqual(["done", "done", "current", "upcoming", "upcoming"]);
  });

  it("marks a refused delivery as failed", () => {
    const steps = journey({
      ...base,
      status: "CONFIRMED",
      risk,
      verification: { status: "CONFIRMED", respondedAt: "2026-12-01T11:00:00Z" },
      outcome: { status: "RTO", occurredAt: "2026-12-06T10:00:00Z" },
    });
    expect(steps[2]?.detail).toBe("Confirmed the order");
    expect(steps[4]).toMatchObject({ state: "failed", detail: "Returned to origin" });
  });

  it("never expects a delivery for a cancelled order", () => {
    expect(states({ status: "CANCELLED", risk }).slice(3)).toEqual(["failed", "skipped"]);
  });
});
