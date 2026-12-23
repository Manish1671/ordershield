import type { OrderStatus, OutcomeStatus } from "@ordershield/shared";

export type StepState = "done" | "current" | "skipped" | "failed" | "upcoming";

export interface JourneyStep {
  label: string;
  detail: string;
  /** ISO time the step happened, when known. */
  at: string | null;
  state: StepState;
}

export interface JourneyInput {
  status: OrderStatus;
  placedAt: string;
  risk: { score: number; createdAt: string } | null;
  /** A link also ends as EXPIRED when the merchant decides first; `timedOut` tells them apart. */
  verification: { status: string; respondedAt: string | null; timedOut: boolean } | null;
  outcome: { status: string; occurredAt: string } | null;
}

const REPLIES: Record<string, string> = {
  CONFIRMED: "Confirmed the order",
  ADDRESS_UPDATED: "Fixed the address",
  PAID: "Paid online",
  CANCELLED: "Cancelled the order",
  EXPIRED: "Did not reply in time",
};

/** The five stops of an order, from checkout to the customer's door (or back again). */
export function journey(o: JourneyInput): JourneyStep[] {
  const cancelled = o.status === "CANCELLED";
  const cleared = o.status === "APPROVED" || o.status === "CONFIRMED" || o.status === "SHIPPED";
  const reply = o.verification?.respondedAt ? REPLIES[o.verification.status] : undefined;
  const expired = o.verification?.status === "EXPIRED" && o.verification.timedOut;
  const overtaken = !reply && !expired && (cleared || cancelled);

  const customer: JourneyStep = !o.verification
    ? {
        label: "Customer asked",
        detail: o.risk ? "Not needed" : "",
        at: null,
        state: o.risk ? "skipped" : "upcoming",
      }
    : {
        label: "Customer asked",
        detail:
          reply ??
          (expired
            ? REPLIES.EXPIRED!
            : overtaken
              ? "Decided without a reply"
              : "Waiting for a reply"),
        at: o.verification.respondedAt,
        state: expired ? "failed" : reply ? "done" : overtaken ? "skipped" : "current",
      };

  const decision: JourneyStep = {
    label: "Decision",
    at: null,
    ...(cancelled
      ? { detail: "Cancelled, not shipped", state: "failed" as const }
      : cleared
        ? { detail: "Cleared to ship", state: "done" as const }
        : o.status === "ON_HOLD"
          ? { detail: "On hold for review", state: "current" as const }
          : { detail: "", state: "upcoming" as const }),
  };

  const outcome = o.outcome?.status as OutcomeStatus | undefined;
  return [
    { label: "Placed", detail: "", at: o.placedAt, state: "done" },
    {
      label: "Scored",
      detail: o.risk ? `${o.risk.score} out of 100` : "Waiting for the risk service",
      at: o.risk?.createdAt ?? null,
      state: o.risk ? "done" : "current",
    },
    customer,
    decision,
    {
      label: "Delivery",
      at: o.outcome?.occurredAt ?? null,
      ...(outcome === "DELIVERED"
        ? { detail: "Delivered", state: "done" as const }
        : outcome === "RTO"
          ? { detail: "Returned to origin", state: "failed" as const }
          : cancelled
            ? { detail: "Never shipped", state: "skipped" as const }
            : {
                detail: cleared ? "No outcome yet" : "",
                state: cleared ? ("current" as const) : ("upcoming" as const),
              }),
    },
  ];
}

/** Where the parcel stands on the order's road. */
export type Place = "scale" | "phone" | "gate" | "road" | "door" | "returned" | "cancelled";

/** Where the order is now, and that in one plain sentence. */
export function whereabouts(o: JourneyInput, city: string): { place: Place; line: string } {
  if (o.outcome?.status === "DELIVERED") return { place: "door", line: `Delivered in ${city}.` };
  if (o.outcome?.status === "RTO")
    return { place: "returned", line: `Sent back from ${city}, not delivered.` };
  switch (o.status) {
    case "CANCELLED":
      return { place: "cancelled", line: "Cancelled before it shipped." };
    case "SHIPPED":
      return { place: "road", line: `On its way to ${city}.` };
    case "APPROVED":
    case "CONFIRMED":
      return { place: "road", line: `Cleared to ship to ${city}.` };
    case "ON_HOLD":
      return { place: "gate", line: "Stopped here until you decide." };
    case "AWAITING_CUSTOMER":
      return { place: "phone", line: "Waiting for the customer to answer." };
    default:
      return {
        place: "scale",
        line: o.risk ? "Scored. Your rules run next." : "Being scored now.",
      };
  }
}
