/*
  Warnings:

  - You are about to drop the column `taxRateId` on the `PriceListItem` table. All the data in the column will be lost.
  - You are about to drop the column `tax_rate` on the `PriceListItem` table. All the data in the column will be lost.
  - Added the required column `tax_rate_id` to the `PriceListItem` table without a default value. This is not possible if the table is not empty.

*/
-- DropForeignKey
ALTER TABLE "PriceListItem" DROP CONSTRAINT "PriceListItem_taxRateId_fkey";

-- AlterTable
ALTER TABLE "PriceListItem" DROP COLUMN "taxRateId",
DROP COLUMN "tax_rate",
ADD COLUMN     "tax_rate_id" INTEGER NOT NULL;

-- CreateIndex
CREATE INDEX "PriceListItem_price_list_id_idx" ON "PriceListItem"("price_list_id");

-- CreateIndex
CREATE INDEX "PriceListItem_tax_rate_id_idx" ON "PriceListItem"("tax_rate_id");

-- AddForeignKey
ALTER TABLE "PriceListItem" ADD CONSTRAINT "PriceListItem_tax_rate_id_fkey" FOREIGN KEY ("tax_rate_id") REFERENCES "TaxRate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
