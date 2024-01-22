/*
  Warnings:

  - You are about to alter the column `balance` on the `Student` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(65,2)`.
  - You are about to alter the column `paid` on the `Student` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(65,2)`.
  - You are about to alter the column `total` on the `Student` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(65,2)`.

*/
-- AlterTable
ALTER TABLE "Student" ALTER COLUMN "balance" SET DATA TYPE DECIMAL(65,2),
ALTER COLUMN "paid" SET DATA TYPE DECIMAL(65,2),
ALTER COLUMN "total" SET DATA TYPE DECIMAL(65,2);
