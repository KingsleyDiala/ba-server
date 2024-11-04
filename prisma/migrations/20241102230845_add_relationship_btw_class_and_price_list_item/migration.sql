/*
  Warnings:

  - You are about to drop the column `class` on the `PriceListItem` table. All the data in the column will be lost.
  - Added the required column `class_id` to the `PriceListItem` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "PriceListItem" DROP COLUMN "class",
ADD COLUMN     "class_id" TEXT NOT NULL;

-- AddForeignKey
ALTER TABLE "PriceListItem" ADD CONSTRAINT "PriceListItem_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "Class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
