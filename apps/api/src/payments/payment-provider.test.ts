import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { MockPaymentProvider, RazorpayProvider } from "./payment-provider";

describe("RazorpayProvider", () => {
  const provider = new RazorpayProvider("rzp_test_key", "key_secret", "wh_secret");

  it("verifies the checkout signature HMAC(key_secret, order|payment)", () => {
    const sig = createHmac("sha256", "key_secret").update("order_1|pay_1").digest("hex");
    expect(provider.verifyCheckout("order_1", "pay_1", sig)).toBe(true);
    expect(provider.verifyCheckout("order_1", "pay_2", sig)).toBe(false);
    expect(provider.verifyCheckout("order_1", "pay_1", "zz")).toBe(false);
  });

  it("verifies webhook bodies with the webhook secret", () => {
    const body = Buffer.from('{"event":"payment.captured"}');
    const sig = createHmac("sha256", "wh_secret").update(body).digest("hex");
    expect(provider.verifyWebhook(body, sig)).toBe(true);
    expect(provider.verifyWebhook(Buffer.from("{}"), sig)).toBe(false);
    expect(provider.verifyWebhook(body, undefined)).toBe(false);
  });

  it("creates orders with basic auth and amount in paise", async () => {
    let seen: { url: string; init: RequestInit } | undefined;
    const fake = (async (url: string, init: RequestInit) => {
      seen = { url, init };
      return new Response(JSON.stringify({ id: "order_ABC" }), { status: 200 });
    }) as unknown as typeof fetch;
    const p = new RazorpayProvider("rzp_test_key", "key_secret", undefined, fake);
    const res = await p.createOrder({
      amountPaise: 123_400,
      receipt: "r".repeat(60),
      notes: { a: "b" },
    });
    expect(res.providerOrderId).toBe("order_ABC");
    expect(seen?.url).toBe("https://api.razorpay.com/v1/orders");
    const body = JSON.parse(String(seen?.init.body));
    expect(body).toMatchObject({ amount: 123_400, currency: "INR" });
    expect(body.receipt).toHaveLength(40);
    expect((seen?.init.headers as Record<string, string>).authorization).toBe(
      `Basic ${Buffer.from("rzp_test_key:key_secret").toString("base64")}`,
    );
  });
});

describe("MockPaymentProvider", () => {
  it("signs and verifies like Razorpay with its own secret", async () => {
    const p = new MockPaymentProvider();
    const { providerOrderId } = await p.createOrder();
    expect(p.verifyCheckout(providerOrderId, "pay_x", p.sign(providerOrderId, "pay_x"))).toBe(true);
    expect(p.verifyCheckout(providerOrderId, "pay_y", p.sign(providerOrderId, "pay_x"))).toBe(
      false,
    );
  });
});
