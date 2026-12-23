import { describe, expect, it } from "vitest";
import { journey, type JourneyInput, whereabouts } from "./journey";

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
        verification: { status: "PENDING", respondedAt: null, timedOut: false },
      }),
    ).toEqual(["done", "done", "current", "upcoming", "upcoming"]);
  });

  it("blames the customer for silence only when the time ran out", () => {
    const asked = (timedOut: boolean) =>
      journey({
        ...base,
        status: "CONFIRMED",
        risk,
        verification: { status: "EXPIRED", respondedAt: null, timedOut },
      })[2];
    expect(asked(true)).toMatchObject({ state: "failed", detail: "Did not reply in time" });
    expect(asked(false)).toMatchObject({ state: "skipped", detail: "Decided without a reply" });
  });

  it("marks a refused delivery as failed", () => {
    const steps = journey({
      ...base,
      status: "CONFIRMED",
      risk,
      verification: { status: "CONFIRMED", respondedAt: "2026-12-01T11:00:00Z", timedOut: false },
      outcome: { status: "RTO", occurredAt: "2026-12-06T10:00:00Z" },
    });
    expect(steps[2]?.detail).toBe("Confirmed the order");
    expect(steps[4]).toMatchObject({ state: "failed", detail: "Returned to origin" });
  });

  it("never expects a delivery for a cancelled order", () => {
    expect(states({ status: "CANCELLED", risk }).slice(3)).toEqual(["failed", "skipped"]);
  });
});

describe("whereabouts", () => {
  const at = (o: Partial<JourneyInput>) => whereabouts({ ...base, ...o }, "Indore");
  const outcome = (status: string) => ({ status, occurredAt: "2026-12-06T10:00:00Z" });

  it.each([
    [{}, "scale"],
    [{ status: "AWAITING_CUSTOMER", risk }, "phone"],
    [{ status: "ON_HOLD", risk }, "gate"],
    [{ status: "APPROVED", risk }, "road"],
    [{ status: "CANCELLED", risk }, "cancelled"],
    [{ status: "CONFIRMED", risk, outcome: outcome("DELIVERED") }, "door"],
    [{ status: "CONFIRMED", risk, outcome: outcome("RTO") }, "returned"],
  ] as [Partial<JourneyInput>, string][])("puts %j at the %s", (o, place) =>
    expect(at(o).place).toBe(place),
  );

  it("says an order is on its way only once it has shipped", () => {
    expect(at({ status: "CONFIRMED", risk }).line).toBe("Cleared to ship to Indore.");
    expect(at({ status: "SHIPPED", risk }).line).toBe("On its way to Indore.");
  });
});
