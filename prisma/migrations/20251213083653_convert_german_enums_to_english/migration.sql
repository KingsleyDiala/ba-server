/*
  Migration: Convert German enum values to English
  
  This migration safely converts all German enum values to English by:
  1. Creating new enum types with English values
  2. Converting existing data using CASE statements
  3. Replacing old enum types with new ones
*/

-- ============================================
-- 1. AttendanceStatus: ANWESEND -> PRESENT, etc.
-- ============================================
BEGIN;
CREATE TYPE "public"."AttendanceStatus_new" AS ENUM ('PRESENT', 'ABSENT', 'EXCUSED', 'PENDING');
ALTER TABLE "public"."LessonAttendance" ALTER COLUMN "status" DROP DEFAULT;
-- Convert existing data
ALTER TABLE "public"."LessonAttendance" 
  ALTER COLUMN "status" TYPE "public"."AttendanceStatus_new" 
  USING (
    CASE "status"::text
      WHEN 'ANWESEND' THEN 'PRESENT'
      WHEN 'ABWESEND' THEN 'ABSENT'
      WHEN 'ENTSCHULDIGT' THEN 'EXCUSED'
      WHEN 'AUSSTEHEND' THEN 'PENDING'
      ELSE 'PENDING'
    END
  )::"public"."AttendanceStatus_new";
ALTER TYPE "public"."AttendanceStatus" RENAME TO "AttendanceStatus_old";
ALTER TYPE "public"."AttendanceStatus_new" RENAME TO "AttendanceStatus";
DROP TYPE "public"."AttendanceStatus_old";
ALTER TABLE "public"."LessonAttendance" ALTER COLUMN "status" SET DEFAULT 'PENDING';
COMMIT;

-- ============================================
-- 2. Day: German weekdays -> English
-- ============================================
BEGIN;
CREATE TYPE "public"."Day_new" AS ENUM ('MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY');
-- Convert existing data
ALTER TABLE "public"."Availability" 
  ALTER COLUMN "day" TYPE "public"."Day_new" 
  USING (
    CASE "day"::text
      WHEN 'Montag' THEN 'MONDAY'
      WHEN 'Dienstag' THEN 'TUESDAY'
      WHEN 'Mittwoch' THEN 'WEDNESDAY'
      WHEN 'Donnerstag' THEN 'THURSDAY'
      WHEN 'Freitag' THEN 'FRIDAY'
      WHEN 'Samstag' THEN 'SATURDAY'
      WHEN 'Sonntag' THEN 'SUNDAY'
      ELSE 'MONDAY'
    END
  )::"public"."Day_new";
ALTER TYPE "public"."Day" RENAME TO "Day_old";
ALTER TYPE "public"."Day_new" RENAME TO "Day";
DROP TYPE "public"."Day_old";
COMMIT;

-- ============================================
-- 3. DocumentType: German -> English
-- ============================================
BEGIN;
CREATE TYPE "public"."DocumentType_new" AS ENUM ('TRAINING_CONTRACT', 'TERMS_AND_CONDITIONS', 'TRAINING_CERTIFICATE', 'EXAM_APPLICATION', 'DATA_PROTECTION', 'CONSENT_FORM', 'COST_ESTIMATE', 'INVOICE', 'CERTIFICATE', 'OTHER');
-- Convert DocumentTemplate
ALTER TABLE "public"."DocumentTemplate" 
  ALTER COLUMN "document_type" TYPE "public"."DocumentType_new" 
  USING (
    CASE "document_type"::text
      WHEN 'AUSBILDUNGSVERTRAG' THEN 'TRAINING_CONTRACT'
      WHEN 'AGB' THEN 'TERMS_AND_CONDITIONS'
      WHEN 'AUSBILDUNGSNACHWEIS' THEN 'TRAINING_CERTIFICATE'
      WHEN 'PRUEFUNGSANTRAG' THEN 'EXAM_APPLICATION'
      WHEN 'DATENSCHUTZ' THEN 'DATA_PROTECTION'
      WHEN 'EINVERSTAENDNISERKLAERUNG' THEN 'CONSENT_FORM'
      WHEN 'KOSTENVORANSCHLAG' THEN 'COST_ESTIMATE'
      WHEN 'RECHNUNG' THEN 'INVOICE'
      WHEN 'BESCHEINIGUNG' THEN 'CERTIFICATE'
      WHEN 'SONSTIGES' THEN 'OTHER'
      ELSE 'OTHER'
    END
  )::"public"."DocumentType_new";
