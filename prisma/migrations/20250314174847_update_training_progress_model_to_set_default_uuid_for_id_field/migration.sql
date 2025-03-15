/*
  Warnings:

  - The primary key for the `TrainingProgress` table will be changed. If it partially fails, the table could be left without primary key constraint.

*/
-- AlterTable
ALTER TABLE "TrainingProgress" DROP CONSTRAINT "TrainingProgress_pkey",
ALTER COLUMN "id" SET DATA TYPE TEXT,
ADD CONSTRAINT "TrainingProgress_pkey" PRIMARY KEY ("id");
