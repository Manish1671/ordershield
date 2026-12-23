import { describe, expect, it } from "vitest";
import { describeEvent } from "./event-text";

const say = (type: string, payload: unknown = {}) =>
  describeEvent({ type, payload, actorType: "SYSTEM" });

describe("describeEvent", () => {
  it("puts scores, rules and payments in plain words", () => {
    expect(say("risk.scored", { score: 75, band: "HIGH" })).toEqual({
      title: "Scored 75 out of 100",
      detail: "High risk",
    });
    expect(say("rules.evaluated", { matchedRuleIds: ["a", "b"], status: "ON_HOLD" })).toEqual({
      title: "2 rules matched",
      detail: "Held for review",
    });
    expect(say("payment.captured", { amountPaise: 684_900 }).title).toBe(
      "The customer paid ₹6,849 online",
    );
    expect(say("verification.sent", { channel: "WHATSAPP" }).title).toBe(
      "Asked the customer by WhatsApp",
    );
  });

  it("keeps a team member's note and copes with unknown or empty events", () => {
    expect(say("merchant.approved", { note: "Called them" }).detail).toBe("Called them");
    expect(say("something.new", null)).toEqual({ title: "Something new", detail: null });
    expect(say("risk.scored", null).title).toBe("Scored – out of 100");
  });
});
