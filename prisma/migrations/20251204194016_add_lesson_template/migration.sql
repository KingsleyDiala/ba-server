-- CreateTable
CREATE TABLE "public"."LessonTemplate" (
    "id" VARCHAR(36) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "description" VARCHAR(1000),
    "duration_minutes" INTEGER NOT NULL,
    "chapter_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "instructor_id" TEXT,
    "user_id" TEXT NOT NULL,
    "branch_id" TEXT,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(6),

    CONSTRAINT "LessonTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LessonTemplate_user_id_idx" ON "public"."LessonTemplate"("user_id");

-- CreateIndex
CREATE INDEX "LessonTemplate_branch_id_idx" ON "public"."LessonTemplate"("branch_id");

-- CreateIndex
CREATE INDEX "LessonTemplate_deleted_at_idx" ON "public"."LessonTemplate"("deleted_at");

-- AddForeignKey
ALTER TABLE "public"."LessonTemplate" ADD CONSTRAINT "LessonTemplate_instructor_id_fkey" FOREIGN KEY ("instructor_id") REFERENCES "public"."DrivingInstructor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."LessonTemplate" ADD CONSTRAINT "LessonTemplate_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."LessonTemplate" ADD CONSTRAINT "LessonTemplate_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "public"."Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
