/*
  Warnings:

  - You are about to drop the column `entry_type` on the `PriceListItem` table. All the data in the column will be lost.
  - Added the required column `entry_type_id` to the `PriceListItem` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "PriceListItem" DROP COLUMN "entry_type",
ADD COLUMN     "entry_type_id" INTEGER NOT NULL;

-- CreateTable
CREATE TABLE "PriceListEntryType" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "description" VARCHAR(255),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "archived_at" TIMESTAMP(6),
    "deleted_at" TIMESTAMP(6),

    CONSTRAINT "PriceListEntryType_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PriceListEntryType_name_key" ON "PriceListEntryType"("name");

-- CreateIndex
CREATE INDEX "PriceListItem_entry_type_id_idx" ON "PriceListItem"("entry_type_id");

-- AddForeignKey
ALTER TABLE "PriceListItem" ADD CONSTRAINT "PriceListItem_entry_type_id_fkey" FOREIGN KEY ("entry_type_id") REFERENCES "PriceListEntryType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
