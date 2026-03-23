-- Cleanup TrainingHoursType enum: remove non-standard types
-- Maps removed types to their closest valid equivalents before dropping them
--
-- Mapping:
--   PRACTICE_TYPE1    → PRACTICAL  (generic practice drives)
--   PRACTICE_TYPE2    → PRACTICAL  (generic practice drives)
--   PRACTICAL_EXERCISE → PRACTICAL (practical training → generic practical)
--   OBSERVATION       → PRACTICAL  (observation drives → generic practical)
--   TEST_DRIVE        → MANUAL_COMPETENCY (B197 test drive → manual competency)
--   MISSED_LESSON     → (delete rows — not a real training type)
--   OTHER             → PRACTICAL  (catch-all → generic practical)

-- Step 1: Delete any MISSED_LESSON rows (not a real training type, has 0 mandatory hours)
DELETE FROM "TrainingProgress" WHERE "type" = 'MISSED_LESSON';
DELETE FROM "TrainingHours" WHERE "type" = 'MISSED_LESSON';

-- Step 2: Remap existing rows in all tables that use TrainingHoursType
UPDATE "TrainingProgress" SET "type" = 'PRACTICAL' WHERE "type" IN ('PRACTICE_TYPE1', 'PRACTICE_TYPE2', 'PRACTICAL_EXERCISE', 'OBSERVATION', 'OTHER');
UPDATE "TrainingProgress" SET "type" = 'MANUAL_COMPETENCY' WHERE "type" = 'TEST_DRIVE';

UPDATE "TrainingHours" SET "type" = 'PRACTICAL' WHERE "type" IN ('PRACTICE_TYPE1', 'PRACTICE_TYPE2', 'PRACTICAL_EXERCISE', 'OBSERVATION', 'OTHER');
UPDATE "TrainingHours" SET "type" = 'MANUAL_COMPETENCY' WHERE "type" = 'TEST_DRIVE';

UPDATE "license_credit_rules" SET "training_type" = 'PRACTICAL' WHERE "training_type" IN ('PRACTICE_TYPE1', 'PRACTICE_TYPE2', 'PRACTICAL_EXERCISE', 'OBSERVATION', 'OTHER', 'MISSED_LESSON');
UPDATE "license_credit_rules" SET "training_type" = 'MANUAL_COMPETENCY' WHERE "training_type" = 'TEST_DRIVE';

UPDATE "transfer_training_imports" SET "training_type" = 'PRACTICAL' WHERE "training_type" IN ('PRACTICE_TYPE1', 'PRACTICE_TYPE2', 'PRACTICAL_EXERCISE', 'OBSERVATION', 'OTHER', 'MISSED_LESSON');
UPDATE "transfer_training_imports" SET "training_type" = 'MANUAL_COMPETENCY' WHERE "training_type" = 'TEST_DRIVE';

-- Step 3: Create the new enum without the removed values
CREATE TYPE "TrainingHoursType_new" AS ENUM (
  'THEORY',
  'PRACTICAL',
  'SPECIAL_HIGHWAY',
  'SPECIAL_RURAL',
  'SPECIAL_NIGHT',
  'SIMULATOR',
  'BASIC_DRIVING_TASK',
  'MANUAL_TRANSMISSION',
  'MANUAL_COMPETENCY',
  'EXAM_DRIVE'
);

-- Step 4: Swap the column types on ALL tables that use this enum
ALTER TABLE "TrainingProgress" ALTER COLUMN "type" TYPE "TrainingHoursType_new" USING ("type"::text::"TrainingHoursType_new");
ALTER TABLE "TrainingHours" ALTER COLUMN "type" TYPE "TrainingHoursType_new" USING ("type"::text::"TrainingHoursType_new");
ALTER TABLE "license_credit_rules" ALTER COLUMN "training_type" TYPE "TrainingHoursType_new" USING ("training_type"::text::"TrainingHoursType_new");
ALTER TABLE "transfer_training_imports" ALTER COLUMN "training_type" TYPE "TrainingHoursType_new" USING ("training_type"::text::"TrainingHoursType_new");

-- Step 5: Drop old enum and rename new one
DROP TYPE "TrainingHoursType";
ALTER TYPE "TrainingHoursType_new" RENAME TO "TrainingHoursType";
