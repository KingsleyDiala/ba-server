/*
  Warnings:

  - You are about to drop the column `allow_overbooking` on the `TrainingCourse` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "TrainingCourse" DROP COLUMN "allow_overbooking",
ADD COLUMN     "overbooking" BOOLEAN NOT NULL DEFAULT false;
