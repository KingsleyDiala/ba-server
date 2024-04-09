/*
  Warnings:

  - You are about to drop the column `company_name` on the `Benefactor` table. All the data in the column will be lost.
  - You are about to drop the column `first_name` on the `Benefactor` table. All the data in the column will be lost.
  - You are about to drop the column `last_name` on the `Benefactor` table. All the data in the column will be lost.
  - You are about to drop the column `student_id` on the `Benefactor` table. All the data in the column will be lost.
  - Added the required column `branch_id` to the `Benefactor` table without a default value. This is not possible if the table is not empty.
  - Added the required column `name` to the `Benefactor` table without a default value. This is not possible if the table is not empty.
  - Added the required column `payment_method_id` to the `Benefactor` table without a default value. This is not possible if the table is not empty.

*/
-- DropForeignKey
ALTER TABLE "Benefactor" DROP CONSTRAINT "Benefactor_student_id_fkey";

-- AlterTable
ALTER TABLE "Benefactor" DROP COLUMN "company_name",
DROP COLUMN "first_name",
DROP COLUMN "last_name",
DROP COLUMN "student_id",
ADD COLUMN     "additional_address" VARCHAR(80),
ADD COLUMN     "balance" DECIMAL(65,2) NOT NULL DEFAULT 0.00,
ADD COLUMN     "branch_id" TEXT NOT NULL,
ADD COLUMN     "name" VARCHAR(50) NOT NULL,
ADD COLUMN     "payment_method_id" TEXT NOT NULL,
ADD COLUMN     "telephone_office" VARCHAR(20);

-- AlterTable
ALTER TABLE "Student" ALTER COLUMN "status" SET DEFAULT 'Aktiv';

-- CreateTable
CREATE TABLE "_BenefactorToStudent" (
    "A" VARCHAR(50) NOT NULL,
    "B" VARCHAR(10) NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "_BenefactorToStudent_AB_unique" ON "_BenefactorToStudent"("A", "B");

-- CreateIndex
CREATE INDEX "_BenefactorToStudent_B_index" ON "_BenefactorToStudent"("B");

-- AddForeignKey
ALTER TABLE "Benefactor" ADD CONSTRAINT "Benefactor_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Benefactor" ADD CONSTRAINT "Benefactor_payment_method_id_fkey" FOREIGN KEY ("payment_method_id") REFERENCES "StudentPaymentMethod"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_BenefactorToStudent" ADD CONSTRAINT "_BenefactorToStudent_A_fkey" FOREIGN KEY ("A") REFERENCES "Benefactor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_BenefactorToStudent" ADD CONSTRAINT "_BenefactorToStudent_B_fkey" FOREIGN KEY ("B") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;