-- Convert StudentDocument
ALTER TABLE "public"."StudentDocument" 
  ALTER COLUMN "document_type" TYPE "public"."DocumentType_new" 
  USING (
    CASE "document_type"::text
      WHEN 'AUSBILDUNGSVERTRAG' THEN 'TRAINING_CONTRACT'
      WHEN 'AGB' THEN 'TERMS_AND_CONDITIONS'
      WHEN 'AUSBILDUNGSNACHWEIS' THEN 'TRAINING_CERTIFICATE'
      WHEN 'PRUEFUNGSANTRAG' THEN 'EXAM_APPLICATION'
      WHEN 'DATENSCHUTZ' THEN 'DATA_PROTECTION'
      WHEN 'EINVERSTAENDNISERKLAERUNG' THEN 'CONSENT_FORM'
      WHEN 'KOSTENVORANSCHLAG' THEN 'COST_ESTIMATE'
      WHEN 'RECHNUNG' THEN 'INVOICE'
      WHEN 'BESCHEINIGUNG' THEN 'CERTIFICATE'
      WHEN 'SONSTIGES' THEN 'OTHER'
      ELSE 'OTHER'
    END
  )::"public"."DocumentType_new";
ALTER TYPE "public"."DocumentType" RENAME TO "DocumentType_old";
ALTER TYPE "public"."DocumentType_new" RENAME TO "DocumentType";
DROP TYPE "public"."DocumentType_old";
COMMIT;

-- ============================================
-- 4. InstructorStatus: AKTIV -> ACTIVE, etc.
-- ============================================
BEGIN;
CREATE TYPE "public"."InstructorStatus_new" AS ENUM ('ACTIVE', 'ARCHIVED');
ALTER TABLE "public"."DrivingInstructor" ALTER COLUMN "status" DROP DEFAULT;
-- Convert existing data
ALTER TABLE "public"."DrivingInstructor" 
  ALTER COLUMN "status" TYPE "public"."InstructorStatus_new" 
  USING (
    CASE "status"::text
      WHEN 'AKTIV' THEN 'ACTIVE'
      WHEN 'ARCHIVIERT' THEN 'ARCHIVED'
      ELSE 'ACTIVE'
    END
  )::"public"."InstructorStatus_new";
ALTER TYPE "public"."InstructorStatus" RENAME TO "InstructorStatus_old";
ALTER TYPE "public"."InstructorStatus_new" RENAME TO "InstructorStatus";
DROP TYPE "public"."InstructorStatus_old";
ALTER TABLE "public"."DrivingInstructor" ALTER COLUMN "status" SET DEFAULT 'ACTIVE';
COMMIT;

-- ============================================
-- 5. LessonStatus: GEPLANT -> SCHEDULED, etc.
-- ============================================
BEGIN;
CREATE TYPE "public"."LessonStatus_new" AS ENUM ('SCHEDULED', 'COMPLETED', 'MISSED', 'CANCELLED', 'RESCHEDULED', 'ARCHIVED');
ALTER TABLE "public"."Lesson" ALTER COLUMN "status" DROP DEFAULT;
-- Convert existing data
ALTER TABLE "public"."Lesson" 
  ALTER COLUMN "status" TYPE "public"."LessonStatus_new" 
  USING (
    CASE "status"::text
      WHEN 'GEPLANT' THEN 'SCHEDULED'
      WHEN 'ABGESCHLOSSEN' THEN 'COMPLETED'
      WHEN 'VERPASST' THEN 'MISSED'
      WHEN 'ABGESAGT' THEN 'CANCELLED'
      WHEN 'VERSCHOBEN' THEN 'RESCHEDULED'
      WHEN 'ARCHIVIERT' THEN 'ARCHIVED'
      ELSE 'SCHEDULED'
    END
  )::"public"."LessonStatus_new";
