-- Hand-written integrity constraints for payments and prepaid offers.
ALTER TABLE "payments"
  ADD CONSTRAINT "payments_amount_positive" CHECK ("amountPaise" > 0),
  ADD CONSTRAINT "payments_discount_non_negative" CHECK ("discountPaise" >= 0),
  ADD CONSTRAINT "payments_paid_has_time" CHECK ("status" <> 'PAID' OR "paidAt" IS NOT NULL);

ALTER TABLE "verifications"
  ADD CONSTRAINT "verifications_prepaid_discount_non_negative"
  CHECK ("prepaidDiscountPaise" IS NULL OR "prepaidDiscountPaise" >= 0);
