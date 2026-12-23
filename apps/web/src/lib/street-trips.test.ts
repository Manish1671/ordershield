import type { OrderListItem } from "@ordershield/shared";
import { describe, expect, it } from "vitest";
import { IDLE_STREET, street, type StreetEvent } from "./street-trips";

const order = (id: string) => ({ id }) as OrderListItem;
const listed = (...ids: string[]): StreetEvent => ({ type: "listed", orders: ids.map(order) });
const run = (...events: StreetEvent[]) => events.reduce(street, IDLE_STREET);

describe("street trips", () => {
  it("plays nothing for the orders that were there when the page opened", () => {
    expect(run(listed("a", "b"))).toMatchObject({ trip: null, playing: false });
  });

  it("brings in orders that arrive later, once", () => {
    const state = run(listed("a"), listed("b", "a"));
    expect(state).toMatchObject({
      playing: true,
      trip: { id: 1, kind: "arrive", orders: [{ id: "b" }] },
    });
    expect(street(state, listed("b", "a"))).toBe(state);
  });

  it("treats the first order of an empty brand as new", () => {
    expect(run(listed(), listed("a")).trip).toMatchObject({ kind: "arrive" });
  });

  it("keeps orders that arrive during a trip for the next one", () => {
    const busy = run(listed("a"), listed("b", "a"), listed("c", "b", "a"));
    expect(busy).toMatchObject({ trip: { id: 1 }, waiting: [{ id: "c" }] });
    expect(street(busy, { type: "ended", id: 1 })).toMatchObject({
      playing: true,
      trip: { id: 2, kind: "arrive", orders: [{ id: "c" }] },
      waiting: [],
    });
  });

  it("plays a decision at once, and ignores the end of the trip it replaced", () => {
    const state = run(listed("a"), listed("b", "a"), { type: "decided", decision: "APPROVE" });
    expect(state).toMatchObject({ playing: true, trip: { id: 2, kind: "approve" } });
    expect(street(state, { type: "ended", id: 1 })).toBe(state);
    expect(street(state, { type: "ended", id: 2 })).toMatchObject({
      playing: false,
      trip: { id: 2 },
    });
  });

  it("hands a cancelled parcel back", () => {
    expect(run(listed("a"), { type: "decided", decision: "CANCEL" }).trip?.kind).toBe("cancel");
  });
});
