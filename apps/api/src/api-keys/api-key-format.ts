import { randomBytes } from "node:crypto";
import { randomToken, sha256 } from "../common/crypto";

/**
 * Key format: `osk_<12 hex>_<43 base64url>`, e.g. `osk_3f9a2c1b7d4e_Qm9…`.
 * - `osk_` makes keys recognisable to humans and secret scanners.
 * - The 12-hex part is the public prefix shown in the dashboard.
 * - The rest is 256 bits of randomness.
 */
const KEY_PATTERN = /^osk_[0-9a-f]{12}_[A-Za-z0-9_-]{43}$/;

export interface GeneratedApiKey {
  key: string;
  prefix: string;
  keyHash: string;
}

export function generateApiKey(): GeneratedApiKey {
  const prefix = `osk_${randomBytes(6).toString("hex")}`;
  const key = `${prefix}_${randomToken(32)}`;
  return { key, prefix, keyHash: sha256(key) };
}

export function isWellFormedApiKey(key: string): boolean {
  return KEY_PATTERN.test(key);
}

export function hashApiKey(key: string): string {
  return sha256(key);
}
