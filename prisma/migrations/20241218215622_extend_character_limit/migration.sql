/*
  Warnings:

  - You are about to drop the column `eye_aid` on the `Student` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "Student" DROP COLUMN "eye_aid",
ALTER COLUMN "citizenship" SET DATA TYPE VARCHAR(100),
ALTER COLUMN "country" SET DATA TYPE VARCHAR(100);
