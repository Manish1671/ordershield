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
  verification: { status: string; respondedAt: string | null } | null;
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
  const expired = o.verification?.status === "EXPIRED";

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
          (expired ? REPLIES.EXPIRED! : cleared || cancelled ? "Closed" : "Waiting for a reply"),
        at: o.verification.respondedAt,
        state: expired ? "failed" : reply || cleared || cancelled ? "done" : "current",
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
