/*
  Warnings:

  - You are about to drop the `new_audit_logs` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `new_device_sessions` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `new_login_logs` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `new_sessions` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "public"."new_audit_logs" DROP CONSTRAINT "new_audit_logs_account_id_fkey";

-- DropForeignKey
ALTER TABLE "public"."new_device_sessions" DROP CONSTRAINT "new_device_sessions_account_id_fkey";

-- DropForeignKey
ALTER TABLE "public"."new_login_logs" DROP CONSTRAINT "new_login_logs_account_id_fkey";

-- DropForeignKey
ALTER TABLE "public"."new_sessions" DROP CONSTRAINT "new_sessions_account_id_fkey";

-- DropTable
DROP TABLE "public"."new_audit_logs";

-- DropTable
DROP TABLE "public"."new_device_sessions";

-- DropTable
DROP TABLE "public"."new_login_logs";

-- DropTable
DROP TABLE "public"."new_sessions";
