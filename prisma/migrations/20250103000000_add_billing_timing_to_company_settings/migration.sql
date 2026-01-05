-- AlterTable
ALTER TABLE "company_settings" ADD COLUMN IF NOT EXISTS "billing_timing" VARCHAR(20) DEFAULT 'IMMEDIATE';
