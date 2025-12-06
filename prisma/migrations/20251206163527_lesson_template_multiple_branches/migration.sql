-- Migration: Change LessonTemplate from single branch to multiple branches
-- This allows templates to be associated with multiple branches

-- Step 1: Add branch_ids array column
ALTER TABLE "LessonTemplate" ADD COLUMN "branch_ids" TEXT[] DEFAULT '{}';

-- Step 2: Migrate existing branch_id data to branch_ids array
UPDATE "LessonTemplate"
SET branch_ids = ARRAY[branch_id]
WHERE branch_id IS NOT NULL;

-- Step 3: Drop the old branch_id index
DROP INDEX IF EXISTS "LessonTemplate_branch_id_idx";

-- Step 4: Drop the foreign key constraint
ALTER TABLE "LessonTemplate" DROP CONSTRAINT IF EXISTS "LessonTemplate_branch_id_fkey";

-- Step 5: Drop the branch_id column
ALTER TABLE "LessonTemplate" DROP COLUMN IF EXISTS "branch_id";
