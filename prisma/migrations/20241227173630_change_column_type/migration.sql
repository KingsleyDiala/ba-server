/*
  Warnings:

  - The primary key for the `TrainingAppointment` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `TrainingAppointment` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `training_appointment_id` column on the `TrainingPayment` table would be dropped and recreated. This will lead to data loss if there is data in the column.

*/
-- DropForeignKey
ALTER TABLE "TrainingPayment" DROP CONSTRAINT "TrainingPayment_training_appointment_id_fkey";

-- AlterTable
ALTER TABLE "TrainingAppointment" DROP CONSTRAINT "TrainingAppointment_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" SERIAL NOT NULL,
ADD CONSTRAINT "TrainingAppointment_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "TrainingPayment" DROP COLUMN "training_appointment_id",
ADD COLUMN     "training_appointment_id" INTEGER;

-- AddForeignKey
ALTER TABLE "TrainingPayment" ADD CONSTRAINT "TrainingPayment_training_appointment_id_fkey" FOREIGN KEY ("training_appointment_id") REFERENCES "TrainingAppointment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
