import type { OrderStatus, PaymentMethod, RiskBand, RiskReason } from "@ordershield/shared";

/** The fields of GET /orders/:id that the dashboard shows. */
export interface OrderDetail {
  id: string;
  externalId: string;
  orderNumber: string | null;
  amountPaise: number;
  paymentMethod: PaymentMethod;
  status: OrderStatus;
  placedAt: string;
  store: { id: string; name: string; platform: string };
  customer: { id: string; name: string | null; email: string | null; phoneE164: string };
  shippingAddress: {
    name: string | null;
    line1: string;
    line2: string | null;
    landmark: string | null;
    city: string;
    state: string;
    pincode: string;
    qualityScore: number | null;
  };
  items: {
    id: string;
    sku: string | null;
    name: string;
    quantity: number;
    unitPricePaise: number;
  }[];
  riskAssessments: {
    id: string;
    score: number;
    band: RiskBand;
    reasons: RiskReason[];
    modelVersion: string;
    createdAt: string;
    features: Record<string, unknown> | null;
  }[];
  actions: {
    id: string;
    type: string;
    status: string;
    error: string | null;
    createdAt: string;
    executedAt: string | null;
  }[];
  verifications: {
    id: string;
    channel: string;
    status: string;
    requiresAddressFix: boolean;
    prepaidDiscountPaise: number | null;
    expiresAt: string;
    remindersSent: number;
    respondedAt: string | null;
  }[];
  events: { id: string; type: string; actorType: string; payload: unknown; createdAt: string }[];
  outcome: { status: string; reason: string | null; source: string; occurredAt: string } | null;
  payments: {
    id: string;
    provider: string;
    status: string;
    amountPaise: number;
    discountPaise: number;
    paidAt: string | null;
  }[];
  customerHistory: {
    otherOrders: number;
    outcomes: Partial<Record<"DELIVERED" | "RTO" | "CANCELLED", number>>;
  };
}

/** Can someone still approve or cancel it by hand? */
export const isReviewable = (order: { status: OrderStatus }) =>
  order.status === "ON_HOLD" || order.status === "AWAITING_CUSTOMER";

export const orderName = (order: { orderNumber: string | null; externalId: string }) =>
  order.orderNumber ?? order.externalId;