ALTER TYPE "public"."LessonStatus" RENAME TO "LessonStatus_old";
ALTER TYPE "public"."LessonStatus_new" RENAME TO "LessonStatus";
DROP TYPE "public"."LessonStatus_old";
ALTER TABLE "public"."Lesson" ALTER COLUMN "status" SET DEFAULT 'SCHEDULED';
COMMIT;

-- ============================================
-- 6. PriceListEntryCategory: THEORIE -> THEORY, etc.
-- ============================================
BEGIN;
CREATE TYPE "public"."PriceListEntryCategory_new" AS ENUM ('THEORY', 'PRACTICE', 'SPECIAL_TRIP', 'FEE', 'MISSING', 'MATERIAL', 'OTHER', 'EXAM');
ALTER TABLE "public"."PriceListEntryType" ALTER COLUMN "category" DROP DEFAULT;
-- Convert existing data
ALTER TABLE "public"."PriceListEntryType" 
  ALTER COLUMN "category" TYPE "public"."PriceListEntryCategory_new" 
  USING (
    CASE "category"::text
      WHEN 'THEORIE' THEN 'THEORY'
      WHEN 'PRAXIS' THEN 'PRACTICE'
      WHEN 'SONDERFAHRT' THEN 'SPECIAL_TRIP'
      WHEN 'GEBÜHR' THEN 'FEE'
      WHEN 'VERMISST' THEN 'MISSING'
      WHEN 'MATERIAL' THEN 'MATERIAL'
      WHEN 'SONSTIGE' THEN 'OTHER'
      WHEN 'PRÜFUNG' THEN 'EXAM'
      ELSE 'OTHER'
    END
  )::"public"."PriceListEntryCategory_new";
ALTER TYPE "public"."PriceListEntryCategory" RENAME TO "PriceListEntryCategory_old";
ALTER TYPE "public"."PriceListEntryCategory_new" RENAME TO "PriceListEntryCategory";
DROP TYPE "public"."PriceListEntryCategory_old";
ALTER TABLE "public"."PriceListEntryType" ALTER COLUMN "category" SET DEFAULT 'OTHER';
COMMIT;

-- ============================================
-- 7. PriceListItemStatus: AKTIV -> ACTIVE, etc.
-- ============================================
BEGIN;
CREATE TYPE "public"."PriceListItemStatus_new" AS ENUM ('ACTIVE', 'ARCHIVED');
ALTER TABLE "public"."PriceListItem" ALTER COLUMN "status" DROP DEFAULT;
-- Convert existing data
ALTER TABLE "public"."PriceListItem" 
  ALTER COLUMN "status" TYPE "public"."PriceListItemStatus_new" 
  USING (
    CASE "status"::text
      WHEN 'AKTIV' THEN 'ACTIVE'
      WHEN 'ARCHIVIERT' THEN 'ARCHIVED'
      ELSE 'ACTIVE'
    END
  )::"public"."PriceListItemStatus_new";
ALTER TYPE "public"."PriceListItemStatus" RENAME TO "PriceListItemStatus_old";
ALTER TYPE "public"."PriceListItemStatus_new" RENAME TO "PriceListItemStatus";
DROP TYPE "public"."PriceListItemStatus_old";
ALTER TABLE "public"."PriceListItem" ALTER COLUMN "status" SET DEFAULT 'ACTIVE';
COMMIT;

