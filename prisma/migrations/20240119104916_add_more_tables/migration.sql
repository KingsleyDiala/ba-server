/*
  Warnings:

  - You are about to drop the column `training_class` on the `Instructor` table. All the data in the column will be lost.
  - You are about to drop the column `class` on the `Student` table. All the data in the column will be lost.
  - You are about to drop the column `info` on the `Student` table. All the data in the column will be lost.
  - You are about to drop the column `instructor_id` on the `Student` table. All the data in the column will be lost.
  - You are about to drop the column `location` on the `Student` table. All the data in the column will be lost.

*/
-- DropForeignKey
ALTER TABLE "Student" DROP CONSTRAINT "Student_instructor_id_fkey";

-- AlterTable
ALTER TABLE "AuditLog" ADD COLUMN     "archived_at" TIMESTAMP;

-- AlterTable
ALTER TABLE "Instructor" DROP COLUMN "training_class",
ADD COLUMN     "archived_at" TIMESTAMP,
ADD COLUMN     "training_classes" VARCHAR(10)[];

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "archived_at" TIMESTAMP;

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "archived_at" TIMESTAMP;

-- AlterTable
ALTER TABLE "PasswordResetToken" ADD COLUMN     "archived_at" TIMESTAMP,
ALTER COLUMN "created_at" DROP NOT NULL;

-- AlterTable
ALTER TABLE "Permission" ADD COLUMN     "archived_at" TIMESTAMP;

-- AlterTable
ALTER TABLE "Role" ADD COLUMN     "archived_at" TIMESTAMP;

-- AlterTable
ALTER TABLE "RolePermission" ADD COLUMN     "archived_at" TIMESTAMP;

-- AlterTable
ALTER TABLE "Student" DROP COLUMN "class",
DROP COLUMN "info",
DROP COLUMN "instructor_id",
DROP COLUMN "location",
ADD COLUMN     "application_date" TIMESTAMP,
ADD COLUMN     "archived_at" TIMESTAMP,
ADD COLUMN     "branch" VARCHAR(25),
ADD COLUMN     "extra_personal_info" VARCHAR(100),
ADD COLUMN     "extra_training_info" VARCHAR(100),
ADD COLUMN     "eye_aid" BOOLEAN DEFAULT false,
ADD COLUMN     "place_of_birth" VARCHAR(25),
ADD COLUMN     "return_number" VARCHAR(20),
ADD COLUMN     "test_center" VARCHAR(30),
ADD COLUMN     "title" VARCHAR(20),
ALTER COLUMN "registered_at" SET DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "Theme" ADD COLUMN     "archived_at" TIMESTAMP;

-- AlterTable
ALTER TABLE "Ticket" ADD COLUMN     "archived_at" TIMESTAMP;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "archived_at" TIMESTAMP;

-- AlterTable
ALTER TABLE "UserRole" ADD COLUMN     "archived_at" TIMESTAMP;

