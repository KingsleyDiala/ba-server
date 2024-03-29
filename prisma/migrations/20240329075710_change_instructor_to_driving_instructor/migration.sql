/*
  Warnings:

  - You are about to drop the column `course` on the `Student` table. All the data in the column will be lost.
  - You are about to drop the `Instructor` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `_InstructorToStudent` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "TrainingAppointment" DROP CONSTRAINT "TrainingAppointment_instructor_id_fkey";

-- DropForeignKey
ALTER TABLE "_InstructorToStudent" DROP CONSTRAINT "_InstructorToStudent_A_fkey";

-- DropForeignKey
ALTER TABLE "_InstructorToStudent" DROP CONSTRAINT "_InstructorToStudent_B_fkey";

-- AlterTable
ALTER TABLE "Student" DROP COLUMN "course";

-- DropTable
DROP TABLE "Instructor";

-- DropTable
DROP TABLE "_InstructorToStudent";

-- CreateTable
CREATE TABLE "DrivingInstructor" (
    "id" VARCHAR(10) NOT NULL,
    "first_name" VARCHAR(25) NOT NULL,
    "last_name" VARCHAR(25) NOT NULL,
    "middle_name" VARCHAR(25),
    "gender" VARCHAR(15) NOT NULL,
    "birthday" VARCHAR(10) NOT NULL,
    "email" VARCHAR(50) NOT NULL,
    "telephone" VARCHAR(20) NOT NULL,
    "address" VARCHAR(80),
    "city" VARCHAR(30),
    "postcode" VARCHAR(10),
    "training_classes" VARCHAR(10)[],
    "active_since" TIMESTAMP(3),
    "active_till" TIMESTAMP(3),
    "also_active_at" VARCHAR(50) NOT NULL,
    "password" VARCHAR(200),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP,
    "archived_at" TIMESTAMP,

    CONSTRAINT "DrivingInstructor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_DrivingInstructorToStudent" (
    "A" VARCHAR(10) NOT NULL,
    "B" VARCHAR(10) NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "DrivingInstructor_email_key" ON "DrivingInstructor"("email");

-- CreateIndex
CREATE UNIQUE INDEX "_DrivingInstructorToStudent_AB_unique" ON "_DrivingInstructorToStudent"("A", "B");

-- CreateIndex
CREATE INDEX "_DrivingInstructorToStudent_B_index" ON "_DrivingInstructorToStudent"("B");

-- AddForeignKey
ALTER TABLE "TrainingAppointment" ADD CONSTRAINT "TrainingAppointment_instructor_id_fkey" FOREIGN KEY ("instructor_id") REFERENCES "DrivingInstructor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_DrivingInstructorToStudent" ADD CONSTRAINT "_DrivingInstructorToStudent_A_fkey" FOREIGN KEY ("A") REFERENCES "DrivingInstructor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_DrivingInstructorToStudent" ADD CONSTRAINT "_DrivingInstructorToStudent_B_fkey" FOREIGN KEY ("B") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;
