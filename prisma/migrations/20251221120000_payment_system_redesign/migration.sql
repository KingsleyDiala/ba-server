-- Payment System Redesign Migration
-- This migration adds new payment system features while preserving all existing data

-- CreateEnum
CREATE TYPE "InvoiceType" AS ENUM ('ADVANCE_PAYMENT', 'SERVICE', 'CREDIT_NOTE', 'STATEMENT');

-- CreateEnum
CREATE TYPE "CoverageCategory" AS ENUM ('THEORY', 'PRACTICE', 'SPECIAL_TRIP', 'FEE', 'EXAM', 'MATERIAL', 'ALL');

-- CreateEnum
CREATE TYPE "CoverageType" AS ENUM ('FULL', 'PERCENTAGE', 'FIXED_AMOUNT', 'CATEGORY_SPECIFIC');

-- CreateEnum
CREATE TYPE "ReminderType" AS ENUM ('FIRST_REMINDER', 'SECOND_REMINDER', 'THIRD_REMINDER', 'FINAL_NOTICE');

-- CreateEnum
CREATE TYPE "DiscountType" AS ENUM ('PERCENTAGE', 'FIXED_AMOUNT');

-- AlterEnum: Add REFUND to CreditTransactionType
ALTER TYPE "CreditTransactionType" ADD VALUE IF NOT EXISTS 'REFUND';

-- AlterTable: Add new fields to Benefactor
ALTER TABLE "Benefactor" ADD COLUMN IF NOT EXISTS "company_registration" VARCHAR(50);
ALTER TABLE "Benefactor" ADD COLUMN IF NOT EXISTS "contact_person" VARCHAR(100);
ALTER TABLE "Benefactor" ADD COLUMN IF NOT EXISTS "last_transaction_at" TIMESTAMP(6);
ALTER TABLE "Benefactor" ADD COLUMN IF NOT EXISTS "send_monthly_statements" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Benefactor" ADD COLUMN IF NOT EXISTS "statement_email" VARCHAR(100);
ALTER TABLE "Benefactor" ADD COLUMN IF NOT EXISTS "vat_number" VARCHAR(30);

-- AlterTable: Add new fields to CreditTransaction
ALTER TABLE "CreditTransaction" ADD COLUMN IF NOT EXISTS "gateway_provider" VARCHAR(50);
ALTER TABLE "CreditTransaction" ADD COLUMN IF NOT EXISTS "gateway_reference" VARCHAR(100);
ALTER TABLE "CreditTransaction" ADD COLUMN IF NOT EXISTS "original_transaction_id" VARCHAR(50);
ALTER TABLE "CreditTransaction" ADD COLUMN IF NOT EXISTS "refund_reason" VARCHAR(500);

-- AlterTable: Add new fields to Student
ALTER TABLE "Student" ADD COLUMN IF NOT EXISTS "booking_restricted" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Student" ADD COLUMN IF NOT EXISTS "last_transaction_at" TIMESTAMP(6);
ALTER TABLE "Student" ADD COLUMN IF NOT EXISTS "restriction_reason" VARCHAR(500);

-- AlterTable: Add new fields to TrainingInvoice
ALTER TABLE "TrainingInvoice" ADD COLUMN IF NOT EXISTS "amount_paid" DECIMAL(10,2) DEFAULT 0.00;
ALTER TABLE "TrainingInvoice" ADD COLUMN IF NOT EXISTS "balance_due" DECIMAL(10,2);
ALTER TABLE "TrainingInvoice" ADD COLUMN IF NOT EXISTS "invoice_type" "InvoiceType" NOT NULL DEFAULT 'SERVICE';
ALTER TABLE "TrainingInvoice" ADD COLUMN IF NOT EXISTS "paid_at" TIMESTAMP(6);
ALTER TABLE "TrainingInvoice" ADD COLUMN IF NOT EXISTS "subtotal" DECIMAL(10,2);
ALTER TABLE "TrainingInvoice" ADD COLUMN IF NOT EXISTS "tax_amount" DECIMAL(10,2);
ALTER TABLE "TrainingInvoice" ADD COLUMN IF NOT EXISTS "total_amount" DECIMAL(10,2);

