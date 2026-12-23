import { z } from "zod";
import { ORDER_STATUSES, PAYMENT_METHODS, type OrderStatus, type PaymentMethod } from "./orders";

export const RISK_BANDS = ["LOW", "MEDIUM", "HIGH"] as const;
export type RiskBand = (typeof RISK_BANDS)[number];

export const OUTCOME_STATUSES = ["DELIVERED", "RTO", "CANCELLED"] as const;
export type OutcomeStatus = (typeof OUTCOME_STATUSES)[number];

export const OrderListQuerySchema = z.object({
  status: z.enum(ORDER_STATUSES).optional(),
  paymentMethod: z.enum(PAYMENT_METHODS).optional(),
  riskBand: z.enum(RISK_BANDS).optional(),
  storeId: z.uuid().optional(),
  /** State in the delivery address, e.g. "Bihar". */
  state: z.string().trim().min(1).max(100).optional(),
  /** Matches order number, external id, or customer name or phone (substring). */
  q: z.string().trim().max(100).optional(),
  /** Opaque: the id of the last order on the previous page. */
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export type OrderListQuery = z.infer<typeof OrderListQuerySchema>;

export interface RiskReason {
  code: string;
  message: string;
  /** Points this reason added to (positive) or removed from (negative) the score. */
  weight: number;
}

export interface OrderListItem {
  id: string;
  externalId: string;
  orderNumber: string | null;
  amountPaise: number;
  paymentMethod: PaymentMethod;
  status: OrderStatus;
  placedAt: string;
  createdAt: string;
  customer: { id: string; name: string | null; phoneE164: string };
  city: string;
  pincode: string;
  risk: { score: number; band: RiskBand } | null;
  outcome: OutcomeStatus | null;
}

export interface OrderListResponse {
  items: OrderListItem[];
  nextCursor: string | null;
}
