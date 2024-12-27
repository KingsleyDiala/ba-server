/*
  Warnings:

  - Added the required column `end` to the `TrainingAppointment` table without a default value. This is not possible if the table is not empty.
  - Added the required column `start` to the `TrainingAppointment` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "TrainingAppointment" ADD COLUMN     "class_id" TEXT,
ADD COLUMN     "end" TIMESTAMP(6) NOT NULL,
ADD COLUMN     "start" TIMESTAMP(6) NOT NULL;

-- AddForeignKey
ALTER TABLE "TrainingAppointment" ADD CONSTRAINT "TrainingAppointment_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "Class"("id") ON DELETE SET NULL ON UPDATE CASCADE;