-- ============================================
-- 8. TrainingCourseStatus: DEMNAECHST -> UPCOMING, etc.
-- ============================================
BEGIN;
CREATE TYPE "public"."TrainingCourseStatus_new" AS ENUM ('UPCOMING', 'IN_PROGRESS', 'COMPLETED', 'ARCHIVED');
ALTER TABLE "public"."TrainingCourse" ALTER COLUMN "status" DROP DEFAULT;
-- Convert existing data
ALTER TABLE "public"."TrainingCourse" 
  ALTER COLUMN "status" TYPE "public"."TrainingCourseStatus_new" 
  USING (
    CASE "status"::text
      WHEN 'DEMNAECHST' THEN 'UPCOMING'
      WHEN 'LAUFEND' THEN 'IN_PROGRESS'
      WHEN 'ABGESCHLOSSEN' THEN 'COMPLETED'
      WHEN 'ARCHIVIERT' THEN 'ARCHIVED'
      ELSE 'UPCOMING'
    END
  )::"public"."TrainingCourseStatus_new";
ALTER TYPE "public"."TrainingCourseStatus" RENAME TO "TrainingCourseStatus_old";
ALTER TYPE "public"."TrainingCourseStatus_new" RENAME TO "TrainingCourseStatus";
DROP TYPE "public"."TrainingCourseStatus_old";
ALTER TABLE "public"."TrainingCourse" ALTER COLUMN "status" SET DEFAULT 'UPCOMING';
COMMIT;

-- ============================================
-- 9. UserStatus: AKTIV -> ACTIVE, etc.
-- ============================================
BEGIN;
CREATE TYPE "public"."UserStatus_new" AS ENUM ('ACTIVE', 'DEACTIVATED', 'PENDING');
ALTER TABLE "public"."users" ALTER COLUMN "status" DROP DEFAULT;
-- Convert existing data
ALTER TABLE "public"."users" 
  ALTER COLUMN "status" TYPE "public"."UserStatus_new" 
  USING (
    CASE "status"::text
      WHEN 'AKTIV' THEN 'ACTIVE'
      WHEN 'DEAKTIVIERT' THEN 'DEACTIVATED'
      WHEN 'AUSSTEHEND' THEN 'PENDING'
      ELSE 'ACTIVE'
    END
  )::"public"."UserStatus_new";
ALTER TYPE "public"."UserStatus" RENAME TO "UserStatus_old";
ALTER TYPE "public"."UserStatus_new" RENAME TO "UserStatus";
DROP TYPE "public"."UserStatus_old";
ALTER TABLE "public"."users" ALTER COLUMN "status" SET DEFAULT 'ACTIVE';
COMMIT;

-- ============================================
-- 10. VehicleStatus: AKTIV -> ACTIVE, etc.
-- ============================================
BEGIN;
CREATE TYPE "public"."VehicleStatus_new" AS ENUM ('ACTIVE', 'IN_MAINTENANCE', 'ARCHIVED');
ALTER TABLE "public"."Vehicle" ALTER COLUMN "status" DROP DEFAULT;
-- Convert existing data
ALTER TABLE "public"."Vehicle" 
  ALTER COLUMN "status" TYPE "public"."VehicleStatus_new" 
  USING (
    CASE "status"::text
      WHEN 'AKTIV' THEN 'ACTIVE'
      WHEN 'IN_WARTUNG' THEN 'IN_MAINTENANCE'
      WHEN 'ARCHIVIERT' THEN 'ARCHIVED'
      ELSE 'ACTIVE'
    END
  )::"public"."VehicleStatus_new";
ALTER TYPE "public"."VehicleStatus" RENAME TO "VehicleStatus_old";
ALTER TYPE "public"."VehicleStatus_new" RENAME TO "VehicleStatus";
DROP TYPE "public"."VehicleStatus_old";
ALTER TABLE "public"."Vehicle" ALTER COLUMN "status" SET DEFAULT 'ACTIVE';
COMMIT;

-- ============================================
-- 11. TestPlanner status (String field) - update default
-- ============================================
ALTER TABLE "public"."TestPlanner" ALTER COLUMN "status" SET DEFAULT 'Scheduled';
-- Convert existing German data to English
UPDATE "public"."TestPlanner" SET "status" = 'Scheduled' WHERE "status" = 'Geplant';
UPDATE "public"."TestPlanner" SET "status" = 'Completed' WHERE "status" = 'Abgeschlossen';
UPDATE "public"."TestPlanner" SET "status" = 'Cancelled' WHERE "status" = 'Abgesagt';
