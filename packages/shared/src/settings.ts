import { z } from "zod";
import { VERIFICATION_CHANNELS } from "./rules";

/**
 * Per-brand settings, stored as JSON on the brand and always read through this schema so that
 * missing keys fall back to defaults. Defaults are editable starting points, not data.
 */
export const BrandSettingsSchema = z.object({
  /** Default channel for verification messages (a rule can override it). */
  verificationChannel: z.enum(VERIFICATION_CHANNELS).default("WHATSAPP"),
  /** Minutes after the first message at which to send reminders, in order. */
  reminderMinutes: z
    .array(
      z
        .number()
        .int()
        .min(5)
        .max(7 * 24 * 60),
    )
    .max(5)
    .default([60, 360]),
  /** Hours the customer has to respond before the verification expires. */
  expiryHours: z.number().int().min(1).max(168).default(24),
  /** What happens to an order whose verification expires unanswered. */
  onExpiry: z.enum(["HOLD", "CANCEL", "APPROVE"]).default("HOLD"),
  /**
   * The brand's own cost of one RTO (two-way shipping + handling), in rupees. Used only to
   * estimate savings; null until the merchant sets it, and then the dashboard shows no estimate.
   */
  rtoCostRupees: z.number().nonnegative().max(100_000).nullable().default(null),
});
export type BrandSettings = z.infer<typeof BrandSettingsSchema>;

/** Reads stored settings, tolerating unknown/invalid keys by falling back to defaults per key. */
export function parseBrandSettings(raw: unknown): BrandSettings {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const result: Record<string, unknown> = {};
  for (const [key, schema] of Object.entries(BrandSettingsSchema.shape)) {
    const parsed = (schema as z.ZodType).safeParse(obj[key]);
    result[key] = parsed.success ? parsed.data : (schema as z.ZodType).parse(undefined);
  }
  return result as BrandSettings;
}

export const UpdateBrandSettingsSchema = BrandSettingsSchema.partial();
export type UpdateBrandSettings = z.infer<typeof UpdateBrandSettingsSchema>;
