/*
  Warnings:

  - Changed the type of `seats_available` on the `TestPlanner` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Added the required column `seats_booked` to the `TestPlanner` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "TestPlanner" DROP COLUMN "seats_available",
ADD COLUMN     "seats_available" INTEGER NOT NULL,
DROP COLUMN "seats_booked",
ADD COLUMN     "seats_booked" INTEGER NOT NULL;
