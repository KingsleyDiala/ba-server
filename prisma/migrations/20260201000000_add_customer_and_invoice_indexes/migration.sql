-- Add index for customer email search on "customers" table
-- This improves performance when searching/filtering customers by email
CREATE INDEX IF NOT EXISTS "customers_email_idx" ON "customers"("email");

-- Add composite index for invoice filtering on "standalone_invoices" (status, due_date)
-- This improves performance when filtering invoices by status and sorting by due date
CREATE INDEX IF NOT EXISTS "standalone_invoices_status_due_date_idx" ON "standalone_invoices"("status", "due_date");

-- Additional useful indexes for common query patterns

-- Index for customer name search (commonly used in search queries)
CREATE INDEX IF NOT EXISTS "customers_name_idx" ON "customers"("name");

-- Index for customer business_id (frequently used for filtering by business)
CREATE INDEX IF NOT EXISTS "customers_business_id_idx" ON "customers"("business_id");

-- Index for invoice customer_id (frequently used for joining with customers)
CREATE INDEX IF NOT EXISTS "standalone_invoices_customer_id_idx" ON "standalone_invoices"("customer_id");

-- Index for invoice business_id (frequently used for filtering by business)
CREATE INDEX IF NOT EXISTS "standalone_invoices_business_id_idx" ON "standalone_invoices"("business_id");
