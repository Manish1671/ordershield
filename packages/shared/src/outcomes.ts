import { z } from "zod";
import type { PaymentMethod, OrderStatus } from "./orders";

/**
 * Delivery outcomes, reported after shipping by a courier integration, the store or the merchant.
 * (Cancellations before shipping are order statuses, not outcomes reported here.)
 */
export const SHIPPED_OUTCOMES = ["DELIVERED", "RTO"] as const;
export type ShippedOutcome = (typeof SHIPPED_OUTCOMES)[number];

export const RecordOutcomeSchema = z.object({
  status: z.enum(SHIPPED_OUTCOMES),
  reason: z.string().trim().max(200).optional(),
  /** When it happened; defaults to now. */
  occurredAt: z.iso.datetime({ offset: true }).optional(),
});
export type RecordOutcome = z.infer<typeof RecordOutcomeSchema>;

export const OutcomeWebhookSchema = RecordOutcomeSchema.extend({
  /** The order's id on the store's platform, as sent in the order webhook. */
  externalId: z.string().trim().min(1).max(100),
});
export type OutcomeWebhook = z.infer<typeof OutcomeWebhookSchema>;

export interface OutcomeResult {
  orderId: string;
  status: ShippedOutcome;
  /** False when the same outcome was already recorded (redelivery). */
  changed: boolean;
}

export const ReadyToShipQuerySchema = z.object({
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
});
export type ReadyToShipQuery = z.infer<typeof ReadyToShipQuerySchema>;

/** An order cleared to ship (approved or confirmed) that has no outcome yet. */
export interface ReadyToShipOrder {
  id: string;
  storeId: string;
  externalId: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  amountPaise: number;
  placedAt: string;
  pincode: string;
  /** The customer corrected the address through their verification link. */
  addressUpdated: boolean;
}

export interface ReadyToShipResponse {
  items: ReadyToShipOrder[];
  nextCursor: string | null;
}
