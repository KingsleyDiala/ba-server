-- Fix column names to match schema

-- Rename columns in license_prerequisites
ALTER TABLE "license_prerequisites" RENAME COLUMN "min_age_for_exam" TO "exam_min_age";
ALTER TABLE "license_prerequisites" RENAME COLUMN "min_holding_period_months" TO "min_months_held";

-- Make min_months_held nullable (was NOT NULL DEFAULT 0)
ALTER TABLE "license_prerequisites" ALTER COLUMN "min_months_held" DROP NOT NULL;
ALTER TABLE "license_prerequisites" ALTER COLUMN "min_months_held" DROP DEFAULT;

-- Add missing columns
ALTER TABLE "license_prerequisites" ADD COLUMN "allows_bf17" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "license_prerequisites" ADD COLUMN "is_active" BOOLEAN NOT NULL DEFAULT true;

-- Create index on is_active
CREATE INDEX "license_prerequisites_is_active_idx" ON "license_prerequisites"("is_active");
