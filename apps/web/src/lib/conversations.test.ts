import { describe, expect, it } from "vitest";
import { type MessageRow, toConversations } from "./conversations";

const row = (over: Partial<MessageRow>): MessageRow => ({
  id: "m",
  orderId: "o1",
  channel: "WHATSAPP",
  recipient: "+910000000000",
  purpose: "verification",
  subject: null,
  body: "Hi",
  provider: "log",
  status: "SENT",
  error: null,
  createdAt: "2026-12-20T10:00:00Z",
  order: {
    orderNumber: "#1",
    externalId: "x1",
    customer: { name: "Asha Verma" },
    verifications: [{ status: "SENT", respondedAt: null }],
  },
  ...over,
});

describe("toConversations", () => {
  it("groups by order, oldest message first, latest conversation first", () => {
    const list = toConversations([
      row({ id: "3", orderId: "o2" }),
      row({ id: "2", purpose: "reminder", status: "FAILED" }),
      row({ id: "1" }),
    ]);
    expect(list.map((c) => c.orderId)).toEqual(["o2", "o1"]);
    expect(list[1]!.messages.map((m) => m.id)).toEqual(["1", "2"]);
    expect(list[1]!.failed).toBe(true);
    expect(list[1]!.answer).toBeNull();
  });

  it("shows an answer only when the customer gave one", () => {
    const order = (status: string, respondedAt: string | null) =>
      toConversations([
        row({ order: { ...row({}).order, verifications: [{ status, respondedAt }] } }),
      ])[0]!.answer;
    expect(order("CONFIRMED", "2026-12-20T10:05:00Z")).toMatchObject({
      text: "Confirmed the order",
    });
    expect(order("CANCELLED", "2026-12-20T10:05:00Z")).toMatchObject({ tone: "bad" });
    expect(order("EXPIRED", null)).toBeNull();
  });
});
