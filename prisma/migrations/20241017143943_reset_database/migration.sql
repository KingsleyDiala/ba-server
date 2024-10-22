/*
  Warnings:

  - You are about to drop the column `info` on the `TrainingAppointment` table. All the data in the column will be lost.
  - You are about to drop the column `time` on the `TrainingAppointment` table. All the data in the column will be lost.
  - You are about to drop the column `training_appointment_id` on the `TrainingPayment` table. All the data in the column will be lost.
  - Added the required column `date` to the `TestPlanner` table without a default value. This is not possible if the table is not empty.
  - Made the column `test_center_id` on table `TestPlanner` required. This step will fail if there are existing NULL values in that column.

*/
-- DropForeignKey
ALTER TABLE "TestPlanner" DROP CONSTRAINT "TestPlanner_test_center_id_fkey";

-- DropForeignKey
ALTER TABLE "TrainingPayment" DROP CONSTRAINT "TrainingPayment_training_appointment_id_fkey";

-- AlterTable
ALTER TABLE "TestPlanner" ADD COLUMN     "date" VARCHAR(40) NOT NULL,
ALTER COLUMN "test_center_id" SET NOT NULL,
ALTER COLUMN "notes" DROP NOT NULL;

-- AlterTable
ALTER TABLE "TrainingAppointment" DROP COLUMN "info",
DROP COLUMN "time",
ALTER COLUMN "date" SET DATA TYPE VARCHAR(40),
ALTER COLUMN "price" DROP NOT NULL,
ALTER COLUMN "created_at" DROP NOT NULL,
ALTER COLUMN "notes" DROP NOT NULL;

-- AlterTable
ALTER TABLE "TrainingPayment" DROP COLUMN "training_appointment_id";

-- AddForeignKey
ALTER TABLE "TestPlanner" ADD CONSTRAINT "TestPlanner_test_center_id_fkey" FOREIGN KEY ("test_center_id") REFERENCES "Tuv"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
