import { z } from "zod";
import { normalizeIndianMobile } from "./phone";

export const PAYMENT_METHODS = ["COD", "PREPAID"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const ORDER_STATUSES = [
  "RECEIVED",
  "APPROVED",
  "AWAITING_CUSTOMER",
  "CONFIRMED",
  "ON_HOLD",
  "CANCELLED",
  "SHIPPED",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const STORE_PLATFORMS = ["SHOPIFY", "WOOCOMMERCE", "CUSTOM", "SIMULATOR"] as const;
export type StorePlatform = (typeof STORE_PLATFORMS)[number];

const paise = z.number().int().nonnegative().max(100_000_000_00);

/** Indian mobile number in any common shape, normalized to E.164 ("+919876543210"). */
export const IndianMobileSchema = z.string().transform((value, ctx) => {
  const e164 = normalizeIndianMobile(value);
  if (!e164) {
    ctx.addIssue({ code: "custom", message: "Not a valid Indian mobile number" });
    return z.NEVER;
  }
  return e164;
});

export const PincodeSchema = z
  .string()
  .trim()
  .regex(/^[1-9]\d{5}$/, "PIN code must be 6 digits and not start with 0");

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : undefined));

export const AddressInputSchema = z.object({
  name: optionalText(100),
  line1: z.string().trim().min(1).max(200),
  line2: optionalText(200),
  landmark: optionalText(200),
  city: z.string().trim().min(1).max(100),
  state: z.string().trim().min(1).max(100),
  pincode: PincodeSchema,
});
export type AddressInput = z.infer<typeof AddressInputSchema>;

/**
 * The order payload a store sends to `POST /webhooks/orders`. Store-agnostic: a Shopify or
 * WooCommerce connector maps its own payload to this shape.
 */
export const OrderWebhookPayloadSchema = z.object({
  /** The order's id on the store's platform; redelivery of the same id is a no-op. */
  externalId: z.string().trim().min(1).max(100),
  orderNumber: optionalText(50),
  placedAt: z.iso.datetime({ offset: true }),
  paymentMethod: z.enum(PAYMENT_METHODS),
  currency: z.literal("INR").default("INR"),
  /** Order total in paise (₹1 = 100 paise), including shipping and after discounts. */
  amountPaise: paise,
  customer: z.object({
    phone: IndianMobileSchema,
    email: z.string().trim().toLowerCase().pipe(z.email()).optional(),
    name: optionalText(100),
  }),
  shippingAddress: AddressInputSchema,
  items: z
    .array(
      z.object({
        sku: optionalText(100),
        name: z.string().trim().min(1).max(200),
        quantity: z.number().int().positive().max(10_000),
        unitPricePaise: paise,
      }),
    )
    .min(1)
    .max(500),
});
export type OrderWebhookPayload = z.input<typeof OrderWebhookPayloadSchema>;
export type ParsedOrderWebhookPayload = z.output<typeof OrderWebhookPayloadSchema>;

export interface OrderIngestResult {
  orderId: string;
  /** True when this externalId was already ingested for the store (idempotent redelivery). */
  duplicate: boolean;
}

export const CreateStoreRequestSchema = z.object({
  name: z.string().trim().min(1).max(100),
  platform: z.enum(STORE_PLATFORMS),
  externalRef: optionalText(200),
});
export type CreateStoreRequest = z.infer<typeof CreateStoreRequestSchema>;

export const UpdateStoreRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    externalRef: z.string().trim().max(200).nullable(),
    isActive: z.boolean(),
  })
  .partial();
export type UpdateStoreRequest = z.infer<typeof UpdateStoreRequestSchema>;

export interface StoreSummary {
  id: string;
  name: string;
  platform: StorePlatform;
  externalRef: string | null;
  isActive: boolean;
  createdAt: string;
}

/** Returned at creation and secret rotation only: the webhook secret is never shown again. */
export interface StoreWithSecret extends StoreSummary {
  webhookSecret: string;
}

/** What the public verification page (`/v/<token>`) shows the customer. */
export interface PublicVerificationView {
  status: "OPEN" | "CONFIRMED" | "CANCELLED" | "ADDRESS_UPDATED" | "EXPIRED" | "PAID";
  brandName: string;
  orderNumber: string;
  amountPaise: number;
  paymentMethod: PaymentMethod;
  placedAt: string;
  items: { name: string; quantity: number; unitPricePaise: number }[];
  address: AddressInput;
  /** The customer must complete their address before confirming. */
  requiresAddressFix: boolean;
  addressIssues: { code: string; message: string; suggestion: string }[];
  /** Discount for paying online instead of COD, if offered. */
  prepaidDiscountPaise: number | null;
  /** What the customer paid online here, after any discount; null until then. */
  paidPaise: number | null;
  expiresAt: string;
}

export const CancelVerificationSchema = z.object({
  reason: z.string().trim().max(300).optional(),
});

/** Returned when the customer chooses to pay online: what the checkout needs. */
export interface PaymentIntentView {
  provider: "razorpay" | "mock";
  /** Razorpay key id for Checkout (public by design); null for the mock provider. */
  keyId: string | null;
  providerOrderId: string;
  amountPaise: number;
  discountPaise: number;
  currency: "INR";
  brandName: string;
  orderNumber: string;
}

export const ConfirmPaymentSchema = z.object({
  providerOrderId: z.string().min(1).max(100),
  providerPaymentId: z.string().min(1).max(100),
  signature: z.string().regex(/^[0-9a-f]{64}$/),
});
export type ConfirmPayment = z.infer<typeof ConfirmPaymentSchema>;

export const MockPaymentSchema = z.object({
  providerOrderId: z.string().min(1).max(100),
  outcome: z.enum(["success", "failure"]),
});
