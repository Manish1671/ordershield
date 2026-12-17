import { z } from "zod";
import { RISK_BANDS } from "./order-views";

/** Response of the risk service's POST /v1/score (services/risk). */
export const RiskScoreResponseSchema = z.object({
  score: z.number().int().min(0).max(100),
  band: z.enum(RISK_BANDS),
  reasons: z.array(z.object({ code: z.string(), message: z.string(), weight: z.number() })),
  addressQuality: z.object({
    score: z.number().int().min(0).max(100),
    issues: z.array(
      z.object({
        code: z.string(),
        message: z.string(),
        penalty: z.number(),
        suggestion: z.string(),
      }),
    ),
  }),
  features: z.record(z.string(), z.union([z.number(), z.string(), z.boolean(), z.null()])),
  modelVersion: z.string(),
});
export type RiskScoreResponse = z.infer<typeof RiskScoreResponseSchema>;
export type AddressQualityResult = RiskScoreResponse["addressQuality"];

export interface OutcomeCounts {
  delivered: number;
  rto: number;
}

/** Request body of POST /v1/score. */
export interface RiskScoreRequest {
  order: {
    amountPaise: number;
    paymentMethod: "COD" | "PREPAID";
    itemCount: number;
    placedAt: string;
  };
  customer: {
    phoneE164: string;
    name: string | null;
    email: string | null;
    priorOrders: number;
    priorDelivered: number;
    priorRto: number;
    priorCancelled: number;
  };
  address: {
    line1: string;
    line2: string | null;
    landmark: string | null;
    city: string;
    state: string;
    pincode: string;
  };
  pincodeStats: OutcomeCounts;
  brandStats: OutcomeCounts;
}
