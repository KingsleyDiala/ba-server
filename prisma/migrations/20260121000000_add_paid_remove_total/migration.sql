-- Migration: Add paid field to Student, remove total from Student and Benefactor
-- This aligns both models to have: balance, paid, to_pay (removing redundant total field)

-- Step 1: Add paid column to Student table (copy from total for data preservation)
ALTER TABLE "Student" ADD COLUMN "paid" DECIMAL(65, 2) DEFAULT 0.00;

-- Step 2: Copy existing total values to paid for Student
UPDATE "Student" SET "paid" = COALESCE("total", 0.00);

-- Step 3: Drop total column from Student table
ALTER TABLE "Student" DROP COLUMN IF EXISTS "total";

-- Step 4: Drop total column from Benefactor table
ALTER TABLE "Benefactor" DROP COLUMN IF EXISTS "total";
