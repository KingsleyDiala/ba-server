-- Add account lockout fields for security
ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "failed_login_attempts" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "lockout_until" TIMESTAMP(6);
ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "last_failed_login_at" TIMESTAMP(6);
ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "lockout_count" INTEGER NOT NULL DEFAULT 0;

-- Add security tracking fields to login_logs
ALTER TABLE "login_logs" ADD COLUMN IF NOT EXISTS "login_status" VARCHAR(30);
ALTER TABLE "login_logs" ADD COLUMN IF NOT EXISTS "failure_reason" VARCHAR(100);
ALTER TABLE "login_logs" ADD COLUMN IF NOT EXISTS "is_new_device" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "login_logs" ADD COLUMN IF NOT EXISTS "is_new_location" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "login_logs" ADD COLUMN IF NOT EXISTS "device_id" VARCHAR(255);

-- Add indexes for efficient querying
CREATE INDEX IF NOT EXISTS "login_logs_account_id_login_status_idx" ON "login_logs"("account_id", "login_status");
CREATE INDEX IF NOT EXISTS "login_logs_ip_address_login_at_idx" ON "login_logs"("ip_address", "login_at");

-- Add SECURITY_ALERT to NotificationType enum
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'SECURITY_ALERT';
