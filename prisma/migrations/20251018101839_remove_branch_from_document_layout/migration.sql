/*
  Warnings:

  - You are about to drop the column `branch_id` on the `DocumentLayoutConfiguration` table. All the data in the column will be lost.
  - You are about to drop the column `is_active` on the `DocumentLayoutConfiguration` table. All the data in the column will be lost.

*/
-- DropForeignKey
ALTER TABLE "public"."DocumentLayoutConfiguration" DROP CONSTRAINT "DocumentLayoutConfiguration_branch_id_fkey";

-- DropIndex
DROP INDEX "public"."DocumentLayoutConfiguration_branch_id_idx";

-- DropIndex
DROP INDEX "public"."DocumentLayoutConfiguration_branch_id_is_active_key";

-- DropIndex
DROP INDEX "public"."DocumentLayoutConfiguration_is_active_idx";

-- AlterTable
ALTER TABLE "public"."DocumentLayoutConfiguration" DROP COLUMN "branch_id",
DROP COLUMN "is_active";

-- CreateIndex
CREATE INDEX "DocumentLayoutConfiguration_created_at_idx" ON "public"."DocumentLayoutConfiguration"("created_at");
