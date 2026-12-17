/**
 * Node-only helpers (they use node:crypto), kept out of the main entry so the browser bundle of
 * apps/web never pulls them in. Import from "@ordershield/shared/node".
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export const SIGNATURE_HEADER = "x-ordershield-signature";
export const STORE_HEADER = "x-ordershield-store";

/** How far a signature timestamp may be from now before it is rejected (replay protection). */
export const SIGNATURE_TOLERANCE_SECONDS = 300;

function digest(secret: string, timestamp: number, rawBody: string | Buffer): string {
  return createHmac("sha256", secret).update(`${timestamp}.`).update(rawBody).digest("hex");
}

/**
 * Signs a webhook body: `t=<unix seconds>,v1=<hex HMAC-SHA256(secret, "<t>.<raw body>")>`.
 * Binding the timestamp into the MAC means a captured request cannot be replayed later.
 */
export function signWebhook(
  secret: string,
  rawBody: string | Buffer,
  timestamp = Math.floor(Date.now() / 1000),
): string {
  return `t=${timestamp},v1=${digest(secret, timestamp, rawBody)}`;
}

export type SignatureCheck = "ok" | "malformed" | "expired" | "mismatch";

export function verifyWebhookSignature(
  secret: string,
  rawBody: string | Buffer,
  header: string | undefined,
  nowSeconds = Math.floor(Date.now() / 1000),
  toleranceSeconds = SIGNATURE_TOLERANCE_SECONDS,
): SignatureCheck {
  if (!header) return "malformed";
  const parts = Object.fromEntries(
    header.split(",").map((part) => {
      const i = part.indexOf("=");
      return [part.slice(0, i).trim(), part.slice(i + 1).trim()];
    }),
  );
  const t = Number(parts.t);
  const v1 = parts.v1;
  if (!Number.isInteger(t) || !v1 || !/^[0-9a-f]{64}$/.test(v1)) return "malformed";
  if (Math.abs(nowSeconds - t) > toleranceSeconds) return "expired";
  const expected = Buffer.from(digest(secret, t, rawBody), "hex");
  return timingSafeEqual(expected, Buffer.from(v1, "hex")) ? "ok" : "mismatch";
}
