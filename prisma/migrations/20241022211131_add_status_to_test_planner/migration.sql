/*
  Warnings:

  - Added the required column `status` to the `TestPlanner` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "TestPlanner" ADD COLUMN     "status" VARCHAR(15) NOT NULL;
