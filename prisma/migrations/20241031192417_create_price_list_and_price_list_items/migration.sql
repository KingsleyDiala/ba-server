/*
  Warnings:

  - The primary key for the `PriceList` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - You are about to drop the column `class_id` on the `PriceList` table. All the data in the column will be lost.
  - You are about to drop the column `description` on the `PriceList` table. All the data in the column will be lost.
  - You are about to drop the column `price` on the `PriceList` table. All the data in the column will be lost.
  - The `id` column on the `PriceList` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - You are about to drop the column `price_list` on the `Student` table. All the data in the column will be lost.

*/
-- DropForeignKey
ALTER TABLE "PriceList" DROP CONSTRAINT "PriceList_class_id_fkey";

-- DropIndex
DROP INDEX "PriceList_name_key";

-- AlterTable
ALTER TABLE "PriceList" DROP CONSTRAINT "PriceList_pkey",
DROP COLUMN "class_id",
DROP COLUMN "description",
DROP COLUMN "price",
ADD COLUMN     "isStandard" BOOLEAN DEFAULT false,
DROP COLUMN "id",
ADD COLUMN     "id" SERIAL NOT NULL,
ALTER COLUMN "created_at" DROP NOT NULL,
ADD CONSTRAINT "PriceList_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "Student" DROP COLUMN "price_list",
ADD COLUMN     "price_list_id" INTEGER;

-- CreateTable
CREATE TABLE "PriceListItem" (
    "id" SERIAL NOT NULL,
    "class" VARCHAR(50) NOT NULL,
    "entry_type" VARCHAR(40) NOT NULL,
    "description" VARCHAR(200) NOT NULL,
    "main_class_price" DOUBLE PRECISION NOT NULL,
    "additional_class_price" DOUBLE PRECISION NOT NULL,
    "upgrade_price" DOUBLE PRECISION NOT NULL,
    "tax_rate" VARCHAR(10) NOT NULL,
    "status" VARCHAR(15) DEFAULT 'Aktiv',
    "archived_at" TIMESTAMP(6),
    "deleted_at" TIMESTAMP(6),
    "created_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,
    "price_list_id" INTEGER NOT NULL,

    CONSTRAINT "PriceListItem_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "Student" ADD CONSTRAINT "Student_price_list_id_fkey" FOREIGN KEY ("price_list_id") REFERENCES "PriceList"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PriceListItem" ADD CONSTRAINT "PriceListItem_price_list_id_fkey" FOREIGN KEY ("price_list_id") REFERENCES "PriceList"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
