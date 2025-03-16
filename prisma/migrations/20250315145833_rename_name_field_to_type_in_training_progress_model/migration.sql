/*
  Warnings:

  - You are about to drop the column `name` on the `TrainingProgress` table. All the data in the column will be lost.
  - Added the required column `type` to the `TrainingProgress` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "TrainingProgress" DROP COLUMN "name",
ADD COLUMN     "type" VARCHAR(25) NOT NULL;
