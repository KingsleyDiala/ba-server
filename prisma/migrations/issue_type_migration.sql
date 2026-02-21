-- Migration: Convert issue_type from String to IssueType enum
-- Run this AFTER `pnpm prisma db push` which creates the enum type
-- This script maps old string values to new enum values

-- Step 1: Update existing string values to match enum values
UPDATE "Student" SET issue_type = 'FIRST_ISSUE' WHERE issue_type = 'Erstausfertigung';
UPDATE "Student" SET issue_type = 'EXTENSION' WHERE issue_type = 'Erweiterung';
UPDATE "Student" SET issue_type = 'CONVERSION' WHERE issue_type = 'Umschreibung';

-- Step 2: Verify no unmapped values remain
-- SELECT DISTINCT issue_type FROM "Student" WHERE issue_type NOT IN ('FIRST_ISSUE', 'EXTENSION', 'CONVERSION') AND issue_type IS NOT NULL;

-- Note: If db push fails because of the String->Enum type change,
-- you may need to:
-- 1. First run: ALTER TABLE "Student" ALTER COLUMN issue_type TYPE TEXT;
-- 2. Run the UPDATE statements above
-- 3. Then: CREATE TYPE "IssueType" AS ENUM (...) if not already created by db push
-- 4. Then: ALTER TABLE "Student" ALTER COLUMN issue_type TYPE "IssueType" USING issue_type::"IssueType";
