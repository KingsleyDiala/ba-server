/*
  Warnings:

  - You are about to drop the column `ticket_id` on the `Order` table. All the data in the column will be lost.
  - Added the required column `total_price` to the `Order` table without a default value. This is not possible if the table is not empty.

*/
-- DropForeignKey
ALTER TABLE "Order" DROP CONSTRAINT "Order_ticket_id_fkey";

-- DropIndex
DROP INDEX "Order_ticket_id_key";

-- AlterTable
ALTER TABLE "Order" DROP COLUMN "ticket_id",
ADD COLUMN     "total_price" DECIMAL(65,2) NOT NULL;

-- AlterTable
ALTER TABLE "Student" ALTER COLUMN "email" SET DATA TYPE VARCHAR(50);

-- AlterTable
ALTER TABLE "Ticket" ADD COLUMN     "order_id" TEXT;

-- AddForeignKey
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;