-- CreateTable: invoice_line_items
CREATE TABLE IF NOT EXISTS "invoice_line_items" (
    "id" VARCHAR(36) NOT NULL,
    "invoice_id" TEXT NOT NULL,
    "description" VARCHAR(500) NOT NULL,
    "category" "CoverageCategory" NOT NULL DEFAULT 'ALL',
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "unit_price" DECIMAL(10,2) NOT NULL,
    "tax_rate" DECIMAL(5,4) NOT NULL DEFAULT 0.19,
    "line_total" DECIMAL(10,2) NOT NULL,
    "line_tax" DECIMAL(10,2) NOT NULL,
    "appointment_id" TEXT,
    "price_list_item_id" TEXT,
    "class_id" TEXT,
    "coupon_id" TEXT,
    "discount_amount" DECIMAL(10,2),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "invoice_line_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable: student_benefactor_configs
CREATE TABLE IF NOT EXISTS "student_benefactor_configs" (
    "id" VARCHAR(36) NOT NULL,
    "student_id" TEXT NOT NULL,
    "benefactor_id" TEXT NOT NULL,
    "coverage_type" "CoverageType" NOT NULL DEFAULT 'FULL',
    "coverage_percentage" DECIMAL(5,2),
    "fixed_amount" DECIMAL(10,2),
    "max_amount" DECIMAL(10,2),
    "category_rules" JSONB,
    "priority" INTEGER NOT NULL DEFAULT 1,
    "valid_from" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "valid_until" TIMESTAMP(6),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "total_covered" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3),
    "deleted_at" TIMESTAMP(6),

    CONSTRAINT "student_benefactor_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable: coupons
CREATE TABLE IF NOT EXISTS "coupons" (
    "id" VARCHAR(36) NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" VARCHAR(500),
    "discount_type" "DiscountType" NOT NULL,
    "discount_value" DECIMAL(10,2) NOT NULL,
    "applicable_categories" "CoverageCategory"[],
    "class_ids" TEXT[],
    "min_purchase_amount" DECIMAL(10,2),
    "max_discount_amount" DECIMAL(10,2),
    "max_uses" INTEGER,
    "max_uses_per_student" INTEGER,
    "current_uses" INTEGER NOT NULL DEFAULT 0,
    "valid_from" TIMESTAMP(6) NOT NULL,
    "valid_until" TIMESTAMP(6),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3),
    "deleted_at" TIMESTAMP(6),

    CONSTRAINT "coupons_pkey" PRIMARY KEY ("id")
);

