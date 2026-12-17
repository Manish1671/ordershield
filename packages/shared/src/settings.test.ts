import { describe, expect, it } from "vitest";
import { parseBrandSettings } from "./settings";

describe("parseBrandSettings", () => {
  it("fills defaults", () => {
    expect(parseBrandSettings({})).toEqual({
      verificationChannel: "WHATSAPP",
      reminderMinutes: [60, 360],
      expiryHours: 24,
      onExpiry: "HOLD",
      rtoCostRupees: null,
    });
  });

  it("keeps valid keys and replaces only invalid ones", () => {
    const s = parseBrandSettings({ verificationChannel: "SMS", expiryHours: -4, junk: 1 });
    expect(s.verificationChannel).toBe("SMS");
    expect(s.expiryHours).toBe(24);
    expect(s).not.toHaveProperty("junk");
  });
});
