/*
  Warnings:

  - You are about to drop the column `end` on the `TrainingAppointment` table. All the data in the column will be lost.
  - You are about to drop the column `start` on the `TrainingAppointment` table. All the data in the column will be lost.
  - Made the column `seats_booked` on table `TestPlanner` required. This step will fail if there are existing NULL values in that column.
  - Added the required column `end_time` to the `TrainingAppointment` table without a default value. This is not possible if the table is not empty.
  - Added the required column `start_time` to the `TrainingAppointment` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "TestPlanner" ALTER COLUMN "seats_booked" SET NOT NULL,
ALTER COLUMN "seats_booked" SET DEFAULT 0;

-- AlterTable
ALTER TABLE "TrainingAppointment" DROP COLUMN "end",
DROP COLUMN "start",
ADD COLUMN     "end_time" TIMESTAMP(6) NOT NULL,
ADD COLUMN     "start_time" TIMESTAMP(6) NOT NULL;
