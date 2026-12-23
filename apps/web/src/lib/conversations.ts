/** One row of GET /messages. */
export interface MessageRow {
  id: string;
  orderId: string;
  channel: string;
  recipient: string;
  purpose: string;
  subject: string | null;
  body: string;
  provider: string;
  status: string;
  error: string | null;
  createdAt: string;
  order: {
    orderNumber: string | null;
    externalId: string;
    customer: { name: string | null };
    verifications: { status: string; respondedAt: string | null }[];
  };
}

export interface Conversation {
  orderId: string;
  order: MessageRow["order"];
  recipient: string;
  channel: string;
  /** Oldest first, the way a chat reads. */
  messages: MessageRow[];
  /** What the customer did on the page behind the link, once they did something. */
  answer: { text: string; tone: "good" | "bad"; at: string } | null;
  failed: boolean;
}

const ANSWERS: Record<string, { text: string; tone: "good" | "bad" }> = {
  CONFIRMED: { text: "Confirmed the order", tone: "good" },
  ADDRESS_UPDATED: { text: "Fixed the address", tone: "good" },
  PAID: { text: "Paid online", tone: "good" },
  CANCELLED: { text: "Cancelled the order", tone: "bad" },
};

/** Groups messages by order. Keeps the order they came in: the latest conversation first. */
export function toConversations(rows: MessageRow[]): Conversation[] {
  const byOrder = new Map<string, Conversation>();
  for (const m of rows) {
    const existing = byOrder.get(m.orderId);
    if (existing) {
      existing.messages.unshift(m);
      existing.failed ||= m.status === "FAILED";
      continue;
    }
    const answered = m.order.verifications.find((v) => v.respondedAt && ANSWERS[v.status]);
    byOrder.set(m.orderId, {
      orderId: m.orderId,
      order: m.order,
      recipient: m.recipient,
      channel: m.channel,
      messages: [m],
      answer: answered ? { ...ANSWERS[answered.status]!, at: answered.respondedAt! } : null,
      failed: m.status === "FAILED",
    });
  }
  return [...byOrder.values()];
}
