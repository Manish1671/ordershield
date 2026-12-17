import { describe, expect, it } from "vitest";
import { signWebhook, verifyWebhookSignature } from "./node";

const SECRET = "whsec_test";
const BODY = '{"externalId":"1"}';

describe("webhook signatures", () => {
  it("verifies a fresh signature over the exact body", () => {
    const now = 1_800_000_000;
    expect(verifyWebhookSignature(SECRET, BODY, signWebhook(SECRET, BODY, now), now)).toBe("ok");
  });

  it("rejects a changed body, a wrong secret and a malformed header", () => {
    const now = 1_800_000_000;
    const sig = signWebhook(SECRET, BODY, now);
    expect(verifyWebhookSignature(SECRET, `${BODY} `, sig, now)).toBe("mismatch");
    expect(verifyWebhookSignature("other", BODY, sig, now)).toBe("mismatch");
    expect(verifyWebhookSignature(SECRET, BODY, undefined, now)).toBe("malformed");
    expect(verifyWebhookSignature(SECRET, BODY, "t=abc,v1=zz", now)).toBe("malformed");
  });

  it("rejects timestamps outside the tolerance window (replays)", () => {
    const sig = signWebhook(SECRET, BODY, 1_800_000_000);
    expect(verifyWebhookSignature(SECRET, BODY, sig, 1_800_000_000 + 301)).toBe("expired");
    expect(verifyWebhookSignature(SECRET, BODY, sig, 1_800_000_000 - 301)).toBe("expired");
  });
});
