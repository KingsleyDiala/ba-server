/*
  Warnings:

  - You are about to drop the column `branch` on the `Student` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "Student" DROP COLUMN "branch",
ADD COLUMN     "branch_id" TEXT;

-- AlterTable
ALTER TABLE "TrainingCourse" ALTER COLUMN "status" SET DEFAULT 'Demnächst';

-- AddForeignKey
ALTER TABLE "Student" ADD CONSTRAINT "Student_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
