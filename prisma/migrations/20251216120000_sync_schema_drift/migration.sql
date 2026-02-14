-- Sync Schema Drift
-- This migration brings the database in sync with the Prisma schema
-- Addresses changes to student_existing_licenses, student_compliance_documents, and student_exams tables

-- DropForeignKey (safe - we're recreating them with correct references)
ALTER TABLE "public"."license_credit_rules" DROP CONSTRAINT IF EXISTS "license_credit_rules_source_class_id_fkey";
ALTER TABLE "public"."license_credit_rules" DROP CONSTRAINT IF EXISTS "license_credit_rules_target_class_id_fkey";
ALTER TABLE "public"."license_prerequisites" DROP CONSTRAINT IF EXISTS "license_prerequisites_target_class_id_fkey";
ALTER TABLE "public"."student_compliance_documents" DROP CONSTRAINT IF EXISTS "student_compliance_documents_verified_by_id_fkey";
ALTER TABLE "public"."student_existing_licenses" DROP CONSTRAINT IF EXISTS "student_existing_licenses_verified_by_id_fkey";

-- DropIndex (safe - we're creating new indexes)
DROP INDEX IF EXISTS "public"."student_compliance_documents_student_id_document_type_key";
DROP INDEX IF EXISTS "public"."student_existing_licenses_verification_status_idx";

-- AlterTable student_compliance_documents
ALTER TABLE "public"."student_compliance_documents" 
  DROP COLUMN IF EXISTS "issuer",
  DROP COLUMN IF EXISTS "verified_by_id",
  ADD COLUMN IF NOT EXISTS "certificate_number" VARCHAR(50),
  ADD COLUMN IF NOT EXISTS "issuer_name" VARCHAR(100),
  ADD COLUMN IF NOT EXISTS "verified_by" TEXT;

-- Make issue_date NOT NULL (with default for existing rows)
UPDATE "public"."student_compliance_documents" SET issue_date = CURRENT_DATE WHERE issue_date IS NULL;
ALTER TABLE "public"."student_compliance_documents" ALTER COLUMN "issue_date" SET NOT NULL;

-- AlterTable student_exams
ALTER TABLE "public"."student_exams" 
  DROP COLUMN IF EXISTS "examiner_notes",
  DROP COLUMN IF EXISTS "internal_notes",
  DROP COLUMN IF EXISTS "location",
  DROP COLUMN IF EXISTS "scheduled_time",
  ADD COLUMN IF NOT EXISTS "actual_date" TIMESTAMP(6),
  ADD COLUMN IF NOT EXISTS "exam_location" VARCHAR(200),
  ADD COLUMN IF NOT EXISTS "examiner_name" VARCHAR(100),
  ADD COLUMN IF NOT EXISTS "fee_amount" DECIMAL(10,2),
  ADD COLUMN IF NOT EXISTS "fee_paid" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "notes" VARCHAR(500);

-- Make scheduled_date NOT NULL (with default for existing rows)
UPDATE "public"."student_exams" SET scheduled_date = CURRENT_DATE WHERE scheduled_date IS NULL;
ALTER TABLE "public"."student_exams" ALTER COLUMN "scheduled_date" SET NOT NULL;
ALTER TABLE "public"."student_exams" ALTER COLUMN "scheduled_date" SET DATA TYPE TIMESTAMP(6);

-- AlterTable student_existing_licenses
ALTER TABLE "public"."student_existing_licenses" 
  DROP COLUMN IF EXISTS "notes",
  DROP COLUMN IF EXISTS "verification_status",
  DROP COLUMN IF EXISTS "verified_by_id",
  ADD COLUMN IF NOT EXISTS "is_bf17" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "rejection_reason" VARCHAR(500),
  ADD COLUMN IF NOT EXISTS "restrictions" VARCHAR(200),
  ADD COLUMN IF NOT EXISTS "status" "public"."LicenseVerificationStatus" NOT NULL DEFAULT 'PENDING',
  ADD COLUMN IF NOT EXISTS "verified_by" TEXT;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "student_compliance_documents_document_type_idx" ON "public"."student_compliance_documents"("document_type");
CREATE INDEX IF NOT EXISTS "student_compliance_documents_expiry_date_idx" ON "public"."student_compliance_documents"("expiry_date");
CREATE INDEX IF NOT EXISTS "student_existing_licenses_status_idx" ON "public"."student_existing_licenses"("status");

-- AddForeignKey
ALTER TABLE "public"."license_prerequisites" ADD CONSTRAINT "license_prerequisites_target_class_id_fkey" FOREIGN KEY ("target_class_id") REFERENCES "public"."Class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."license_credit_rules" ADD CONSTRAINT "license_credit_rules_source_class_id_fkey" FOREIGN KEY ("source_class_id") REFERENCES "public"."Class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."license_credit_rules" ADD CONSTRAINT "license_credit_rules_target_class_id_fkey" FOREIGN KEY ("target_class_id") REFERENCES "public"."Class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."student_existing_licenses" ADD CONSTRAINT "student_existing_licenses_verified_by_fkey" FOREIGN KEY ("verified_by") REFERENCES "public"."accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "public"."student_compliance_documents" ADD CONSTRAINT "student_compliance_documents_verified_by_fkey" FOREIGN KEY ("verified_by") REFERENCES "public"."accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
