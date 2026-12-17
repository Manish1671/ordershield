import { createHash, createHmac } from "node:crypto";

/**
 * The token in a customer's verification link: HMAC-SHA256(secret, verificationId), base64url.
 * Deterministic, so reminders can rebuild the same link; the database stores only SHA-256 of it,
 * so a database leak alone does not reveal working links.
 */
export function verificationToken(secret: string, verificationId: string): string {
  return createHmac("sha256", secret).update(`verification:${verificationId}`).digest("base64url");
}

export function tokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function verificationUrl(publicWebUrl: string, token: string): string {
  return new URL(`/v/${token}`, publicWebUrl).toString();
}
