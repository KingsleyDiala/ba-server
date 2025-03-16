/*
  Warnings:

  - Made the column `mins_per_hour` on table `TrainingDetail` required. This step will fail if there are existing NULL values in that column.

*/
-- AlterTable
ALTER TABLE "TrainingDetail" ALTER COLUMN "mins_per_hour" SET NOT NULL,
ALTER COLUMN "mins_per_hour" SET DEFAULT 0;
