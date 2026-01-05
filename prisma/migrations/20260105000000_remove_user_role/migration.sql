-- DropForeignKey
ALTER TABLE "public"."UserRole" DROP CONSTRAINT IF EXISTS "UserRole_role_id_fkey";

-- DropForeignKey
ALTER TABLE "public"."UserRole" DROP CONSTRAINT IF EXISTS "UserRole_user_id_fkey";

-- DropTable
DROP TABLE IF EXISTS "public"."UserRole";
