-- AlterTable: Add German GoBD compliance fields to TrainingInvoice
ALTER TABLE "TrainingInvoice" ADD COLUMN "invoice_prefix" VARCHAR(10) NOT NULL DEFAULT 'RE',
ADD COLUMN "invoice_year" INTEGER,
ADD COLUMN "invoice_sequence" INTEGER,
ADD COLUMN "invoice_number_formatted" VARCHAR(50),
ADD COLUMN "voided_at" TIMESTAMP(6),
ADD COLUMN "void_reason" VARCHAR(500),
ADD COLUMN "original_invoice_id" TEXT,
ADD COLUMN "sent_at" TIMESTAMP(6);

-- CreateTable: GoBD-compliant audit log for invoice changes
CREATE TABLE "InvoiceAuditLog" (
    "id" TEXT NOT NULL,
    "invoice_id" TEXT NOT NULL,
    "action" VARCHAR(50) NOT NULL,
    "field_changes" JSONB,
    "performed_by" TEXT,
    "performed_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ip_address" VARCHAR(45),
    "user_agent" VARCHAR(500),

    CONSTRAINT "InvoiceAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TrainingInvoice_invoice_prefix_invoice_year_invoice_sequenc_key" ON "TrainingInvoice"("invoice_prefix", "invoice_year", "invoice_sequence");

-- CreateIndex
CREATE INDEX "InvoiceAuditLog_invoice_id_performed_at_idx" ON "InvoiceAuditLog"("invoice_id", "performed_at");

-- AddForeignKey
ALTER TABLE "TrainingInvoice" ADD CONSTRAINT "TrainingInvoice_original_invoice_id_fkey" FOREIGN KEY ("original_invoice_id") REFERENCES "TrainingInvoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoiceAuditLog" ADD CONSTRAINT "InvoiceAuditLog_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "TrainingInvoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;
