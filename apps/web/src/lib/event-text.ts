import { humanize, rupees } from "./format";

export interface OrderEvent {
  type: string;
  actorType: string;
  payload: unknown;
}

const REMINDER_CHANNEL: Record<string, string> = {
  WHATSAPP: "WhatsApp",
  SMS: "SMS",
  EMAIL: "email",
};

/** One history entry in plain words: what happened, and the detail worth knowing. */
export function describeEvent(event: OrderEvent): { title: string; detail: string | null } {
  const p = (event.payload && typeof event.payload === "object" ? event.payload : {}) as Record<
    string,
    unknown
  >;
  const text = (key: string) => (typeof p[key] === "string" ? (p[key] as string) : null);
  const number = (key: string) => (typeof p[key] === "number" ? (p[key] as number) : null);
  const channel = REMINDER_CHANNEL[text("channel") ?? ""];
  const status = text("status");

  switch (event.type) {
    case "order.received":
      return { title: "The store sent this order", detail: null };
    case "risk.scored":
      return {
        title: `Scored ${number("score") ?? "–"} out of 100`,
        detail: text("band") && `${humanize(text("band")!)} risk`,
      };
    case "rules.evaluated": {
      const n = Array.isArray(p.matchedRuleIds) ? p.matchedRuleIds.length : 0;
      const next: Record<string, string> = {
        APPROVED: "cleared to ship",
        ON_HOLD: "held for review",
        AWAITING_CUSTOMER: "the customer has to answer first",
        CANCELLED: "cancelled",
      };
      const result = status && next[status];
      return {
        title: n === 0 ? "No rule matched" : `${n} rule${n === 1 ? "" : "s"} matched`,
        detail: result ? result.charAt(0).toUpperCase() + result.slice(1) : null,
      };
    }
    case "verification.sent":
      return { title: `Asked the customer${channel ? ` by ${channel}` : ""}`, detail: null };
    case "verification.reminder_sent":
      return { title: `Reminded the customer${channel ? ` by ${channel}` : ""}`, detail: null };
    case "verification.confirmed":
      return { title: "The customer confirmed the order", detail: null };
    case "verification.address_updated":
      return { title: "The customer confirmed with a new address", detail: null };
    case "verification.cancelled":
      return { title: "The customer cancelled the order", detail: text("reason") };
    case "verification.expired":
      return { title: "The customer did not answer in time", detail: null };
    case "address.updated":
      return { title: "The customer corrected the address", detail: null };
    case "payment.started":
      return {
        title: "The customer opened the payment page",
        detail: number("amountPaise") !== null ? `To pay ${rupees(number("amountPaise")!)}` : null,
      };
    case "payment.captured":
      return {
        title:
          number("amountPaise") !== null
            ? `The customer paid ${rupees(number("amountPaise")!)} online`
            : "The customer paid online",
        detail: "Nothing to collect at the door",
      };
    case "payment.failed":
      return { title: "An online payment failed", detail: text("reason") };
    case "merchant.approved":
      return { title: "Your team approved the order", detail: text("note") };
    case "merchant.cancelled":
      return { title: "Your team cancelled the order", detail: text("note") };
    case "outcome.recorded":
    case "outcome.corrected": {
      const what = status === "RTO" ? "Returned to origin" : status ? humanize(status) : "Outcome";
      return {
        title:
          event.type === "outcome.corrected" ? `Outcome corrected: ${what.toLowerCase()}` : what,
        detail: text("reason"),
      };
    }
    default:
      return { title: humanize(event.type), detail: text("reason") ?? text("note") };
  }
}
