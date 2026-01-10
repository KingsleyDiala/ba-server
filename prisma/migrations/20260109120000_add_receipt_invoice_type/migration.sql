-- Add RECEIPT to InvoiceType enum for Quittung (payment receipts)
ALTER TYPE "InvoiceType" ADD VALUE IF NOT EXISTS 'RECEIPT';
