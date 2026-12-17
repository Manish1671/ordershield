import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export interface CreateProviderOrder {
  amountPaise: number;
  /** Our reference, max 40 chars (Razorpay's receipt limit). */
  receipt: string;
  notes: Record<string, string>;
}

export interface PaymentProvider {
  readonly name: "razorpay" | "mock";
  /** Public key the browser checkout needs (null for mock). */
  readonly publicKey: string | null;
  createOrder(input: CreateProviderOrder): Promise<{ providerOrderId: string }>;
  /** Verifies the signature the checkout returns for a successful payment. */
  verifyCheckout(providerOrderId: string, providerPaymentId: string, signature: string): boolean;
  /** Verifies a provider webhook body (null when the provider has no webhooks). */
  verifyWebhook(rawBody: Buffer, signature: string | undefined): boolean;
}

export const PAYMENT_PROVIDER = Symbol("PAYMENT_PROVIDER");

function hmacHex(secret: string, data: string | Buffer): string {
  return createHmac("sha256", secret).update(data).digest("hex");
}

function safeEqualHex(a: string, b: string): boolean {
  if (!/^[0-9a-f]+$/i.test(b) || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}

/**
 * Razorpay Orders API + Standard Checkout. The checkout's success signature is
 * HMAC-SHA256(key_secret, "<order_id>|<payment_id>"); webhook bodies are signed with the webhook
 * secret in X-Razorpay-Signature. Test-mode keys (rzp_test_…) never move real money.
 */
export class RazorpayProvider implements PaymentProvider {
  readonly name = "razorpay" as const;

  constructor(
    private readonly keyId: string,
    private readonly keySecret: string,
    private readonly webhookSecret: string | undefined,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  get publicKey(): string {
    return this.keyId;
  }

  async createOrder(input: CreateProviderOrder): Promise<{ providerOrderId: string }> {
    const res = await this.fetchFn("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        authorization: `Basic ${Buffer.from(`${this.keyId}:${this.keySecret}`).toString("base64")}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        amount: input.amountPaise,
        currency: "INR",
        receipt: input.receipt.slice(0, 40),
        notes: input.notes,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const data = (await res.json().catch(() => ({}))) as {
      id?: string;
      error?: { description?: string };
    };
    if (!res.ok || !data.id) {
      throw new Error(
        `Razorpay order failed (HTTP ${res.status}): ${data.error?.description ?? "unknown"}`,
      );
    }
    return { providerOrderId: data.id };
  }

  verifyCheckout(providerOrderId: string, providerPaymentId: string, signature: string): boolean {
    return safeEqualHex(
      hmacHex(this.keySecret, `${providerOrderId}|${providerPaymentId}`),
      signature,
    );
  }

  verifyWebhook(rawBody: Buffer, signature: string | undefined): boolean {
    if (!this.webhookSecret || !signature) return false;
    return safeEqualHex(hmacHex(this.webhookSecret, rawBody), signature);
  }
}

/**
 * Local stand-in for development and tests: orders get fake ids and the "checkout" is a page in
 * the web app. Its signature scheme mirrors Razorpay's with a per-process secret, so the confirm
 * path is exercised the same way. Refused in production by config validation.
 */
export class MockPaymentProvider implements PaymentProvider {
  readonly name = "mock" as const;
  readonly publicKey = null;
  private readonly secret = randomBytes(32).toString("hex");

  async createOrder(): Promise<{ providerOrderId: string }> {
    return { providerOrderId: `order_mock_${randomBytes(8).toString("hex")}` };
  }

  /** Signs a mock payment as the mock checkout would. */
  sign(providerOrderId: string, providerPaymentId: string): string {
    return hmacHex(this.secret, `${providerOrderId}|${providerPaymentId}`);
  }

  verifyCheckout(providerOrderId: string, providerPaymentId: string, signature: string): boolean {
    return safeEqualHex(this.sign(providerOrderId, providerPaymentId), signature);
  }

  verifyWebhook(): boolean {
    return false;
  }
}
