/*
  Warnings:

  - You are about to drop the `Oder` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "Invoice" DROP CONSTRAINT "Invoice_order_id_fkey";

-- DropForeignKey
ALTER TABLE "Oder" DROP CONSTRAINT "Oder_student_id_fkey";

-- DropForeignKey
ALTER TABLE "Oder" DROP CONSTRAINT "Oder_ticket_id_fkey";

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "created_by" BIGINT,
ADD COLUMN     "updated_at" TIMESTAMP(3),
ADD COLUMN     "updated_by" BIGINT;

-- AlterTable
ALTER TABLE "Student" ADD COLUMN     "created_by" BIGINT,
ADD COLUMN     "updated_at" TIMESTAMP(3),
ADD COLUMN     "updated_by" BIGINT;

-- AlterTable
ALTER TABLE "Ticket" ADD COLUMN     "created_by" BIGINT,
ADD COLUMN     "updated_at" TIMESTAMP(3),
ADD COLUMN     "updated_by" BIGINT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "created_by" BIGINT,
ADD COLUMN     "updated_at" TIMESTAMP(3),
ADD COLUMN     "updated_by" BIGINT;

-- DropTable
DROP TABLE "Oder";

-- CreateTable
CREATE TABLE "Order" (
    "id" BIGINT NOT NULL,
    "student_id" BIGINT NOT NULL,
    "ticket_id" BIGINT NOT NULL,
    "created_by" BIGINT,
    "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" BIGINT,
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "Order_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Order_ticket_id_key" ON "Order"("ticket_id");

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "Ticket"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
