-- Fix column names in license_credit_rules to match schema

-- Rename columns
ALTER TABLE "license_credit_rules" RENAME COLUMN "time_limit_months" TO "min_months_held";
ALTER TABLE "license_credit_rules" RENAME COLUMN "notes" TO "description";

-- Change credit_value from INTEGER to FLOAT
ALTER TABLE "license_credit_rules" ALTER COLUMN "credit_value" TYPE DOUBLE PRECISION;

-- Add missing column
ALTER TABLE "license_credit_rules" ADD COLUMN "is_active" BOOLEAN NOT NULL DEFAULT true;

-- Create index on is_active
CREATE INDEX "license_credit_rules_is_active_idx" ON "license_credit_rules"("is_active");
