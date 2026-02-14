-- AlterTable
ALTER TABLE "public"."DocumentLayoutConfiguration" ADD COLUMN     "signature_file_id" TEXT;

-- AddForeignKey
ALTER TABLE "public"."DocumentLayoutConfiguration" ADD CONSTRAINT "DocumentLayoutConfiguration_signature_file_id_fkey" FOREIGN KEY ("signature_file_id") REFERENCES "public"."File"("id") ON DELETE SET NULL ON UPDATE CASCADE;
