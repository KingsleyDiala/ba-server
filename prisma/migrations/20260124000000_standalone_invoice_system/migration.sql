-- Standalone Invoice System Migration
-- Creates all tables and enums for the standalone invoicing feature

-- ============================================================
-- ENUMS
-- ============================================================

-- Add BUSINESS to EntityType
ALTER TYPE "EntityType" ADD VALUE IF NOT EXISTS 'BUSINESS';

-- Create new enums
CREATE TYPE "BusinessStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'SUSPENDED');
CREATE TYPE "CustomerType" AS ENUM ('INDIVIDUAL', 'COMPANY');
CREATE TYPE "CustomerStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'BLOCKED');
CREATE TYPE "CustomerImportSource" AS ENUM ('FS_MANAGER_STUDENT', 'FS_MANAGER_BENEFACTOR', 'MANUAL');
CREATE TYPE "ProductType" AS ENUM ('SERVICE', 'PHYSICAL', 'DIGITAL', 'SUBSCRIPTION');
CREATE TYPE "ProductStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'ARCHIVED');
CREATE TYPE "StandaloneInvoiceType" AS ENUM ('INVOICE', 'CREDIT_NOTE', 'QUOTE', 'RECEIPT');
CREATE TYPE "StandaloneInvoiceStatus" AS ENUM ('DRAFT', 'SENT', 'VIEWED', 'PARTIAL', 'PAID', 'OVERDUE', 'VOID');
CREATE TYPE "RecurrenceFrequency" AS ENUM ('WEEKLY', 'BIWEEKLY', 'MONTHLY', 'QUARTERLY', 'SEMI_ANNUALLY', 'ANNUALLY', 'CUSTOM');
CREATE TYPE "RecurringScheduleStatus" AS ENUM ('ACTIVE', 'PAUSED', 'CANCELLED', 'COMPLETED', 'EXPIRED');

-- ============================================================
-- BUSINESS TABLE
-- ============================================================

