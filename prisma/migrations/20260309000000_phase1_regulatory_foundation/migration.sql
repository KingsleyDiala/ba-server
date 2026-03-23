-- Phase 1: Regulatory Foundation
-- Aligns data model with German driving school regulations (FeV, FahrschAusbO)

-- 1. Create ChapterType enum
CREATE TYPE "ChapterType" AS ENUM ('GRUNDSTOFF', 'ZUSATZSTOFF');

-- 2. Create Bundesland enum
CREATE TYPE "Bundesland" AS ENUM (
  'BADEN_WUERTTEMBERG',
  'BAYERN',
  'BERLIN',
  'BRANDENBURG',
  'BREMEN',
  'HAMBURG',
  'HESSEN',
  'MECKLENBURG_VORPOMMERN',
  'NIEDERSACHSEN',
  'NORDRHEIN_WESTFALEN',
  'RHEINLAND_PFALZ',
  'SAARLAND',
  'SACHSEN',
  'SACHSEN_ANHALT',
  'SCHLESWIG_HOLSTEIN',
  'THUERINGEN'
);

-- 3. Add type and topic_number to Chapter
ALTER TABLE "Chapter" ADD COLUMN "type" "ChapterType" NOT NULL DEFAULT 'GRUNDSTOFF';
ALTER TABLE "Chapter" ADD COLUMN "topic_number" INTEGER;

-- 4. Add index on Chapter.type
CREATE INDEX "Chapter_type_idx" ON "Chapter"("type");

-- 5. Add grundstoff_hours and zusatzstoff_hours to TrainingHours
ALTER TABLE "TrainingHours" ADD COLUMN "grundstoff_hours" INTEGER;
ALTER TABLE "TrainingHours" ADD COLUMN "zusatzstoff_hours" INTEGER;

-- 6. Add bundesland to Branch
ALTER TABLE "Branch" ADD COLUMN "bundesland" "Bundesland";

-- 7. Create class_inclusions table
CREATE TABLE "class_inclusions" (
    "id" VARCHAR(36) NOT NULL,
    "parent_class_id" VARCHAR(50) NOT NULL,
    "included_class_id" VARCHAR(50) NOT NULL,
    "legal_basis" VARCHAR(100),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "class_inclusions_pkey" PRIMARY KEY ("id")
);

-- 8. Create unique constraint on class_inclusions
CREATE UNIQUE INDEX "class_inclusions_parent_class_id_included_class_id_key" ON "class_inclusions"("parent_class_id", "included_class_id");

-- 9. Create indexes on class_inclusions
CREATE INDEX "class_inclusions_parent_class_id_idx" ON "class_inclusions"("parent_class_id");
CREATE INDEX "class_inclusions_included_class_id_idx" ON "class_inclusions"("included_class_id");

-- 10. Add foreign keys for class_inclusions
ALTER TABLE "class_inclusions" ADD CONSTRAINT "class_inclusions_parent_class_id_fkey" FOREIGN KEY ("parent_class_id") REFERENCES "Class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "class_inclusions" ADD CONSTRAINT "class_inclusions_included_class_id_fkey" FOREIGN KEY ("included_class_id") REFERENCES "Class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
