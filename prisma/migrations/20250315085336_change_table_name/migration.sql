/*
  Warnings:

  - You are about to drop the `TrainingDetails` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "TrainingDetails" DROP CONSTRAINT "TrainingDetails_class_id_fkey";

-- AlterTable
ALTER TABLE "_BenefactorToStudent" ADD CONSTRAINT "_BenefactorToStudent_AB_pkey" PRIMARY KEY ("A", "B");

-- DropIndex
DROP INDEX "_BenefactorToStudent_AB_unique";

-- AlterTable
ALTER TABLE "_ClassToDrivingInstructor" ADD CONSTRAINT "_ClassToDrivingInstructor_AB_pkey" PRIMARY KEY ("A", "B");

-- DropIndex
DROP INDEX "_ClassToDrivingInstructor_AB_unique";

-- AlterTable
ALTER TABLE "_ClassToStudent" ADD CONSTRAINT "_ClassToStudent_AB_pkey" PRIMARY KEY ("A", "B");

-- DropIndex
DROP INDEX "_ClassToStudent_AB_unique";

-- AlterTable
ALTER TABLE "_ClassToTrainingCourse" ADD CONSTRAINT "_ClassToTrainingCourse_AB_pkey" PRIMARY KEY ("A", "B");

-- DropIndex
DROP INDEX "_ClassToTrainingCourse_AB_unique";

-- AlterTable
ALTER TABLE "_ClassToVehicle" ADD CONSTRAINT "_ClassToVehicle_AB_pkey" PRIMARY KEY ("A", "B");

-- DropIndex
DROP INDEX "_ClassToVehicle_AB_unique";

-- AlterTable
ALTER TABLE "_DrivingInstructorToStudent" ADD CONSTRAINT "_DrivingInstructorToStudent_AB_pkey" PRIMARY KEY ("A", "B");

-- DropIndex
DROP INDEX "_DrivingInstructorToStudent_AB_unique";

-- AlterTable
ALTER TABLE "_DrivingInstructorToVehicle" ADD CONSTRAINT "_DrivingInstructorToVehicle_AB_pkey" PRIMARY KEY ("A", "B");

-- DropIndex
DROP INDEX "_DrivingInstructorToVehicle_AB_unique";

-- AlterTable
ALTER TABLE "_ImageToUser" ADD CONSTRAINT "_ImageToUser_AB_pkey" PRIMARY KEY ("A", "B");

-- DropIndex
DROP INDEX "_ImageToUser_AB_unique";

-- AlterTable
ALTER TABLE "_InvoiceToOrder" ADD CONSTRAINT "_InvoiceToOrder_AB_pkey" PRIMARY KEY ("A", "B");

-- DropIndex
DROP INDEX "_InvoiceToOrder_AB_unique";

-- AlterTable
ALTER TABLE "_StudentPaymentMethodToTrainingPayment" ADD CONSTRAINT "_StudentPaymentMethodToTrainingPayment_AB_pkey" PRIMARY KEY ("A", "B");

-- DropIndex
DROP INDEX "_StudentPaymentMethodToTrainingPayment_AB_unique";

-- AlterTable
ALTER TABLE "_StudentToStudentPaymentMethod" ADD CONSTRAINT "_StudentToStudentPaymentMethod_AB_pkey" PRIMARY KEY ("A", "B");

-- DropIndex
DROP INDEX "_StudentToStudentPaymentMethod_AB_unique";

-- AlterTable
ALTER TABLE "_StudentToTestPlanner" ADD CONSTRAINT "_StudentToTestPlanner_AB_pkey" PRIMARY KEY ("A", "B");

-- DropIndex
DROP INDEX "_StudentToTestPlanner_AB_unique";

-- AlterTable
ALTER TABLE "_StudentToTrainingCourse" ADD CONSTRAINT "_StudentToTrainingCourse_AB_pkey" PRIMARY KEY ("A", "B");

-- DropIndex
DROP INDEX "_StudentToTrainingCourse_AB_unique";

-- AlterTable
ALTER TABLE "_StudentToTuv" ADD CONSTRAINT "_StudentToTuv_AB_pkey" PRIMARY KEY ("A", "B");

-- DropIndex
DROP INDEX "_StudentToTuv_AB_unique";

-- DropTable
DROP TABLE "TrainingDetails";

-- CreateTable
CREATE TABLE "TrainingDetail" (
    "id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "type" VARCHAR(25) NOT NULL,
    "mandatory_hours" INTEGER NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(6),
    "updated_at" TIMESTAMP(3) NOT NULL,
    "archived_at" TIMESTAMP(6),

    CONSTRAINT "TrainingDetail_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "TrainingDetail" ADD CONSTRAINT "TrainingDetail_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "Class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
