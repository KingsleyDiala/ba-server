/*
  Warnings:

  - You are about to drop the column `to_pay` on the `Student` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "Student" DROP COLUMN "to_pay",
ADD COLUMN     "expiration_date" TIMESTAMP,
ADD COLUMN     "total" DECIMAL(65,30),
ALTER COLUMN "country" DROP DEFAULT;
