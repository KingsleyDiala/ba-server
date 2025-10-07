/*
  Warnings:

  - Changed the type of `template_content` on the `DocumentTemplate` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `template_content` on the `DocumentTemplateVersion` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.

*/
-- AlterTable
ALTER TABLE "DocumentTemplate" DROP COLUMN "template_content",
ADD COLUMN     "template_content" JSONB NOT NULL;

-- AlterTable
ALTER TABLE "DocumentTemplateVersion" DROP COLUMN "template_content",
ADD COLUMN     "template_content" JSONB NOT NULL;
