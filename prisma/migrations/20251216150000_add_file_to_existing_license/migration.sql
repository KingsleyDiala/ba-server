-- AlterTable: Add optional file_id to student_existing_licenses for proof document upload
ALTER TABLE "student_existing_licenses" ADD COLUMN "file_id" TEXT;

-- AddForeignKey
ALTER TABLE "student_existing_licenses" ADD CONSTRAINT "student_existing_licenses_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "File"("id") ON DELETE SET NULL ON UPDATE CASCADE;
