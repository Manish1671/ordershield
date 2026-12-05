-- Integrity rules Prisma's schema language cannot express. Hand-written; keep in sync with
-- the comments in schema.prisma.

-- Value ranges
ALTER TABLE "risk_assessments" ADD CONSTRAINT "risk_assessments_score_range" CHECK ("score" BETWEEN 0 AND 100);
ALTER TABLE "orders" ADD CONSTRAINT "orders_amount_non_negative" CHECK ("amountPaise" >= 0);
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_quantity_positive" CHECK ("quantity" > 0);
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_unit_price_non_negative" CHECK ("unitPricePaise" >= 0);
ALTER TABLE "addresses" ADD CONSTRAINT "addresses_pincode_format" CHECK ("pincode" ~ '^[1-9][0-9]{5}$');
ALTER TABLE "addresses" ADD CONSTRAINT "addresses_quality_score_range" CHECK ("qualityScore" IS NULL OR "qualityScore" BETWEEN 0 AND 100);
ALTER TABLE "customers" ADD CONSTRAINT "customers_phone_e164" CHECK ("phoneE164" ~ '^\+[1-9][0-9]{7,14}$');
ALTER TABLE "users" ADD CONSTRAINT "users_email_lowercase" CHECK ("email" = lower("email"));
ALTER TABLE "verifications" ADD CONSTRAINT "verifications_reminders_non_negative" CHECK ("remindersSent" >= 0);

-- order_events is an append-only timeline: rows may be inserted, never changed.
-- (Deletes are still allowed so that deleting an order or brand can cascade.)
CREATE FUNCTION "order_events_reject_update"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'order_events is append-only; UPDATE is not allowed';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "order_events_append_only"
  BEFORE UPDATE ON "order_events"
  FOR EACH ROW EXECUTE FUNCTION "order_events_reject_update"();
