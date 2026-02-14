-- CreateEnum: TrainingHoursType
CREATE TYPE "TrainingHoursType" AS ENUM ('THEORY', 'PRACTICAL', 'SPECIAL_HIGHWAY', 'SPECIAL_RURAL', 'SPECIAL_NIGHT', 'SIMULATOR');

-- CreateEnum: TrainingProgressStatus
CREATE TYPE "TrainingProgressStatus" AS ENUM ('PREREQUISITE_PENDING', 'NOT_STARTED', 'IN_PROGRESS', 'READY_FOR_EXAM', 'EXAM_SCHEDULED', 'COMPLETED', 'ARCHIVED');

-- CreateEnum: ComplianceDocumentType
CREATE TYPE "ComplianceDocumentType" AS ENUM ('FIRST_AID', 'EYE_TEST_GROUP1', 'EYE_TEST_GROUP2', 'MEDICAL_EXAM', 'BIOMETRIC_PHOTO');

-- CreateEnum: ComplianceDocumentStatus
CREATE TYPE "ComplianceDocumentStatus" AS ENUM ('PENDING_SUBMISSION', 'PENDING_VERIFICATION', 'VERIFIED', 'REJECTED', 'EXPIRED');

-- CreateEnum: ExamType
CREATE TYPE "ExamType" AS ENUM ('THEORY', 'PRACTICAL');

-- CreateEnum: ExamResult
CREATE TYPE "ExamResult" AS ENUM ('PASSED', 'FAILED', 'CANCELLED', 'NO_SHOW');

-- CreateEnum: CreditRuleType
CREATE TYPE "CreditRuleType" AS ENUM ('REDUCE_HOURS', 'REDUCE_PERCENT', 'WAIVE');

-- CreateEnum: ApplicationStatus
CREATE TYPE "ApplicationStatus" AS ENUM ('NOT_STARTED', 'DOCUMENTS_PENDING', 'SUBMITTED', 'APPROVED', 'REJECTED', 'EXPIRED');

-- CreateEnum: LicenseVerificationStatus
CREATE TYPE "LicenseVerificationStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED');

-- Convert TrainingHours.type to enum
-- First, normalize existing values to uppercase English
UPDATE "TrainingHours" SET type = 
  CASE 
    WHEN LOWER(type) IN ('theorie', 'theory') THEN 'THEORY'
    WHEN LOWER(type) IN ('praxis', 'practical') THEN 'PRACTICAL'
    WHEN LOWER(type) LIKE '%autobahn%' OR LOWER(type) LIKE '%highway%' THEN 'SPECIAL_HIGHWAY'
    WHEN LOWER(type) LIKE '%uberland%' OR LOWER(type) LIKE '%überland%' OR LOWER(type) LIKE '%rural%' OR LOWER(type) LIKE '%cross%country%' THEN 'SPECIAL_RURAL'
    WHEN LOWER(type) LIKE '%nacht%' OR LOWER(type) LIKE '%night%' THEN 'SPECIAL_NIGHT'
    WHEN LOWER(type) LIKE '%simulator%' THEN 'SIMULATOR'
    ELSE 'PRACTICAL' -- Default fallback
  END;

-- Now alter column to enum
ALTER TABLE "TrainingHours" ALTER COLUMN "type" TYPE "TrainingHoursType" USING type::"TrainingHoursType";

-- Convert TrainingProgress.type to enum
UPDATE "TrainingProgress" SET type = 
  CASE 
    WHEN LOWER(type) IN ('theorie', 'theory') THEN 'THEORY'
    WHEN LOWER(type) IN ('praxis', 'practical') THEN 'PRACTICAL'
    WHEN LOWER(type) LIKE '%autobahn%' OR LOWER(type) LIKE '%highway%' THEN 'SPECIAL_HIGHWAY'
    WHEN LOWER(type) LIKE '%uberland%' OR LOWER(type) LIKE '%überland%' OR LOWER(type) LIKE '%rural%' OR LOWER(type) LIKE '%cross%country%' THEN 'SPECIAL_RURAL'
    WHEN LOWER(type) LIKE '%nacht%' OR LOWER(type) LIKE '%night%' THEN 'SPECIAL_NIGHT'
    WHEN LOWER(type) LIKE '%simulator%' THEN 'SIMULATOR'
    ELSE 'PRACTICAL' -- Default fallback
  END;

