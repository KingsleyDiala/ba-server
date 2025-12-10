/*
  Warnings:

  - You are about to drop the column `class_id` on the `Chapter` table. All the data in the column will be lost.

*/

-- CreateTable (create the join table FIRST, before dropping class_id)
CREATE TABLE "public"."_ChapterToClass" (
    "A" VARCHAR(36) NOT NULL,
    "B" VARCHAR(50) NOT NULL,

    CONSTRAINT "_ChapterToClass_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "_ChapterToClass_B_index" ON "public"."_ChapterToClass"("B");

-- AddForeignKey
ALTER TABLE "public"."_ChapterToClass" ADD CONSTRAINT "_ChapterToClass_A_fkey" FOREIGN KEY ("A") REFERENCES "public"."Chapter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."_ChapterToClass" ADD CONSTRAINT "_ChapterToClass_B_fkey" FOREIGN KEY ("B") REFERENCES "public"."Class"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- MIGRATE EXISTING DATA: Copy class_id relationships to the new join table
INSERT INTO "public"."_ChapterToClass" ("A", "B")
SELECT "id", "class_id" FROM "public"."Chapter" WHERE "class_id" IS NOT NULL;

-- NOW drop the old foreign key and column
-- DropForeignKey
ALTER TABLE "public"."Chapter" DROP CONSTRAINT "Chapter_class_id_fkey";

-- AlterTable
ALTER TABLE "public"."Chapter" DROP COLUMN "class_id";

-- AlterTable (update _ChapterToLessonTemplate if needed)
ALTER TABLE "public"."_ChapterToLessonTemplate" ADD CONSTRAINT "_ChapterToLessonTemplate_AB_pkey" PRIMARY KEY ("A", "B");

-- DropIndex
DROP INDEX IF EXISTS "public"."_ChapterToLessonTemplate_AB_unique";
