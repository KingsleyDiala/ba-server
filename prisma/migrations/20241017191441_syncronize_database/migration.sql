-- AlterTable
ALTER TABLE "TrainingPayment" ADD COLUMN     "training_appointment_id" TEXT;

-- AddForeignKey
ALTER TABLE "TrainingPayment" ADD CONSTRAINT "TrainingPayment_training_appointment_id_fkey" FOREIGN KEY ("training_appointment_id") REFERENCES "TrainingAppointment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