-- CreateTable
CREATE TABLE "TrainingPayment" (
    "id" VARCHAR(50) NOT NULL,
    "subject" VARCHAR(25) NOT NULL,
    "price" DECIMAL(65,2) NOT NULL,
    "class_id" TEXT,
    "student_id" TEXT NOT NULL,
    "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP,
    "archived_at" TIMESTAMP,
    "training_appointment_id" TEXT,

    CONSTRAINT "TrainingPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrainingAppointment" (
    "id" VARCHAR(50) NOT NULL,
    "type" VARCHAR(25) NOT NULL,
    "info" VARCHAR(100),
    "date" TIMESTAMP NOT NULL,
    "minutes" VARCHAR(10),
    "time" VARCHAR(10) NOT NULL,
    "status" VARCHAR(10) NOT NULL DEFAULT 'ausstehend',
    "price" DECIMAL(65,2) NOT NULL,
    "instructor_id" TEXT,
    "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP,
    "student_id" TEXT NOT NULL,
    "archived_at" TIMESTAMP,

    CONSTRAINT "TrainingAppointment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrainingProgress" (
    "id" VARCHAR(50) NOT NULL,
    "name" VARCHAR(25) NOT NULL,
    "mandatory_hours" INTEGER NOT NULL,
    "completed_hours" INTEGER NOT NULL,
    "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP,
    "student_id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "archived_at" TIMESTAMP,

    CONSTRAINT "TrainingProgress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Tuv" (
    "id" VARCHAR(50) NOT NULL,
    "name" VARCHAR(25) NOT NULL,
    "street" VARCHAR(80) NOT NULL,
    "city" VARCHAR(30) NOT NULL,
    "postcode" VARCHAR(10) NOT NULL,
    "description" VARCHAR(100),
    "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP,
    "archived_at" TIMESTAMP,

    CONSTRAINT "Tuv_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Class" (
    "id" VARCHAR(50) NOT NULL,
    "name" VARCHAR(25) NOT NULL,
    "description" VARCHAR(100),
    "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP,
    "archived_at" TIMESTAMP,

    CONSTRAINT "Class_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PriceList" (
    "id" VARCHAR(50) NOT NULL,
    "name" VARCHAR(25) NOT NULL,
    "description" VARCHAR(100),
    "price" DECIMAL(65,2) NOT NULL,
    "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP,
    "class_id" TEXT NOT NULL,
    "archived_at" TIMESTAMP,

    CONSTRAINT "PriceList_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentPaymentMethod" (
    "id" VARCHAR(50) NOT NULL,
    "name" VARCHAR(25) NOT NULL,
    "description" VARCHAR(100),
    "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP,
    "archived_at" TIMESTAMP,

    CONSTRAINT "StudentPaymentMethod_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Benefactor" (
    "id" VARCHAR(50) NOT NULL,
    "first_name" VARCHAR(25) NOT NULL,
    "last_name" VARCHAR(25) NOT NULL,
    "company_name" VARCHAR(25),
    "address" VARCHAR(80) NOT NULL,
    "city" VARCHAR(30) NOT NULL,
    "postcode" VARCHAR(10) NOT NULL,
    "telephone" VARCHAR(20) NOT NULL,
    "email" VARCHAR(50) NOT NULL,
    "info" VARCHAR(100),
    "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP,
    "student_id" TEXT NOT NULL,
    "archived_at" TIMESTAMP,

    CONSTRAINT "Benefactor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_InstructorToStudent" (
    "A" VARCHAR(10) NOT NULL,
    "B" VARCHAR(10) NOT NULL
);

-- CreateTable
CREATE TABLE "_StudentToTuv" (
    "A" VARCHAR(10) NOT NULL,
    "B" VARCHAR(50) NOT NULL
);

-- CreateTable
CREATE TABLE "_StudentToStudentPaymentMethod" (
    "A" VARCHAR(10) NOT NULL,
    "B" VARCHAR(50) NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "Tuv_name_key" ON "Tuv"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Class_name_key" ON "Class"("name");

-- CreateIndex
CREATE UNIQUE INDEX "PriceList_name_key" ON "PriceList"("name");

-- CreateIndex
CREATE UNIQUE INDEX "StudentPaymentMethod_name_key" ON "StudentPaymentMethod"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Benefactor_email_key" ON "Benefactor"("email");

-- CreateIndex
CREATE UNIQUE INDEX "_InstructorToStudent_AB_unique" ON "_InstructorToStudent"("A", "B");

-- CreateIndex
CREATE INDEX "_InstructorToStudent_B_index" ON "_InstructorToStudent"("B");

-- CreateIndex
CREATE UNIQUE INDEX "_StudentToTuv_AB_unique" ON "_StudentToTuv"("A", "B");

-- CreateIndex
CREATE INDEX "_StudentToTuv_B_index" ON "_StudentToTuv"("B");

-- CreateIndex
CREATE UNIQUE INDEX "_StudentToStudentPaymentMethod_AB_unique" ON "_StudentToStudentPaymentMethod"("A", "B");

-- CreateIndex
CREATE INDEX "_StudentToStudentPaymentMethod_B_index" ON "_StudentToStudentPaymentMethod"("B");

-- AddForeignKey
ALTER TABLE "TrainingPayment" ADD CONSTRAINT "TrainingPayment_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingPayment" ADD CONSTRAINT "TrainingPayment_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "Class"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingPayment" ADD CONSTRAINT "TrainingPayment_training_appointment_id_fkey" FOREIGN KEY ("training_appointment_id") REFERENCES "TrainingAppointment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingAppointment" ADD CONSTRAINT "TrainingAppointment_instructor_id_fkey" FOREIGN KEY ("instructor_id") REFERENCES "Instructor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingAppointment" ADD CONSTRAINT "TrainingAppointment_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingProgress" ADD CONSTRAINT "TrainingProgress_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "Class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingProgress" ADD CONSTRAINT "TrainingProgress_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PriceList" ADD CONSTRAINT "PriceList_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "Class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Benefactor" ADD CONSTRAINT "Benefactor_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_InstructorToStudent" ADD CONSTRAINT "_InstructorToStudent_A_fkey" FOREIGN KEY ("A") REFERENCES "Instructor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_InstructorToStudent" ADD CONSTRAINT "_InstructorToStudent_B_fkey" FOREIGN KEY ("B") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_StudentToTuv" ADD CONSTRAINT "_StudentToTuv_A_fkey" FOREIGN KEY ("A") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_StudentToTuv" ADD CONSTRAINT "_StudentToTuv_B_fkey" FOREIGN KEY ("B") REFERENCES "Tuv"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_StudentToStudentPaymentMethod" ADD CONSTRAINT "_StudentToStudentPaymentMethod_A_fkey" FOREIGN KEY ("A") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_StudentToStudentPaymentMethod" ADD CONSTRAINT "_StudentToStudentPaymentMethod_B_fkey" FOREIGN KEY ("B") REFERENCES "StudentPaymentMethod"("id") ON DELETE CASCADE ON UPDATE CASCADE;
