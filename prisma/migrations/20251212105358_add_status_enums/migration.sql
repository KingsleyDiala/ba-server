/*
  This migration converts String status fields to proper Prisma enums for type safety.
  Data is preserved by mapping existing values to new enum values.
*/

-- CreateEnum
CREATE TYPE "public"."TrainingCourseStatus" AS ENUM ('DEMNAECHST', 'LAUFEND', 'ABGESCHLOSSEN', 'ARCHIVIERT');

-- CreateEnum
CREATE TYPE "public"."VehicleStatus" AS ENUM ('AKTIV', 'IN_WARTUNG', 'ARCHIVIERT');

-- CreateEnum
CREATE TYPE "public"."InstructorStatus" AS ENUM ('AKTIV', 'ARCHIVIERT');

-- CreateEnum
CREATE TYPE "public"."PriceListItemStatus" AS ENUM ('AKTIV', 'ARCHIVIERT');

-- ============================================
-- TrainingCourse: Migrate status with data preservation
-- ============================================
-- Add new enum column
ALTER TABLE "public"."TrainingCourse" ADD COLUMN "status_new" "public"."TrainingCourseStatus" DEFAULT 'DEMNAECHST';

-- Migrate existing data (German strings to enum values)
UPDATE "public"."TrainingCourse" SET "status_new" = 
  CASE 
    WHEN "status" = 'Demnächst' THEN 'DEMNAECHST'::"public"."TrainingCourseStatus"
    WHEN "status" = 'Laufend' THEN 'LAUFEND'::"public"."TrainingCourseStatus"
    WHEN "status" = 'Abgeschlossen' THEN 'ABGESCHLOSSEN'::"public"."TrainingCourseStatus"
    WHEN "status" = 'Archiviert' THEN 'ARCHIVIERT'::"public"."TrainingCourseStatus"
    ELSE 'DEMNAECHST'::"public"."TrainingCourseStatus"
  END;

-- Drop old column and rename new one
ALTER TABLE "public"."TrainingCourse" DROP COLUMN "status";
ALTER TABLE "public"."TrainingCourse" RENAME COLUMN "status_new" TO "status";
ALTER TABLE "public"."TrainingCourse" ALTER COLUMN "status" SET NOT NULL;
ALTER TABLE "public"."TrainingCourse" ALTER COLUMN "status" SET DEFAULT 'DEMNAECHST';

-- ============================================
-- DrivingInstructor: Migrate status with data preservation
-- ============================================
-- Add new enum column
ALTER TABLE "public"."DrivingInstructor" ADD COLUMN "status_new" "public"."InstructorStatus" DEFAULT 'AKTIV';

-- Migrate existing data
UPDATE "public"."DrivingInstructor" SET "status_new" = 
  CASE 
    WHEN "status" = 'Aktiv' THEN 'AKTIV'::"public"."InstructorStatus"
    WHEN "status" = 'Archiviert' THEN 'ARCHIVIERT'::"public"."InstructorStatus"
    ELSE 'AKTIV'::"public"."InstructorStatus"
  END;

-- Drop old column and rename new one
ALTER TABLE "public"."DrivingInstructor" DROP COLUMN "status";
ALTER TABLE "public"."DrivingInstructor" RENAME COLUMN "status_new" TO "status";

-- ============================================
-- Vehicle: Migrate status with data preservation
-- ============================================
-- Add new enum column
ALTER TABLE "public"."Vehicle" ADD COLUMN "status_new" "public"."VehicleStatus" DEFAULT 'AKTIV';

-- Migrate existing data
UPDATE "public"."Vehicle" SET "status_new" = 
  CASE 
    WHEN "status" = 'Aktiv' THEN 'AKTIV'::"public"."VehicleStatus"
    WHEN "status" = 'In Wartung' THEN 'IN_WARTUNG'::"public"."VehicleStatus"
    WHEN "status" = 'Archiviert' THEN 'ARCHIVIERT'::"public"."VehicleStatus"
    ELSE 'AKTIV'::"public"."VehicleStatus"
  END;

-- Drop old column and rename new one
ALTER TABLE "public"."Vehicle" DROP COLUMN "status";
ALTER TABLE "public"."Vehicle" RENAME COLUMN "status_new" TO "status";
ALTER TABLE "public"."Vehicle" ALTER COLUMN "status" SET NOT NULL;
ALTER TABLE "public"."Vehicle" ALTER COLUMN "status" SET DEFAULT 'AKTIV';

-- ============================================
-- PriceListItem: Migrate status with data preservation
-- ============================================
-- Add new enum column
ALTER TABLE "public"."PriceListItem" ADD COLUMN "status_new" "public"."PriceListItemStatus" DEFAULT 'AKTIV';

-- Migrate existing data
UPDATE "public"."PriceListItem" SET "status_new" = 
  CASE 
    WHEN "status" = 'Aktiv' THEN 'AKTIV'::"public"."PriceListItemStatus"
    WHEN "status" = 'Archiviert' THEN 'ARCHIVIERT'::"public"."PriceListItemStatus"
    ELSE 'AKTIV'::"public"."PriceListItemStatus"
  END;

-- Drop old column and rename new one
ALTER TABLE "public"."PriceListItem" DROP COLUMN "status";
ALTER TABLE "public"."PriceListItem" RENAME COLUMN "status_new" TO "status";
