/*
  Warnings:

  - Added the required column `vehicle_id` to the `TrainingAppointment` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "TrainingAppointment" ADD COLUMN     "vehicle_id" TEXT NOT NULL;

-- CreateTable
CREATE TABLE "Vehicle" (
    "id" VARCHAR(50) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "license_plate" VARCHAR(20) NOT NULL,
    "chassis_no" VARCHAR(50) NOT NULL,
    "transmission" VARCHAR(10) NOT NULL,
    "status" VARCHAR(10) NOT NULL,
    "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP,
    "archived_at" TIMESTAMP,

    CONSTRAINT "Vehicle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_DrivingInstructorToVehicle" (
    "A" VARCHAR(10) NOT NULL,
    "B" VARCHAR(50) NOT NULL
);

-- CreateTable
CREATE TABLE "_ClassToVehicle" (
    "A" VARCHAR(50) NOT NULL,
    "B" VARCHAR(50) NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "Vehicle_name_key" ON "Vehicle"("name");

-- CreateIndex
CREATE UNIQUE INDEX "_DrivingInstructorToVehicle_AB_unique" ON "_DrivingInstructorToVehicle"("A", "B");

-- CreateIndex
CREATE INDEX "_DrivingInstructorToVehicle_B_index" ON "_DrivingInstructorToVehicle"("B");

-- CreateIndex
CREATE UNIQUE INDEX "_ClassToVehicle_AB_unique" ON "_ClassToVehicle"("A", "B");

-- CreateIndex
CREATE INDEX "_ClassToVehicle_B_index" ON "_ClassToVehicle"("B");

-- AddForeignKey
ALTER TABLE "TrainingAppointment" ADD CONSTRAINT "TrainingAppointment_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_DrivingInstructorToVehicle" ADD CONSTRAINT "_DrivingInstructorToVehicle_A_fkey" FOREIGN KEY ("A") REFERENCES "DrivingInstructor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_DrivingInstructorToVehicle" ADD CONSTRAINT "_DrivingInstructorToVehicle_B_fkey" FOREIGN KEY ("B") REFERENCES "Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ClassToVehicle" ADD CONSTRAINT "_ClassToVehicle_A_fkey" FOREIGN KEY ("A") REFERENCES "Class"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ClassToVehicle" ADD CONSTRAINT "_ClassToVehicle_B_fkey" FOREIGN KEY ("B") REFERENCES "Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;