-- Now alter column to enum
ALTER TABLE "TrainingProgress" ALTER COLUMN "type" TYPE "TrainingHoursType" USING type::"TrainingHoursType";

-- Add status column to TrainingProgress
ALTER TABLE "TrainingProgress" ADD COLUMN "status" "TrainingProgressStatus" NOT NULL DEFAULT 'NOT_STARTED';

-- CreateTable: license_prerequisites
CREATE TABLE "license_prerequisites" (
    "id" VARCHAR(36) NOT NULL,
    "target_class_id" TEXT NOT NULL,
    "required_class_id" TEXT,
    "min_age" INTEGER NOT NULL,
    "min_age_for_exam" INTEGER NOT NULL,
    "min_holding_period_months" INTEGER NOT NULL DEFAULT 0,
    "notes" VARCHAR(500),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL,
    "deleted_at" TIMESTAMP(6),

    CONSTRAINT "license_prerequisites_pkey" PRIMARY KEY ("id")
);

-- CreateTable: license_credit_rules
CREATE TABLE "license_credit_rules" (
    "id" VARCHAR(36) NOT NULL,
    "source_class_id" TEXT NOT NULL,
    "target_class_id" TEXT NOT NULL,
    "training_type" "TrainingHoursType" NOT NULL,
    "credit_type" "CreditRuleType" NOT NULL,
    "credit_value" INTEGER NOT NULL,
    "time_limit_months" INTEGER,
    "notes" VARCHAR(500),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL,
    "deleted_at" TIMESTAMP(6),

    CONSTRAINT "license_credit_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable: student_existing_licenses
CREATE TABLE "student_existing_licenses" (
    "id" VARCHAR(36) NOT NULL,
    "student_id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "license_number" VARCHAR(50),
    "issue_date" DATE NOT NULL,
    "expiry_date" DATE,
    "issuing_authority" VARCHAR(100),
    "verification_status" "LicenseVerificationStatus" NOT NULL DEFAULT 'PENDING',
    "verified_by_id" TEXT,
    "verified_at" TIMESTAMP(6),
    "notes" VARCHAR(500),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL,
    "deleted_at" TIMESTAMP(6),

    CONSTRAINT "student_existing_licenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable: student_compliance_documents
CREATE TABLE "student_compliance_documents" (
    "id" VARCHAR(36) NOT NULL,
    "student_id" TEXT NOT NULL,
    "document_type" "ComplianceDocumentType" NOT NULL,
    "status" "ComplianceDocumentStatus" NOT NULL DEFAULT 'PENDING_SUBMISSION',
    "file_id" TEXT,
    "issue_date" DATE,
    "expiry_date" DATE,
    "issuer" VARCHAR(100),
    "verified_by_id" TEXT,
    "verified_at" TIMESTAMP(6),
    "rejection_reason" VARCHAR(500),
    "notes" VARCHAR(500),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL,
    "deleted_at" TIMESTAMP(6),

    CONSTRAINT "student_compliance_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable: student_exams
CREATE TABLE "student_exams" (
    "id" VARCHAR(36) NOT NULL,
    "student_id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "exam_type" "ExamType" NOT NULL,
    "attempt_number" INTEGER NOT NULL DEFAULT 1,
    "scheduled_date" DATE,
    "scheduled_time" VARCHAR(10),
    "location" VARCHAR(200),
    "result" "ExamResult",
    "examiner_notes" VARCHAR(1000),
    "internal_notes" VARCHAR(500),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL,
    "deleted_at" TIMESTAMP(6),

    CONSTRAINT "student_exams_pkey" PRIMARY KEY ("id")
);

-- CreateTable: license_applications
CREATE TABLE "license_applications" (
    "id" VARCHAR(36) NOT NULL,
    "student_id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "status" "ApplicationStatus" NOT NULL DEFAULT 'NOT_STARTED',
    "submission_date" DATE,
    "approval_date" DATE,
    "expiry_date" DATE,
    "rejection_reason" VARCHAR(500),
    "authority_reference" VARCHAR(50),
    "notes" VARCHAR(500),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL,
    "deleted_at" TIMESTAMP(6),

    CONSTRAINT "license_applications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "license_prerequisites_target_class_id_required_class_id_key" ON "license_prerequisites"("target_class_id", "required_class_id");

-- CreateIndex
CREATE INDEX "license_prerequisites_target_class_id_idx" ON "license_prerequisites"("target_class_id");

-- CreateIndex
CREATE UNIQUE INDEX "license_credit_rules_source_class_id_target_class_id_traini_key" ON "license_credit_rules"("source_class_id", "target_class_id", "training_type");

-- CreateIndex
CREATE INDEX "license_credit_rules_source_class_id_idx" ON "license_credit_rules"("source_class_id");

-- CreateIndex
CREATE INDEX "license_credit_rules_target_class_id_idx" ON "license_credit_rules"("target_class_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_existing_licenses_student_id_class_id_key" ON "student_existing_licenses"("student_id", "class_id");

-- CreateIndex
CREATE INDEX "student_existing_licenses_student_id_idx" ON "student_existing_licenses"("student_id");

-- CreateIndex
CREATE INDEX "student_existing_licenses_verification_status_idx" ON "student_existing_licenses"("verification_status");

-- CreateIndex
CREATE UNIQUE INDEX "student_compliance_documents_student_id_document_type_key" ON "student_compliance_documents"("student_id", "document_type");

-- CreateIndex
CREATE INDEX "student_compliance_documents_student_id_idx" ON "student_compliance_documents"("student_id");

-- CreateIndex
CREATE INDEX "student_compliance_documents_status_idx" ON "student_compliance_documents"("status");

-- CreateIndex
CREATE INDEX "student_exams_student_id_idx" ON "student_exams"("student_id");

-- CreateIndex
CREATE INDEX "student_exams_class_id_idx" ON "student_exams"("class_id");

-- CreateIndex
CREATE INDEX "student_exams_exam_type_idx" ON "student_exams"("exam_type");

-- CreateIndex
CREATE INDEX "student_exams_scheduled_date_idx" ON "student_exams"("scheduled_date");

-- CreateIndex
CREATE UNIQUE INDEX "license_applications_student_id_class_id_key" ON "license_applications"("student_id", "class_id");

-- CreateIndex
CREATE INDEX "license_applications_student_id_idx" ON "license_applications"("student_id");

-- CreateIndex
CREATE INDEX "license_applications_status_idx" ON "license_applications"("status");

-- AddForeignKey
ALTER TABLE "license_prerequisites" ADD CONSTRAINT "license_prerequisites_target_class_id_fkey" FOREIGN KEY ("target_class_id") REFERENCES "Class"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "license_prerequisites" ADD CONSTRAINT "license_prerequisites_required_class_id_fkey" FOREIGN KEY ("required_class_id") REFERENCES "Class"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "license_credit_rules" ADD CONSTRAINT "license_credit_rules_source_class_id_fkey" FOREIGN KEY ("source_class_id") REFERENCES "Class"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "license_credit_rules" ADD CONSTRAINT "license_credit_rules_target_class_id_fkey" FOREIGN KEY ("target_class_id") REFERENCES "Class"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_existing_licenses" ADD CONSTRAINT "student_existing_licenses_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_existing_licenses" ADD CONSTRAINT "student_existing_licenses_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "Class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_existing_licenses" ADD CONSTRAINT "student_existing_licenses_verified_by_id_fkey" FOREIGN KEY ("verified_by_id") REFERENCES "accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_compliance_documents" ADD CONSTRAINT "student_compliance_documents_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_compliance_documents" ADD CONSTRAINT "student_compliance_documents_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "File"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_compliance_documents" ADD CONSTRAINT "student_compliance_documents_verified_by_id_fkey" FOREIGN KEY ("verified_by_id") REFERENCES "accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_exams" ADD CONSTRAINT "student_exams_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_exams" ADD CONSTRAINT "student_exams_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "Class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "license_applications" ADD CONSTRAINT "license_applications_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "license_applications" ADD CONSTRAINT "license_applications_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "Class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
