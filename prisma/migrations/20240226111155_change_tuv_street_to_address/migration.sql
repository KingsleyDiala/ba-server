/*
  Warnings:

  - You are about to drop the column `street` on the `Tuv` table. All the data in the column will be lost.
  - Added the required column `address` to the `Tuv` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "Tuv" DROP COLUMN "street",
ADD COLUMN     "address" VARCHAR(80) NOT NULL;
