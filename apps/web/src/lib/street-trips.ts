import type { OrderListItem } from "@ordershield/shared";

/**
 * What the courier on the overview does next. New orders bring them in with a parcel, an approval
 * sends them off with it, and a cancellation hands it back to the shop.
 */
export type Trip =
  | { id: number; kind: "arrive"; orders: OrderListItem[] }
  | { id: number; kind: "approve" | "cancel" };

export interface StreetState {
  /** Ids seen so far; null until the first list has loaded, so a page load plays nothing. */
  known: ReadonlySet<string> | null;
  /** The latest trip. It stays after it ends, because the courier stays where it left them. */
  trip: Trip | null;
  playing: boolean;
  /** New orders that came in while another trip was playing. */
  waiting: OrderListItem[];
}

export type StreetEvent =
  | { type: "listed"; orders: OrderListItem[] }
  | { type: "decided"; decision: "APPROVE" | "CANCEL" }
  | { type: "ended"; id: number };

export const IDLE_STREET: StreetState = { known: null, trip: null, playing: false, waiting: [] };

const nextId = (state: StreetState) => (state.trip?.id ?? 0) + 1;

export function street(state: StreetState, event: StreetEvent): StreetState {
  switch (event.type) {
    case "listed": {
      const { known } = state;
      const fresh = known ? event.orders.filter((o) => !known.has(o.id)) : [];
      if (known && fresh.length === 0) return state;
      const next = {
        ...state,
        known: new Set([...(known ?? []), ...event.orders.map((o) => o.id)]),
      };
      if (fresh.length === 0) return next;
      if (state.playing) return { ...next, waiting: [...fresh, ...state.waiting] };
      return { ...next, trip: { id: nextId(state), kind: "arrive", orders: fresh }, playing: true };
    }
    case "decided":
      // A person is watching for this one, so it does not wait its turn.
      return {
        ...state,
        trip: { id: nextId(state), kind: event.decision === "APPROVE" ? "approve" : "cancel" },
        playing: true,
      };
    case "ended":
      if (state.trip?.id !== event.id) return state;
      if (state.waiting.length === 0) return { ...state, playing: false };
      return {
        ...state,
        trip: { id: nextId(state), kind: "arrive", orders: state.waiting },
        waiting: [],
      };
  }
}
