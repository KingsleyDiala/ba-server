/*
  Warnings:

  - You are about to drop the column `file_path` on the `Image` table. All the data in the column will be lost.
  - Added the required column `url` to the `Image` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "Image" DROP COLUMN "file_path",
ADD COLUMN     "url" VARCHAR(200) NOT NULL;

-- AddForeignKey
ALTER TABLE "DrivingInstructor" ADD CONSTRAINT "DrivingInstructor_image_id_fkey" FOREIGN KEY ("image_id") REFERENCES "Image"("id") ON DELETE SET NULL ON UPDATE CASCADE;
