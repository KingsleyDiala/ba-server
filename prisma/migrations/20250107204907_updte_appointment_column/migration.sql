/*
  Warnings:

  - You are about to drop the column `date` on the `TrainingAppointment` table. All the data in the column will be lost.
  - You are about to drop the column `end_time` on the `TrainingAppointment` table. All the data in the column will be lost.
  - You are about to drop the column `minutes` on the `TrainingAppointment` table. All the data in the column will be lost.
  - You are about to drop the column `start_time` on the `TrainingAppointment` table. All the data in the column will be lost.
  - Added the required column `end` to the `TrainingAppointment` table without a default value. This is not possible if the table is not empty.
  - Added the required column `start` to the `TrainingAppointment` table without a default value. This is not possible if the table is not empty.
  - Added the required column `updated_at` to the `TrainingAppointment` table without a default value. This is not possible if the table is not empty.
  - Made the column `created_at` on table `TrainingAppointment` required. This step will fail if there are existing NULL values in that column.
  - Made the column `class_id` on table `TrainingAppointment` required. This step will fail if there are existing NULL values in that column.

*/
-- DropForeignKey
ALTER TABLE "TrainingAppointment" DROP CONSTRAINT "TrainingAppointment_class_id_fkey";

-- AlterTable
ALTER TABLE "TrainingAppointment" DROP COLUMN "date",
DROP COLUMN "end_time",
DROP COLUMN "minutes",
DROP COLUMN "start_time",
ADD COLUMN     "end" TIMESTAMP(6) NOT NULL,
ADD COLUMN     "is_paid" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "start" TIMESTAMP(6) NOT NULL,
ADD COLUMN     "updated_at" TIMESTAMP(3) NOT NULL,
ALTER COLUMN "created_at" SET NOT NULL,
ALTER COLUMN "class_id" SET NOT NULL;

-- AddForeignKey
ALTER TABLE "TrainingAppointment" ADD CONSTRAINT "TrainingAppointment_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "Class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
