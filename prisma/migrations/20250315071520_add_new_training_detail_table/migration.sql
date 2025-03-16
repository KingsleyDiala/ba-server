/*
  Warnings:

  - Added the required column `updated_at` to the `TrainingProgress` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "TrainingProgress" ADD COLUMN     "updated_at" TIMESTAMP(3) NOT NULL;

-- CreateTable
CREATE TABLE "TrainingDetails" (
    "id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "type" VARCHAR(25) NOT NULL,
    "mandatory_hours" INTEGER NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(6),
    "updated_at" TIMESTAMP(3) NOT NULL,
    "archived_at" TIMESTAMP(6),

    CONSTRAINT "TrainingDetails_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "TrainingDetails" ADD CONSTRAINT "TrainingDetails_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "Class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
