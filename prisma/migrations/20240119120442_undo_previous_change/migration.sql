/*
  Warnings:

  - You are about to drop the column `balance` on the `Student` table. All the data in the column will be lost.
  - You are about to drop the column `paid` on the `Student` table. All the data in the column will be lost.
  - You are about to drop the column `to_pay` on the `Student` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "Student" DROP COLUMN "balance",
DROP COLUMN "paid",
DROP COLUMN "to_pay";
