/*
  Warnings:

  - You are about to drop the column `signature` on the `LessonAttendance` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "public"."LessonAttendance" DROP COLUMN "signature",
ADD COLUMN     "signature_id" TEXT;

-- AddForeignKey
ALTER TABLE "public"."LessonAttendance" ADD CONSTRAINT "LessonAttendance_signature_id_fkey" FOREIGN KEY ("signature_id") REFERENCES "public"."File"("id") ON DELETE SET NULL ON UPDATE CASCADE;
