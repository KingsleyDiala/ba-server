/*
  Warnings:

  - A unique constraint covering the columns `[app_url]` on the table `Image` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[url]` on the table `Image` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "Image" ADD COLUMN     "app_url" VARCHAR(255),
ALTER COLUMN "file_name" SET DATA TYPE VARCHAR(255),
ALTER COLUMN "file_type" SET DATA TYPE VARCHAR(55),
ALTER COLUMN "url" SET DATA TYPE VARCHAR(255);

-- CreateIndex
CREATE UNIQUE INDEX "Image_app_url_key" ON "Image"("app_url");

-- CreateIndex
CREATE UNIQUE INDEX "Image_url_key" ON "Image"("url");
