"use client";

import type { OrderListItem } from "@ordershield/shared";
import { useEffect, useReducer } from "react";
import { IDLE_STREET, street } from "./street-trips";

/** How long each trip holds the street. An arrival also has a note to read. */
const LASTS = { arrive: 9000, approve: 4000, cancel: 1600 };

/** Turns the newest orders and the decisions made here into the courier's trips. */
export function useStreet(newest: OrderListItem[] | undefined) {
  const [state, dispatch] = useReducer(street, IDLE_STREET);
  const { trip, playing } = state;

  useEffect(() => {
    if (newest) dispatch({ type: "listed", orders: newest });
  }, [newest]);

  useEffect(() => {
    if (!trip || !playing) return;
    const timer = setTimeout(() => dispatch({ type: "ended", id: trip.id }), LASTS[trip.kind]);
    return () => clearTimeout(timer);
  }, [trip, playing]);

  return {
    trip,
    arrived: playing && trip?.kind === "arrive" ? trip.orders : null,
    decided: (decision: "APPROVE" | "CANCEL") => dispatch({ type: "decided", decision }),
  };
}
