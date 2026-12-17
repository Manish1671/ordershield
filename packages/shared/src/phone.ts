/**
 * Normalizes an Indian mobile number to E.164 ("+91" + 10 digits).
 *
 * Accepts the shapes stores actually send: "+91 98765 43210", "919876543210", "09876543210",
 * "98765-43210". Indian mobile numbers are 10 digits starting with 6-9 (TRAI numbering plan).
 * Returns null for anything else, so callers can reject or flag the order.
 */
export function normalizeIndianMobile(raw: string): string | null {
  const digits = raw.replace(/[\s\-().]/g, "");
  if (!/^\+?\d+$/.test(digits)) return null;
  let national: string;
  if (digits.startsWith("+")) {
    if (!digits.startsWith("+91")) return null;
    national = digits.slice(3);
  } else if (digits.length === 12 && digits.startsWith("91")) {
    national = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith("0")) {
    national = digits.slice(1);
  } else {
    national = digits;
  }
  return /^[6-9]\d{9}$/.test(national) ? `+91${national}` : null;
}

/** Last four digits only, for showing a phone number on public pages and in logs. */
export function maskPhone(e164: string): string {
  return `${"•".repeat(Math.max(0, e164.length - 4))}${e164.slice(-4)}`;
}
