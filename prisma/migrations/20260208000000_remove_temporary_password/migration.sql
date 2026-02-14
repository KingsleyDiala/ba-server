-- AlterTable: Remove temporary_password from users
ALTER TABLE "users" DROP COLUMN IF EXISTS "temporary_password";

-- AlterTable: Remove temporary_password from accounts
ALTER TABLE "accounts" DROP COLUMN IF EXISTS "temporary_password";
