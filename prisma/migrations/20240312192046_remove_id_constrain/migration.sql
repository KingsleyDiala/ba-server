/*
  Warnings:

  - The primary key for the `TrainingCourse` table will be changed. If it partially fails, the table could be left without primary key constraint.

*/
-- DropForeignKey
ALTER TABLE "_ClassToTrainingCourse" DROP CONSTRAINT "_ClassToTrainingCourse_B_fkey";

-- AlterTable
ALTER TABLE "TrainingCourse" DROP CONSTRAINT "TrainingCourse_pkey",
ALTER COLUMN "id" SET DATA TYPE TEXT,
ADD CONSTRAINT "TrainingCourse_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "_ClassToTrainingCourse" ALTER COLUMN "B" SET DATA TYPE TEXT;

-- AddForeignKey
ALTER TABLE "_ClassToTrainingCourse" ADD CONSTRAINT "_ClassToTrainingCourse_B_fkey" FOREIGN KEY ("B") REFERENCES "TrainingCourse"("id") ON DELETE CASCADE ON UPDATE CASCADE;
