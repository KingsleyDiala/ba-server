-- AlterTable
ALTER TABLE "Student" ADD COLUMN     "image_id" TEXT;

-- CreateTable
CREATE TABLE "Image" (
    "id" VARCHAR(50) NOT NULL,
    "file_name" VARCHAR(25) NOT NULL,
    "file_type" VARCHAR(25) NOT NULL,
    "file_size" INTEGER NOT NULL,
    "file_path" VARCHAR(100) NOT NULL,
    "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP,
    "archived_at" TIMESTAMP,

    CONSTRAINT "Image_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "Student" ADD CONSTRAINT "Student_image_id_fkey" FOREIGN KEY ("image_id") REFERENCES "Image"("id") ON DELETE SET NULL ON UPDATE CASCADE;
