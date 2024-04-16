/*
  Warnings:

  - Made the column `branch_id` on table `Benefactor` required. This step will fail if there are existing NULL values in that column.
  - Made the column `payment_method_id` on table `Benefactor` required. This step will fail if there are existing NULL values in that column.

*/
-- DropForeignKey
ALTER TABLE "Benefactor" DROP CONSTRAINT "Benefactor_branch_id_fkey";

-- DropForeignKey
ALTER TABLE "Benefactor" DROP CONSTRAINT "Benefactor_payment_method_id_fkey";

-- AlterTable
ALTER TABLE "Benefactor" ALTER COLUMN "info" SET DATA TYPE VARCHAR(200),
ALTER COLUMN "branch_id" SET NOT NULL,
ALTER COLUMN "payment_method_id" SET NOT NULL;

-- AddForeignKey
ALTER TABLE "Benefactor" ADD CONSTRAINT "Benefactor_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Benefactor" ADD CONSTRAINT "Benefactor_payment_method_id_fkey" FOREIGN KEY ("payment_method_id") REFERENCES "StudentPaymentMethod"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
