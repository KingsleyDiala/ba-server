/*
  Warnings:

  - The primary key for the `TrainingCourse` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - You are about to alter the column `id` on the `TrainingCourse` table. The data in that column could be lost. The data in that column will be cast from `Text` to `VarChar(10)`.
  - You are about to alter the column `B` on the `_ClassToTrainingCourse` table. The data in that column could be lost. The data in that column will be cast from `Text` to `VarChar(10)`.

*/
-- DropForeignKey
ALTER TABLE "_ClassToTrainingCourse" DROP CONSTRAINT "_ClassToTrainingCourse_B_fkey";

-- AlterTable
ALTER TABLE "TrainingCourse" DROP CONSTRAINT "TrainingCourse_pkey",
ALTER COLUMN "id" SET DATA TYPE VARCHAR(10),
ADD CONSTRAINT "TrainingCourse_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "_ClassToTrainingCourse" ALTER COLUMN "B" SET DATA TYPE VARCHAR(10);

-- AddForeignKey
ALTER TABLE "_ClassToTrainingCourse" ADD CONSTRAINT "_ClassToTrainingCourse_B_fkey" FOREIGN KEY ("B") REFERENCES "TrainingCourse"("id") ON DELETE CASCADE ON UPDATE CASCADE;
