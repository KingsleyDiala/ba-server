-- DropForeignKey
ALTER TABLE "Benefactor" DROP CONSTRAINT "Benefactor_branch_id_fkey";

-- DropForeignKey
ALTER TABLE "Benefactor" DROP CONSTRAINT "Benefactor_payment_method_id_fkey";

-- AlterTable
ALTER TABLE "Benefactor" ALTER COLUMN "branch_id" DROP NOT NULL,
ALTER COLUMN "payment_method_id" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "Benefactor" ADD CONSTRAINT "Benefactor_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Benefactor" ADD CONSTRAINT "Benefactor_payment_method_id_fkey" FOREIGN KEY ("payment_method_id") REFERENCES "StudentPaymentMethod"("id") ON DELETE SET NULL ON UPDATE CASCADE;
