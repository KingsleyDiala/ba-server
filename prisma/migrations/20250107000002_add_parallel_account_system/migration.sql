/*
  Warnings:

  - The following migration creates new parallel tables for Account-based authentication system

*/

-- Update accounts table with polymorphic authentication fields
ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "entity_type" "EntityType" NOT NULL DEFAULT 'USER';
ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "entity_id" TEXT NOT NULL DEFAULT 'unknown';
ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "email_verified_at" TIMESTAMP(6);
ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "last_login_at" TIMESTAMP(6);
ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "temporary_password" VARCHAR(200);
ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "password_reset_token" VARCHAR(500);
ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "password_reset_expires" TIMESTAMP(6);

-- Create new parallel authentication tables

-- New Sessions table (Account-based)
CREATE TABLE IF NOT EXISTS "new_sessions" (
    "id" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "token" VARCHAR(500) NOT NULL,
    "expires_at" TIMESTAMP(6) NOT NULL,
    "device_id" VARCHAR(255),
    "ip_address" VARCHAR(45),
    "user_agent" VARCHAR(500),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "new_sessions_pkey" PRIMARY KEY ("id")
);

-- New Device Sessions table (Account-based)
CREATE TABLE IF NOT EXISTS "new_device_sessions" (
    "id" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "device_id" TEXT NOT NULL,
    "device" TEXT,
    "browser" TEXT,
    "os" TEXT,
    "city" TEXT,
    "country" TEXT,
    "last_login_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "new_device_sessions_pkey" PRIMARY KEY ("id")
);

-- New Login Logs table (Account-based)
CREATE TABLE IF NOT EXISTS "new_login_logs" (
    "id" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "ip_address" TEXT NOT NULL,
    "device" TEXT,
    "browser" TEXT,
    "os" TEXT,
    "city" TEXT,
    "country" TEXT,
    "login_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "new_login_logs_pkey" PRIMARY KEY ("id")
);

-- New Audit Logs table (Account-based)
CREATE TABLE IF NOT EXISTS "new_audit_logs" (
    "id" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "action" VARCHAR(100) NOT NULL,
    "entity" VARCHAR(100),
    "entity_id" TEXT,
    "old_values" JSONB,
    "new_values" JSONB,
    "ip_address" VARCHAR(45),
    "user_agent" VARCHAR(500),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "new_audit_logs_pkey" PRIMARY KEY ("id")
);

-- Create unique constraints
CREATE UNIQUE INDEX IF NOT EXISTS "new_sessions_token_key" ON "new_sessions"("token");
CREATE UNIQUE INDEX IF NOT EXISTS "new_device_sessions_account_id_device_id_key" ON "new_device_sessions"("account_id", "device_id");

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS "new_sessions_account_id_expires_at_idx" ON "new_sessions"("account_id", "expires_at");
CREATE INDEX IF NOT EXISTS "new_device_sessions_account_id_last_login_at_idx" ON "new_device_sessions"("account_id", "last_login_at");
CREATE INDEX IF NOT EXISTS "new_login_logs_account_id_login_at_idx" ON "new_login_logs"("account_id", "login_at");
CREATE INDEX IF NOT EXISTS "new_audit_logs_account_id_created_at_idx" ON "new_audit_logs"("account_id", "created_at");
CREATE INDEX IF NOT EXISTS "new_audit_logs_entity_entity_id_idx" ON "new_audit_logs"("entity", "entity_id");

-- Create foreign key constraints
ALTER TABLE "new_sessions" ADD CONSTRAINT IF NOT EXISTS "new_sessions_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "new_device_sessions" ADD CONSTRAINT IF NOT EXISTS "new_device_sessions_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "new_login_logs" ADD CONSTRAINT IF NOT EXISTS "new_login_logs_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "new_audit_logs" ADD CONSTRAINT IF NOT EXISTS "new_audit_logs_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Create indexes on accounts table for polymorphic queries
CREATE UNIQUE INDEX IF NOT EXISTS "accounts_entity_type_entity_id_key" ON "accounts"("entity_type", "entity_id");
CREATE INDEX IF NOT EXISTS "accounts_email_is_active_idx" ON "accounts"("email", "is_active");
