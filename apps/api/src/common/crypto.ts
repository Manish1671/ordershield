import { createHash, randomBytes } from "node:crypto";

/** Hex SHA-256. Used for high-entropy secrets (refresh tokens, API keys), never for passwords. */
export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

/** URL-safe random token with `bytes` bytes of entropy. */
export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}
