-- CreateEnum
CREATE TYPE "public"."LogoType" AS ENUM ('SQUARE', 'HORIZONTAL', 'VERTICAL');

-- CreateEnum
CREATE TYPE "public"."LogoPosition" AS ENUM ('TOP_LEFT', 'TOP_CENTER', 'TOP_RIGHT', 'HEADER_LEFT', 'HEADER_CENTER', 'HEADER_RIGHT');

-- CreateTable
CREATE TABLE "public"."DocumentLayoutConfiguration" (
    "id" VARCHAR(36) NOT NULL,
    "branch_id" TEXT NOT NULL,
    "logo_file_id" TEXT,
    "logo_type" "public"."LogoType" DEFAULT 'SQUARE',
    "logo_position" "public"."LogoPosition" NOT NULL DEFAULT 'TOP_LEFT',
    "header_template" TEXT,
    "footer_template" TEXT,
    "page_margins" JSONB NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3),
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "DocumentLayoutConfiguration_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DocumentLayoutConfiguration_branch_id_idx" ON "public"."DocumentLayoutConfiguration"("branch_id");

-- CreateIndex
CREATE INDEX "DocumentLayoutConfiguration_is_active_idx" ON "public"."DocumentLayoutConfiguration"("is_active");

-- CreateIndex
CREATE UNIQUE INDEX "DocumentLayoutConfiguration_branch_id_is_active_key" ON "public"."DocumentLayoutConfiguration"("branch_id", "is_active");

-- AddForeignKey
ALTER TABLE "public"."DocumentLayoutConfiguration" ADD CONSTRAINT "DocumentLayoutConfiguration_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "public"."Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."DocumentLayoutConfiguration" ADD CONSTRAINT "DocumentLayoutConfiguration_logo_file_id_fkey" FOREIGN KEY ("logo_file_id") REFERENCES "public"."File"("id") ON DELETE SET NULL ON UPDATE CASCADE;
