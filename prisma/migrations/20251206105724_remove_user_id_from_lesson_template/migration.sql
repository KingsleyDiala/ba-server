-- Migration: Remove user_id from LessonTemplate
-- This makes lesson templates organization-wide instead of user-specific

-- Step 1: Remove duplicate templates (keep oldest for each unique name+branch combination)
-- This consolidates templates that different users may have created with the same name
WITH duplicates AS (
  SELECT 
    id,
    ROW_NUMBER() OVER (
      PARTITION BY name, COALESCE(branch_id, 'null') 
      ORDER BY created_at ASC
    ) as rn
  FROM "LessonTemplate"
  WHERE deleted_at IS NULL
)
UPDATE "LessonTemplate"
SET deleted_at = NOW()
WHERE id IN (
  SELECT id FROM duplicates WHERE rn > 1
);

-- Step 2: Drop the user_id index
DROP INDEX IF EXISTS "LessonTemplate_user_id_idx";

-- Step 3: Drop the foreign key constraint
ALTER TABLE "LessonTemplate" DROP CONSTRAINT IF EXISTS "LessonTemplate_user_id_fkey";

-- Step 4: Drop the user_id column
ALTER TABLE "LessonTemplate" DROP COLUMN IF EXISTS "user_id";
