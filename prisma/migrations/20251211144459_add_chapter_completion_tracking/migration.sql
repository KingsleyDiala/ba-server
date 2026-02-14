-- CreateTable
CREATE TABLE "public"."ChapterCompletion" (
    "id" VARCHAR(36) NOT NULL,
    "student_id" TEXT NOT NULL,
    "chapter_id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "lesson_attendance_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChapterCompletion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ChapterCompletion_student_id_idx" ON "public"."ChapterCompletion"("student_id");

-- CreateIndex
CREATE INDEX "ChapterCompletion_lesson_attendance_id_idx" ON "public"."ChapterCompletion"("lesson_attendance_id");

-- CreateIndex
CREATE UNIQUE INDEX "ChapterCompletion_student_id_chapter_id_class_id_key" ON "public"."ChapterCompletion"("student_id", "chapter_id", "class_id");

-- AddForeignKey
ALTER TABLE "public"."ChapterCompletion" ADD CONSTRAINT "ChapterCompletion_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "public"."Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ChapterCompletion" ADD CONSTRAINT "ChapterCompletion_chapter_id_fkey" FOREIGN KEY ("chapter_id") REFERENCES "public"."Chapter"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ChapterCompletion" ADD CONSTRAINT "ChapterCompletion_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "public"."Class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ChapterCompletion" ADD CONSTRAINT "ChapterCompletion_lesson_attendance_id_fkey" FOREIGN KEY ("lesson_attendance_id") REFERENCES "public"."LessonAttendance"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
