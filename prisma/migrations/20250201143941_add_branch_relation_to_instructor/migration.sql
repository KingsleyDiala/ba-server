-- AlterTable
ALTER TABLE "DrivingInstructor" ADD COLUMN     "branch_Id" TEXT,
ALTER COLUMN "training_classes" SET DATA TYPE TEXT[];

-- AddForeignKey
ALTER TABLE "DrivingInstructor" ADD CONSTRAINT "DrivingInstructor_branch_Id_fkey" FOREIGN KEY ("branch_Id") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
