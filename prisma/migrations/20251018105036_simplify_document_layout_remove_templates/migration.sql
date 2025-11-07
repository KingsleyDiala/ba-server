/*
  Warnings:

  - You are about to drop the column `footer_template` on the `DocumentLayoutConfiguration` table. All the data in the column will be lost.
  - You are about to drop the column `header_template` on the `DocumentLayoutConfiguration` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "public"."DocumentLayoutConfiguration" DROP COLUMN "footer_template",
DROP COLUMN "header_template";
