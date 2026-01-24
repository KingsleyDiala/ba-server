-- AddPaymentFieldsToStandaloneInvoice
-- Adds payment_method and payment_reference fields to standalone_invoices table

ALTER TABLE "standalone_invoices" ADD COLUMN IF NOT EXISTS "payment_method" VARCHAR(50);
ALTER TABLE "standalone_invoices" ADD COLUMN IF NOT EXISTS "payment_reference" VARCHAR(100);
