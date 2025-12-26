-- Add push token fields to Account table
ALTER TABLE "accounts" ADD COLUMN "push_token" VARCHAR(200);
ALTER TABLE "accounts" ADD COLUMN "push_token_platform" VARCHAR(20);
ALTER TABLE "accounts" ADD COLUMN "push_token_updated_at" TIMESTAMP(6);
