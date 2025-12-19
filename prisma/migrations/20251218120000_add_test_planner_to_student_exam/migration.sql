-- AlterTable
ALTER TABLE "student_exams" ADD COLUMN "test_planner_id" VARCHAR(20);

-- CreateIndex
CREATE INDEX "student_exams_test_planner_id_idx" ON "student_exams"("test_planner_id");

-- AddForeignKey
ALTER TABLE "student_exams" ADD CONSTRAINT "student_exams_test_planner_id_fkey" FOREIGN KEY ("test_planner_id") REFERENCES "TestPlanner"("id") ON DELETE SET NULL ON UPDATE CASCADE;
