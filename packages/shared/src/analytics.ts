import { z } from "zod";
import type { OrderStatus } from "./orders";

export const AnalyticsQuerySchema = z.object({
  /** Window size in days, ending now. */
  days: z.coerce.number().int().min(1).max(365).default(30),
});
export type AnalyticsQuery = z.infer<typeof AnalyticsQuerySchema>;

/** Calendar day in India Standard Time, `YYYY-MM-DD`. */
export function istDay(date: Date): string {
  return new Date(date.getTime() + 330 * 60_000).toISOString().slice(0, 10);
}

/** Share as a 0..1 fraction, or null when the denominator is zero (no data, not 0%). */
export function ratio(part: number, whole: number): number | null {
  return whole > 0 ? part / whole : null;
}

export interface DailyPoint {
  date: string;
  total: number;
  cod: number;
  low: number;
  medium: number;
  high: number;
}

export interface AnalyticsOverview {
  range: { from: string; to: string; days: number };
  orders: {
    total: number;
    cod: number;
    prepaid: number;
    amountPaise: number;
    codAmountPaise: number;
  };
  riskBands: { LOW: number; MEDIUM: number; HIGH: number; UNSCORED: number };
  statuses: Record<OrderStatus, number>;
  verification: {
    sent: number;
    confirmed: number;
    addressUpdated: number;
    cancelled: number;
    expired: number;
    open: number;
    /** Answered / sent, null when none were sent. */
    responseRate: number | null;
  };
  prepaid: {
    offered: number;
    converted: number;
    conversionRate: number | null;
    collectedPaise: number;
    discountPaise: number;
  };
  outcomes: {
    delivered: number;
    rto: number;
    cancelled: number;
    /** RTO / (delivered + RTO) for shipped orders in the window; null without outcomes. */
    rtoRate: number | null;
    /** Same, for orders that are still cash on delivery. */
    codRtoRate: number | null;
  };
  /**
   * Estimated shipping cost avoided. Only computed when the brand has set its own RTO cost per
   * order; OrderShield never assumes one.
   */
  savings: {
    rtoCostRupees: number | null;
    /** Risky (MEDIUM/HIGH) COD orders cancelled before shipping. */
    riskyCancelledBeforeShip: number;
    estimatedPaise: number | null;
    formula: string;
  };
  daily: DailyPoint[];
}

export interface PincodeRegion {
  /** First three digits of the PIN code (a sorting district). */
  prefix: string;
  state: string;
  orders: number;
  cod: number;
  highRisk: number;
  avgScore: number | null;
  delivered: number;
  rto: number;
  rtoRate: number | null;
}

export interface PincodeHeatmap {
  range: { from: string; to: string; days: number };
  regions: PincodeRegion[];
}

export const REVIEW_DECISIONS = ["APPROVE", "CANCEL"] as const;
export const ReviewOrderSchema = z.object({
  decision: z.enum(REVIEW_DECISIONS),
  note: z.string().trim().max(500).optional(),
});
export type ReviewOrder = z.infer<typeof ReviewOrderSchema>;