-- CreateTable: coupon_redemptions
CREATE TABLE IF NOT EXISTS "coupon_redemptions" (
    "id" VARCHAR(36) NOT NULL,
    "coupon_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "transaction_id" TEXT,
    "discount_applied" DECIMAL(10,2) NOT NULL,
    "redeemed_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "coupon_redemptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable: payment_reminders
CREATE TABLE IF NOT EXISTS "payment_reminders" (
    "id" VARCHAR(36) NOT NULL,
    "invoice_id" TEXT NOT NULL,
    "student_id" TEXT,
    "benefactor_id" TEXT,
    "reminder_type" "ReminderType" NOT NULL,
    "sent_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sent_to_email" VARCHAR(100) NOT NULL,
    "email_sent" BOOLEAN NOT NULL DEFAULT false,
    "email_error" VARCHAR(500),
    "booking_restricted" BOOLEAN NOT NULL DEFAULT false,
    "restriction_applied_at" TIMESTAMP(6),
    "restriction_lifted_at" TIMESTAMP(6),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_reminders_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "invoice_line_items_invoice_id_idx" ON "invoice_line_items"("invoice_id");
CREATE INDEX IF NOT EXISTS "invoice_line_items_category_idx" ON "invoice_line_items"("category");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "student_benefactor_configs_student_id_is_active_idx" ON "student_benefactor_configs"("student_id", "is_active");
CREATE INDEX IF NOT EXISTS "student_benefactor_configs_benefactor_id_is_active_idx" ON "student_benefactor_configs"("benefactor_id", "is_active");
CREATE UNIQUE INDEX IF NOT EXISTS "student_benefactor_configs_student_id_benefactor_id_key" ON "student_benefactor_configs"("student_id", "benefactor_id");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "coupons_code_key" ON "coupons"("code");
CREATE INDEX IF NOT EXISTS "coupons_code_is_active_idx" ON "coupons"("code", "is_active");
CREATE INDEX IF NOT EXISTS "coupons_valid_from_valid_until_idx" ON "coupons"("valid_from", "valid_until");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "coupon_redemptions_transaction_id_key" ON "coupon_redemptions"("transaction_id");
CREATE INDEX IF NOT EXISTS "coupon_redemptions_coupon_id_idx" ON "coupon_redemptions"("coupon_id");
CREATE INDEX IF NOT EXISTS "coupon_redemptions_student_id_idx" ON "coupon_redemptions"("student_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "payment_reminders_invoice_id_reminder_type_idx" ON "payment_reminders"("invoice_id", "reminder_type");
CREATE INDEX IF NOT EXISTS "payment_reminders_student_id_sent_at_idx" ON "payment_reminders"("student_id", "sent_at");

-- AddForeignKey (only if not exists)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CreditTransaction_original_transaction_id_fkey') THEN
        ALTER TABLE "CreditTransaction" ADD CONSTRAINT "CreditTransaction_original_transaction_id_fkey" 
        FOREIGN KEY ("original_transaction_id") REFERENCES "CreditTransaction"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'invoice_line_items_invoice_id_fkey') THEN
        ALTER TABLE "invoice_line_items" ADD CONSTRAINT "invoice_line_items_invoice_id_fkey" 
        FOREIGN KEY ("invoice_id") REFERENCES "TrainingInvoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'invoice_line_items_coupon_id_fkey') THEN
        ALTER TABLE "invoice_line_items" ADD CONSTRAINT "invoice_line_items_coupon_id_fkey" 
        FOREIGN KEY ("coupon_id") REFERENCES "coupons"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'student_benefactor_configs_student_id_fkey') THEN
        ALTER TABLE "student_benefactor_configs" ADD CONSTRAINT "student_benefactor_configs_student_id_fkey" 
        FOREIGN KEY ("student_id") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'student_benefactor_configs_benefactor_id_fkey') THEN
        ALTER TABLE "student_benefactor_configs" ADD CONSTRAINT "student_benefactor_configs_benefactor_id_fkey" 
        FOREIGN KEY ("benefactor_id") REFERENCES "Benefactor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'coupon_redemptions_coupon_id_fkey') THEN
        ALTER TABLE "coupon_redemptions" ADD CONSTRAINT "coupon_redemptions_coupon_id_fkey" 
        FOREIGN KEY ("coupon_id") REFERENCES "coupons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'coupon_redemptions_student_id_fkey') THEN
        ALTER TABLE "coupon_redemptions" ADD CONSTRAINT "coupon_redemptions_student_id_fkey" 
        FOREIGN KEY ("student_id") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'coupon_redemptions_transaction_id_fkey') THEN
        ALTER TABLE "coupon_redemptions" ADD CONSTRAINT "coupon_redemptions_transaction_id_fkey" 
        FOREIGN KEY ("transaction_id") REFERENCES "CreditTransaction"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payment_reminders_invoice_id_fkey') THEN
        ALTER TABLE "payment_reminders" ADD CONSTRAINT "payment_reminders_invoice_id_fkey" 
        FOREIGN KEY ("invoice_id") REFERENCES "TrainingInvoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payment_reminders_student_id_fkey') THEN
        ALTER TABLE "payment_reminders" ADD CONSTRAINT "payment_reminders_student_id_fkey" 
        FOREIGN KEY ("student_id") REFERENCES "Student"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;

-- NOTE: Order, Ticket, and TrainingPayment tables are kept for now but are deprecated
-- They will be removed in a future migration after confirming they have no data
