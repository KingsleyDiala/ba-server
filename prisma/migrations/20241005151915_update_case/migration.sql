/*
  Warnings:

  - You are about to drop the column `additional_Info` on the `DrivingInstructor` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "DrivingInstructor" DROP COLUMN "additional_Info",
ADD COLUMN     "additional_info" VARCHAR(500);