CREATE TABLE "businesses" (
    "id" VARCHAR(36) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "legal_name" VARCHAR(200),
    "email" VARCHAR(100) NOT NULL,
    "phone" VARCHAR(30),
    "website" VARCHAR(200),
    "address" VARCHAR(200),
    "city" VARCHAR(100),
    "postcode" VARCHAR(20),
    "country" VARCHAR(3) DEFAULT 'DE',
    "tax_id" VARCHAR(50),
    "vat_number" VARCHAR(50),
    "registration_number" VARCHAR(100),
    "registration_court" VARCHAR(200),
    "managing_directors" VARCHAR(500),
    "bank_name" VARCHAR(100),
    "bank_iban" VARCHAR(34),
    "bank_bic" VARCHAR(11),
    "bank_account_holder" VARCHAR(100),
    "default_tax_rate" DECIMAL(5,4) NOT NULL DEFAULT 0.19,
    "invoice_payment_terms_days" INTEGER NOT NULL DEFAULT 14,
    "invoice_prefix" VARCHAR(10) NOT NULL DEFAULT 'INV',
    "invoice_sequence" INTEGER NOT NULL DEFAULT 0,
    "status" "BusinessStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL,
    "deleted_at" TIMESTAMP(6),
    "archived_at" TIMESTAMP(6),

    CONSTRAINT "businesses_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "businesses_email_key" ON "businesses"("email");
CREATE INDEX "businesses_status_idx" ON "businesses"("status");
CREATE INDEX "businesses_created_at_idx" ON "businesses"("created_at");

-- ============================================================
-- CUSTOMER TABLE
-- ============================================================

CREATE TABLE "customers" (
    "id" VARCHAR(36) NOT NULL,
    "business_id" VARCHAR(36) NOT NULL,
    "customer_type" "CustomerType" NOT NULL DEFAULT 'INDIVIDUAL',
    "name" VARCHAR(200) NOT NULL,
    "email" VARCHAR(100) NOT NULL,
    "phone" VARCHAR(30),
    "address" VARCHAR(200),
    "city" VARCHAR(100),
    "postcode" VARCHAR(20),
    "country" VARCHAR(3) DEFAULT 'DE',
    "contact_person" VARCHAR(200),
    "vat_number" VARCHAR(50),
    "imported_from" "CustomerImportSource",
    "source_entity_id" VARCHAR(50),
    "balance" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "credit_limit" DECIMAL(10,2),
    "notes" TEXT,
    "status" "CustomerStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL,
    "deleted_at" TIMESTAMP(6),

    CONSTRAINT "customers_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "customers_business_id_email_key" ON "customers"("business_id", "email");
CREATE INDEX "customers_business_id_idx" ON "customers"("business_id");
CREATE INDEX "customers_status_idx" ON "customers"("status");

-- ============================================================
-- PRODUCT CATEGORY TABLE
-- ============================================================

CREATE TABLE "product_categories" (
    "id" VARCHAR(36) NOT NULL,
    "business_id" VARCHAR(36) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" VARCHAR(500),
    "parent_id" VARCHAR(36),
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL,
    "deleted_at" TIMESTAMP(6),

    CONSTRAINT "product_categories_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "product_categories_business_id_name_key" ON "product_categories"("business_id", "name");
CREATE INDEX "product_categories_business_id_idx" ON "product_categories"("business_id");

-- ============================================================
-- PRODUCT TABLE
-- ============================================================

CREATE TABLE "products" (
    "id" VARCHAR(36) NOT NULL,
    "business_id" VARCHAR(36) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "sku" VARCHAR(50),
    "unit_price" DECIMAL(10,2) NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'EUR',
    "tax_rate" DECIMAL(5,4) NOT NULL DEFAULT 0.19,
    "category_id" VARCHAR(36),
    "product_type" "ProductType" NOT NULL DEFAULT 'SERVICE',
    "is_recurring" BOOLEAN NOT NULL DEFAULT false,
    "default_frequency" "RecurrenceFrequency",
    "status" "ProductStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL,
    "deleted_at" TIMESTAMP(6),

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "products_business_id_sku_key" ON "products"("business_id", "sku");
CREATE INDEX "products_business_id_status_idx" ON "products"("business_id", "status");

-- ============================================================
-- STANDALONE INVOICE TABLE
-- ============================================================

CREATE TABLE "standalone_invoices" (
    "id" VARCHAR(36) NOT NULL,
    "business_id" VARCHAR(36) NOT NULL,
    "customer_id" VARCHAR(36) NOT NULL,
    "invoice_number" INTEGER NOT NULL,
    "invoice_prefix" VARCHAR(10) NOT NULL,
    "invoice_year" INTEGER NOT NULL,
    "invoice_sequence" INTEGER NOT NULL,
    "invoice_number_formatted" VARCHAR(50) NOT NULL,
    "invoice_type" "StandaloneInvoiceType" NOT NULL DEFAULT 'INVOICE',
    "status" "StandaloneInvoiceStatus" NOT NULL DEFAULT 'DRAFT',
    "issue_date" TIMESTAMP(6) NOT NULL,
    "due_date" TIMESTAMP(6) NOT NULL,
    "delivery_date" TIMESTAMP(6),
    "subtotal" DECIMAL(10,2) NOT NULL,
    "tax_amount" DECIMAL(10,2) NOT NULL,
    "total_amount" DECIMAL(10,2) NOT NULL,
    "amount_paid" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "balance_due" DECIMAL(10,2) NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'EUR',
    "notes" TEXT,
    "internal_notes" TEXT,
    "file_id" VARCHAR(36),
    "sent_at" TIMESTAMP(6),
    "viewed_at" TIMESTAMP(6),
    "paid_at" TIMESTAMP(6),
    "voided_at" TIMESTAMP(6),
    "void_reason" VARCHAR(500),
    "recurring_schedule_id" VARCHAR(36),
    "original_invoice_id" VARCHAR(36),
    "payment_link_url" VARCHAR(500),
    "payment_link_expires_at" TIMESTAMP(6),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL,
    "deleted_at" TIMESTAMP(6),

    CONSTRAINT "standalone_invoices_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "standalone_invoices_unique_number" ON "standalone_invoices"("business_id", "invoice_prefix", "invoice_year", "invoice_sequence");
CREATE INDEX "standalone_invoices_business_status_idx" ON "standalone_invoices"("business_id", "status");
CREATE INDEX "standalone_invoices_customer_id_idx" ON "standalone_invoices"("customer_id");
CREATE INDEX "standalone_invoices_issue_date_idx" ON "standalone_invoices"("issue_date");
CREATE INDEX "standalone_invoices_due_date_idx" ON "standalone_invoices"("due_date");

-- ============================================================
-- STANDALONE INVOICE LINE ITEMS TABLE
-- ============================================================

CREATE TABLE "standalone_invoice_line_items" (
    "id" VARCHAR(36) NOT NULL,
    "invoice_id" VARCHAR(36) NOT NULL,
    "product_id" VARCHAR(36),
    "description" VARCHAR(500) NOT NULL,
    "quantity" DECIMAL(10,2) NOT NULL DEFAULT 1,
    "unit_price" DECIMAL(10,2) NOT NULL,
    "tax_rate" DECIMAL(5,4) NOT NULL DEFAULT 0.19,
    "line_total" DECIMAL(10,2) NOT NULL,
    "line_tax" DECIMAL(10,2) NOT NULL,
    "discount_percent" DECIMAL(5,2),
    "discount_amount" DECIMAL(10,2),
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL,

    CONSTRAINT "standalone_invoice_line_items_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "standalone_invoice_line_items_invoice_id_idx" ON "standalone_invoice_line_items"("invoice_id");

-- ============================================================
-- STANDALONE PAYMENT REMINDERS TABLE
-- ============================================================

CREATE TABLE "standalone_payment_reminders" (
    "id" VARCHAR(36) NOT NULL,
    "invoice_id" VARCHAR(36) NOT NULL,
    "reminder_level" INTEGER NOT NULL DEFAULT 1,
    "sent_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sent_to_email" VARCHAR(100) NOT NULL,
    "email_sent" BOOLEAN NOT NULL DEFAULT false,
    "email_error" VARCHAR(500),
    "payment_link_url" VARCHAR(500),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "standalone_payment_reminders_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "standalone_payment_reminders_invoice_level_idx" ON "standalone_payment_reminders"("invoice_id", "reminder_level");

-- ============================================================
-- STANDALONE INVOICE AUDIT LOG TABLE
-- ============================================================

CREATE TABLE "standalone_invoice_audit_logs" (
    "id" VARCHAR(36) NOT NULL,
    "invoice_id" VARCHAR(36) NOT NULL,
    "action" VARCHAR(50) NOT NULL,
    "performed_by" VARCHAR(36),
    "ip_address" VARCHAR(45),
    "user_agent" VARCHAR(500),
    "old_values" JSONB,
    "new_values" JSONB,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "standalone_invoice_audit_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "standalone_invoice_audit_logs_invoice_created_idx" ON "standalone_invoice_audit_logs"("invoice_id", "created_at");

-- ============================================================
-- RECURRING INVOICE SCHEDULE TABLE
-- ============================================================

CREATE TABLE "recurring_invoice_schedules" (
    "id" VARCHAR(36) NOT NULL,
    "business_id" VARCHAR(36) NOT NULL,
    "customer_id" VARCHAR(36) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "frequency" "RecurrenceFrequency" NOT NULL,
    "interval" INTEGER NOT NULL DEFAULT 1,
    "anchor_date" TIMESTAMP(6) NOT NULL,
    "next_run_date" TIMESTAMP(6) NOT NULL,
    "end_date" TIMESTAMP(6),
    "max_occurrences" INTEGER,
    "occurrences_count" INTEGER NOT NULL DEFAULT 0,
    "invoice_prefix" VARCHAR(10) NOT NULL,
    "payment_terms_days" INTEGER NOT NULL DEFAULT 14,
    "notes" TEXT,
    "auto_send" BOOLEAN NOT NULL DEFAULT true,
    "status" "RecurringScheduleStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL,
    "paused_at" TIMESTAMP(6),
    "cancelled_at" TIMESTAMP(6),

    CONSTRAINT "recurring_invoice_schedules_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "recurring_invoice_schedules_business_status_idx" ON "recurring_invoice_schedules"("business_id", "status");
CREATE INDEX "recurring_invoice_schedules_next_run_date_idx" ON "recurring_invoice_schedules"("next_run_date");

-- ============================================================
-- RECURRING SCHEDULE ITEMS TABLE
-- ============================================================

CREATE TABLE "recurring_schedule_items" (
    "id" VARCHAR(36) NOT NULL,
    "schedule_id" VARCHAR(36) NOT NULL,
    "product_id" VARCHAR(36),
    "description" VARCHAR(500) NOT NULL,
    "quantity" DECIMAL(10,2) NOT NULL DEFAULT 1,
    "unit_price" DECIMAL(10,2) NOT NULL,
    "tax_rate" DECIMAL(5,4) NOT NULL DEFAULT 0.19,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL,

    CONSTRAINT "recurring_schedule_items_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "recurring_schedule_items_schedule_id_idx" ON "recurring_schedule_items"("schedule_id");

-- ============================================================
-- BUSINESS BRANDING TABLE
-- ============================================================

CREATE TABLE "business_branding" (
    "id" VARCHAR(36) NOT NULL,
    "business_id" VARCHAR(36) NOT NULL,
    "logo_file_id" VARCHAR(36),
    "primary_color" VARCHAR(7),
    "secondary_color" VARCHAR(7),
    "accent_color" VARCHAR(7),
    "invoice_header_text" TEXT,
    "invoice_footer_text" TEXT,
    "invoice_terms_text" TEXT,
    "invoice_payment_instructions" TEXT,
    "email_signature" TEXT,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL,

    CONSTRAINT "business_branding_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "business_branding_business_id_key" ON "business_branding"("business_id");

-- ============================================================
-- BUSINESS PAYMENT SETTINGS TABLE
-- ============================================================

CREATE TABLE "business_payment_settings" (
    "id" VARCHAR(36) NOT NULL,
    "business_id" VARCHAR(36) NOT NULL,
    "stripe_enabled" BOOLEAN NOT NULL DEFAULT false,
    "stripe_account_id" VARCHAR(100),
    "stripe_publishable_key" VARCHAR(200),
    "stripe_secret_key_encrypted" VARCHAR(500),
    "paypal_enabled" BOOLEAN NOT NULL DEFAULT false,
    "paypal_client_id" VARCHAR(200),
    "paypal_secret_encrypted" VARCHAR(500),
    "paypal_mode" VARCHAR(20) DEFAULT 'sandbox',
    "bank_transfer_enabled" BOOLEAN NOT NULL DEFAULT true,
    "payment_link_expiry_hours" INTEGER NOT NULL DEFAULT 72,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL,

    CONSTRAINT "business_payment_settings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "business_payment_settings_business_id_key" ON "business_payment_settings"("business_id");

-- ============================================================
-- STRIPE CUSTOMER STANDALONE TABLE
-- ============================================================

CREATE TABLE "stripe_customers_standalone" (
    "id" VARCHAR(36) NOT NULL,
    "customer_id" VARCHAR(36) NOT NULL,
    "stripe_customer_id" VARCHAR(50) NOT NULL,
    "default_payment_method_id" VARCHAR(50),
    "email" VARCHAR(255),
    "name" VARCHAR(200),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL,

    CONSTRAINT "stripe_customers_standalone_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "stripe_customers_standalone_customer_id_key" ON "stripe_customers_standalone"("customer_id");
CREATE UNIQUE INDEX "stripe_customers_standalone_stripe_customer_id_key" ON "stripe_customers_standalone"("stripe_customer_id");

-- ============================================================
-- STRIPE BUSINESS ACCOUNT TABLE
-- ============================================================

CREATE TABLE "stripe_business_accounts" (
    "id" VARCHAR(36) NOT NULL,
    "business_id" VARCHAR(36) NOT NULL,
    "stripe_account_id" VARCHAR(50) NOT NULL,
    "charges_enabled" BOOLEAN NOT NULL DEFAULT false,
    "payouts_enabled" BOOLEAN NOT NULL DEFAULT false,
    "onboarding_complete" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL,

    CONSTRAINT "stripe_business_accounts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "stripe_business_accounts_business_id_key" ON "stripe_business_accounts"("business_id");
CREATE UNIQUE INDEX "stripe_business_accounts_stripe_account_id_key" ON "stripe_business_accounts"("stripe_account_id");

-- ============================================================
-- FOREIGN KEY CONSTRAINTS
-- ============================================================

-- Customers
ALTER TABLE "customers" ADD CONSTRAINT "customers_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Product Categories
ALTER TABLE "product_categories" ADD CONSTRAINT "product_categories_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_categories" ADD CONSTRAINT "product_categories_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "product_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Products
ALTER TABLE "products" ADD CONSTRAINT "products_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "products" ADD CONSTRAINT "products_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "product_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Standalone Invoices
ALTER TABLE "standalone_invoices" ADD CONSTRAINT "standalone_invoices_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "standalone_invoices" ADD CONSTRAINT "standalone_invoices_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "standalone_invoices" ADD CONSTRAINT "standalone_invoices_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "File"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "standalone_invoices" ADD CONSTRAINT "standalone_invoices_recurring_schedule_id_fkey" FOREIGN KEY ("recurring_schedule_id") REFERENCES "recurring_invoice_schedules"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "standalone_invoices" ADD CONSTRAINT "standalone_invoices_original_invoice_id_fkey" FOREIGN KEY ("original_invoice_id") REFERENCES "standalone_invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Standalone Invoice Line Items
ALTER TABLE "standalone_invoice_line_items" ADD CONSTRAINT "standalone_invoice_line_items_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "standalone_invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "standalone_invoice_line_items" ADD CONSTRAINT "standalone_invoice_line_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Standalone Payment Reminders
ALTER TABLE "standalone_payment_reminders" ADD CONSTRAINT "standalone_payment_reminders_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "standalone_invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Standalone Invoice Audit Logs
ALTER TABLE "standalone_invoice_audit_logs" ADD CONSTRAINT "standalone_invoice_audit_logs_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "standalone_invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Recurring Invoice Schedules
ALTER TABLE "recurring_invoice_schedules" ADD CONSTRAINT "recurring_invoice_schedules_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "recurring_invoice_schedules" ADD CONSTRAINT "recurring_invoice_schedules_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Recurring Schedule Items
ALTER TABLE "recurring_schedule_items" ADD CONSTRAINT "recurring_schedule_items_schedule_id_fkey" FOREIGN KEY ("schedule_id") REFERENCES "recurring_invoice_schedules"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "recurring_schedule_items" ADD CONSTRAINT "recurring_schedule_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Business Branding
ALTER TABLE "business_branding" ADD CONSTRAINT "business_branding_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "business_branding" ADD CONSTRAINT "business_branding_logo_file_id_fkey" FOREIGN KEY ("logo_file_id") REFERENCES "File"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Business Payment Settings
ALTER TABLE "business_payment_settings" ADD CONSTRAINT "business_payment_settings_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Stripe Customer Standalone
ALTER TABLE "stripe_customers_standalone" ADD CONSTRAINT "stripe_customers_standalone_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Stripe Business Account
ALTER TABLE "stripe_business_accounts" ADD CONSTRAINT "stripe_business_accounts_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
