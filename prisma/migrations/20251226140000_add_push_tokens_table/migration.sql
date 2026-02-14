-- CreateTable
CREATE TABLE "push_tokens" (
    "id" VARCHAR(36) NOT NULL,
    "account_id" TEXT NOT NULL,
    "token" VARCHAR(200) NOT NULL,
    "platform" VARCHAR(20),
    "device_id" VARCHAR(100),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL,

    CONSTRAINT "push_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "push_tokens_account_id_is_active_idx" ON "push_tokens"("account_id", "is_active");

-- CreateIndex
CREATE INDEX "push_tokens_token_idx" ON "push_tokens"("token");

-- CreateIndex
CREATE UNIQUE INDEX "push_tokens_account_id_token_key" ON "push_tokens"("account_id", "token");

-- AddForeignKey
ALTER TABLE "push_tokens" ADD CONSTRAINT "push_tokens_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
