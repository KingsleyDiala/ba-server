/*
  Warnings:

  - A unique constraint covering the columns `[order_number]` on the table `Order` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `order_date` to the `Order` table without a default value. This is not possible if the table is not empty.
  - Added the required column `order_number` to the `Order` table without a default value. This is not possible if the table is not empty.
  - Added the required column `payment_info` to the `Order` table without a default value. This is not possible if the table is not empty.
  - Added the required column `shipping_info` to the `Order` table without a default value. This is not possible if the table is not empty.
  - Added the required column `status` to the `Order` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "deleted_at" TIMESTAMP,
ADD COLUMN     "order_date" TIMESTAMP NOT NULL,
ADD COLUMN     "order_number" VARCHAR(10) NOT NULL,
ADD COLUMN     "payment_info" VARCHAR(100) NOT NULL,
ADD COLUMN     "shipping_info" VARCHAR(100) NOT NULL,
ADD COLUMN     "status" BOOLEAN NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "Order_order_number_key" ON "Order"("order_number");
