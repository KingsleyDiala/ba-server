/*
  Warnings:

  - You are about to drop the column `branch_id` on the `DocumentTemplate` table. All the data in the column will be lost.

*/
-- DropIndex
DROP INDEX "DocumentTemplate_branch_id_status_idx";

-- AlterTable
ALTER TABLE "DocumentTemplate" DROP COLUMN "branch_id";
