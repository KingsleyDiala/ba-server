/*
  Warnings:

  - You are about to drop the column `role` on the `User` table. All the data in the column will be lost.
  - Added the required column `instructor_id` to the `Student` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "Student" ADD COLUMN     "instructor_id" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "User" DROP COLUMN "role";

-- CreateTable
CREATE TABLE "Instructor" (
    "id" VARCHAR(10) NOT NULL,
    "first_name" VARCHAR(25) NOT NULL,
    "last_name" VARCHAR(25) NOT NULL,
    "middle_name" VARCHAR(25) NOT NULL,
    "gender" VARCHAR(10) NOT NULL,
    "birthday" VARCHAR(10) NOT NULL,
    "email" VARCHAR(40) NOT NULL,
    "telephone" VARCHAR(20) NOT NULL,
    "address" VARCHAR(80) NOT NULL,
    "city" VARCHAR(30) NOT NULL,
    "postcode" VARCHAR(10) NOT NULL,
    "training_class" VARCHAR(10)[],
    "active_since" TIMESTAMP(3),
    "active_till" TIMESTAMP(3),
    "also_active_at" VARCHAR(50) NOT NULL,
    "password" VARCHAR(200),

    CONSTRAINT "Instructor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Role" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(15) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "created_by" TEXT NOT NULL,

    CONSTRAINT "Role_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Instructor_email_key" ON "Instructor"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Role_created_by_key" ON "Role"("created_by");

-- AddForeignKey
ALTER TABLE "Student" ADD CONSTRAINT "Student_instructor_id_fkey" FOREIGN KEY ("instructor_id") REFERENCES "Instructor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Role" ADD CONSTRAINT "Role_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
