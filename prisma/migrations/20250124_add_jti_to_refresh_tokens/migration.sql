-- Add jti column to refresh_tokens table for individual token revocation
-- This migration adds the JWT ID (jti) column which enables:
-- 1. Individual token revocation without revoking the entire token family
-- 2. Better audit trail for token usage
-- 3. Token blacklisting capabilities

-- Add the jti column (nullable for backwards compatibility with existing tokens)
ALTER TABLE "refresh_tokens" ADD COLUMN "jti" VARCHAR(100);

-- Create an index on jti for efficient token revocation lookups
CREATE INDEX "refresh_tokens_jti_idx" ON "refresh_tokens"("jti");

-- Note: Existing tokens will have NULL jti values
-- New tokens will have jti values populated automatically
