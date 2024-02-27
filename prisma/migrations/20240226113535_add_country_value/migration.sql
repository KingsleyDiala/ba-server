/*
  Warnings:

  - Added the required column `country` to the `Tuv` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "Tuv" ADD COLUMN     "country" VARCHAR(30) NOT NULL;
