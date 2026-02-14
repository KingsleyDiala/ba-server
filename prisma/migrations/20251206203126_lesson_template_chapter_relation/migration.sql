-- CreateTable
CREATE TABLE "_ChapterToLessonTemplate" (
    "A" VARCHAR(36) NOT NULL,
    "B" VARCHAR(36) NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "_ChapterToLessonTemplate_AB_unique" ON "_ChapterToLessonTemplate"("A", "B");

-- CreateIndex
CREATE INDEX "_ChapterToLessonTemplate_B_index" ON "_ChapterToLessonTemplate"("B");

-- AddForeignKey
ALTER TABLE "_ChapterToLessonTemplate" ADD CONSTRAINT "_ChapterToLessonTemplate_A_fkey" FOREIGN KEY ("A") REFERENCES "Chapter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ChapterToLessonTemplate" ADD CONSTRAINT "_ChapterToLessonTemplate_B_fkey" FOREIGN KEY ("B") REFERENCES "LessonTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Drop old chapter_ids column
ALTER TABLE "LessonTemplate" DROP COLUMN IF EXISTS "chapter_ids";
