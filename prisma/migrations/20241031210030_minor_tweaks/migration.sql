/*
  Warnings:

  - You are about to drop the column `isStandard` on the `PriceList` table. All the data in the column will be lost.
  - You are about to alter the column `class` on the `PriceListItem` table. The data in that column could be lost. The data in that column will be cast from `VarChar(50)` to `VarChar(20)`.

*/
-- AlterTable
ALTER TABLE "PriceList" DROP COLUMN "isStandard",
ADD COLUMN     "is_standard" BOOLEAN DEFAULT false;

-- AlterTable
ALTER TABLE "PriceListItem" ALTER COLUMN "class" SET DATA TYPE VARCHAR(20);
