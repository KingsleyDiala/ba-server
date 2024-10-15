/*
  Warnings:

  - Added the required column `notes` to the `TrainingAppointment` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "TestStatus" AS ENUM ('SCHEDULED', 'PENDING', 'PASSED', 'FAILED');

-- CreateEnum
CREATE TYPE "DrivingTrainingStatus" AS ENUM ('SCHEDULED', 'COMPLETED', 'CANCELLED');

-- DropForeignKey
ALTER TABLE "TrainingAppointment" DROP CONSTRAINT "TrainingAppointment_vehicle_id_fkey";

-- AlterTable
ALTER TABLE "TrainingAppointment" ADD COLUMN     "notes" VARCHAR(500) NOT NULL,
ADD COLUMN     "test_info_id" TEXT,
ALTER COLUMN "vehicle_id" DROP NOT NULL;

-- CreateTable
CREATE TABLE "TestPlanner" (
    "id" VARCHAR(20) NOT NULL,
    "type" VARCHAR(25) NOT NULL,
    "test_center_id" VARCHAR(50),
    "seats_available" VARCHAR(10) NOT NULL,
    "seats_booked" VARCHAR(10),
    "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP,
    "archived_at" TIMESTAMP,
    "notes" VARCHAR(500) NOT NULL,

    CONSTRAINT "TestPlanner_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_StudentToTestPlanner" (
    "A" VARCHAR(10) NOT NULL,
    "B" VARCHAR(20) NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "_StudentToTestPlanner_AB_unique" ON "_StudentToTestPlanner"("A", "B");

-- CreateIndex
CREATE INDEX "_StudentToTestPlanner_B_index" ON "_StudentToTestPlanner"("B");

-- AddForeignKey
ALTER TABLE "TestPlanner" ADD CONSTRAINT "TestPlanner_test_center_id_fkey" FOREIGN KEY ("test_center_id") REFERENCES "Tuv"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingAppointment" ADD CONSTRAINT "TrainingAppointment_test_info_id_fkey" FOREIGN KEY ("test_info_id") REFERENCES "TestPlanner"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingAppointment" ADD CONSTRAINT "TrainingAppointment_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "Vehicle"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_StudentToTestPlanner" ADD CONSTRAINT "_StudentToTestPlanner_A_fkey" FOREIGN KEY ("A") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_StudentToTestPlanner" ADD CONSTRAINT "_StudentToTestPlanner_B_fkey" FOREIGN KEY ("B") REFERENCES "TestPlanner"("id") ON DELETE CASCADE ON UPDATE CASCADE;
