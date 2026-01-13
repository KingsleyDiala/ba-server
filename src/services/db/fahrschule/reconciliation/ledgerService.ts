/**
 * Financial Ledger Service
 *
 * Creates immutable ledger entries with SHA-256 checksum chains
 * for tamper detection and audit trail.
 */

import crypto from "crypto";
import { Decimal } from "@prisma/client/runtime/library";
import prisma from "@/prismaClient.js";
import type { FinancialLedger } from "@prisma/client";
import {
  type PrismaTransaction,
  type CreateLedgerEntryInput,
  type EntityType,
  LedgerEntryType,
} from "./types.js";

/**
 * Calculate new balance based on entry type.
 *
 * Entry types that INCREASE balance (debt):
 * - INVOICE_ISSUED
 * - ADJUSTMENT_DEBIT
 * - REFUND_ISSUED
 * - CREDIT_DEDUCTION
 *
 * Entry types that DECREASE balance (payment/credit):
 * - PAYMENT_RECEIVED
 * - CREDIT_NOTE_APPLIED
 * - CREDIT_TOP_UP
 * - ADJUSTMENT_CREDIT
 */
function calculateNewBalance(
  currentBalance: Decimal,
  entryType: LedgerEntryType,
  amount: Decimal
): Decimal {
  switch (entryType) {
    // Increases debt/balance
    case LedgerEntryType.INVOICE_ISSUED:
    case LedgerEntryType.ADJUSTMENT_DEBIT:
    case LedgerEntryType.REFUND_ISSUED:
    case LedgerEntryType.CREDIT_DEDUCTION:
      return currentBalance.plus(amount);

    // Decreases debt/balance
    case LedgerEntryType.PAYMENT_RECEIVED:
    case LedgerEntryType.CREDIT_NOTE_APPLIED:
    case LedgerEntryType.CREDIT_TOP_UP:
    case LedgerEntryType.ADJUSTMENT_CREDIT:
      return currentBalance.minus(amount);

    // Void reversal - handled separately based on what was voided
    case LedgerEntryType.VOID_REVERSAL:
      return currentBalance;

    default:
      throw new Error(`Unknown ledger entry type: ${entryType}`);
  }
}

/**
 * Compute SHA-256 checksum for ledger entry chain.
 *
 * The checksum includes:
 * - Previous entry checksum (or "GENESIS" if first)
 * - Entity type and ID
 * - Entry type
 * - Amount
 * - Balance before/after
 * - Reference type and ID
 * - Timestamp
 */
function computeChecksum(data: {
  previousChecksum: string;
  entityType: EntityType;
  entityId: string;
  entryType: LedgerEntryType;
  amount: string;
  balanceBefore: string;
  balanceAfter: string;
  referenceType: string;
  referenceId: string;
  timestamp: string;
}): string {
  const checksumData = JSON.stringify(data);
  return crypto.createHash("sha256").update(checksumData).digest("hex");
}

/**
 * Create an immutable ledger entry with checksum chain.
 *
 * @param data - Ledger entry input
 * @param tx - Prisma transaction (required)
 * @returns Created ledger entry
 */
export async function createLedgerEntry(
  data: CreateLedgerEntryInput,
  tx: PrismaTransaction
): Promise<FinancialLedger> {
  const {
    entityType,
    entityId,
    entryType,
    amount,
    referenceType,
    referenceId,
    description,
    recordedById,
  } = data;

  // Get previous entry for this entity (for chain linking)
  const previousEntry = await tx.financialLedger.findFirst({
    where: entityType === "student" ? { student_id: entityId } : { benefactor_id: entityId },
    orderBy: { created_at: "desc" },
  });

  // Get current entity balance
  const entity =
    entityType === "student"
      ? await tx.student.findUnique({ where: { id: entityId } })
      : await tx.benefactor.findUnique({ where: { id: entityId } });

  if (!entity) {
    throw new Error(`${entityType} ${entityId} not found`);
  }

  const balanceBefore = new Decimal(entity.balance || 0);
  const balanceAfter = calculateNewBalance(balanceBefore, entryType, amount);

  // Compute checksum for tamper detection
  const timestamp = new Date().toISOString();
  const checksum = computeChecksum({
    previousChecksum: previousEntry?.checksum || "GENESIS",
    entityType,
    entityId,
    entryType,
    amount: amount.toString(),
    balanceBefore: balanceBefore.toString(),
    balanceAfter: balanceAfter.toString(),
    referenceType,
    referenceId,
    timestamp,
  });

  // Create ledger entry
  const ledgerEntry = await tx.financialLedger.create({
    data: {
      ...(entityType === "student" ? { student_id: entityId } : { benefactor_id: entityId }),
      entry_type: entryType,
      amount,
      balance_before: balanceBefore,
      balance_after: balanceAfter,
      reference_type: referenceType,
      reference_id: referenceId,
      previous_entry_id: previousEntry?.id || null,
      checksum,
      description,
      recorded_by_id: recordedById || null,
    },
  });

  return ledgerEntry;
}

/**
 * Create a void reversal entry.
 *
 * This creates an entry that reverses a previous entry (e.g., voided payment).
 */
export async function createVoidReversalEntry(
  originalEntryId: string,
  voidedReferenceId: string,
  description: string,
  recordedById: string | undefined,
  tx: PrismaTransaction
): Promise<FinancialLedger> {
  // Get original entry
  const originalEntry = await tx.financialLedger.findUnique({
    where: { id: originalEntryId },
  });

  if (!originalEntry) {
    throw new Error(`Original ledger entry ${originalEntryId} not found`);
  }

  // Determine entity type
  const entityType: EntityType = originalEntry.student_id ? "student" : "benefactor";
  const entityId = originalEntry.student_id || originalEntry.benefactor_id;

  if (!entityId) {
    throw new Error("Ledger entry has no entity reference");
  }

  // The reversal amount is the same, but we need to reverse the effect
  // If original increased balance, reversal decreases it and vice versa
  const reversalType = getReversalEntryType(originalEntry.entry_type);

  return createLedgerEntry(
    {
      entityType,
      entityId,
      entryType: reversalType,
      amount: originalEntry.amount,
      referenceType: originalEntry.reference_type,
      referenceId: voidedReferenceId,
      description: `VOID REVERSAL: ${description}`,
      recordedById,
    },
    tx
  );
}

/**
 * Get the reversal entry type for a given entry type.
 */
function getReversalEntryType(originalType: LedgerEntryType): LedgerEntryType {
  switch (originalType) {
    case LedgerEntryType.INVOICE_ISSUED:
      return LedgerEntryType.ADJUSTMENT_CREDIT; // Void invoice reduces balance
    case LedgerEntryType.PAYMENT_RECEIVED:
      return LedgerEntryType.ADJUSTMENT_DEBIT; // Void payment increases balance
    case LedgerEntryType.CREDIT_TOP_UP:
      return LedgerEntryType.ADJUSTMENT_DEBIT; // Void top-up increases balance
    case LedgerEntryType.CREDIT_DEDUCTION:
      return LedgerEntryType.ADJUSTMENT_CREDIT; // Void deduction decreases balance
    case LedgerEntryType.CREDIT_NOTE_APPLIED:
      return LedgerEntryType.ADJUSTMENT_DEBIT; // Void credit note increases balance
    case LedgerEntryType.REFUND_ISSUED:
      return LedgerEntryType.ADJUSTMENT_CREDIT; // Void refund decreases balance
    case LedgerEntryType.ADJUSTMENT_CREDIT:
      return LedgerEntryType.ADJUSTMENT_DEBIT;
    case LedgerEntryType.ADJUSTMENT_DEBIT:
      return LedgerEntryType.ADJUSTMENT_CREDIT;
    default:
      return LedgerEntryType.VOID_REVERSAL;
  }
}

/**
 * Verify ledger chain integrity for an entity.
 *
 * @returns Array of broken chain entry IDs
 */
export async function verifyLedgerChain(
  entityType: EntityType,
  entityId: string,
  tx?: PrismaTransaction
): Promise<{ valid: boolean; brokenEntryIds: string[] }> {
  const db = tx || prisma;

  // Get all ledger entries for entity in order
  const entries = await db.financialLedger.findMany({
    where: entityType === "student" ? { student_id: entityId } : { benefactor_id: entityId },
    orderBy: { created_at: "asc" },
  });

  if (entries.length === 0) {
    return { valid: true, brokenEntryIds: [] };
  }

  const brokenEntryIds: string[] = [];
  let previousChecksum = "GENESIS";

  for (const entry of entries) {
    // Verify that previous_entry_id matches
    if (entry.previous_entry_id !== null) {
      const prevEntry = entries.find(e => e.id === entry.previous_entry_id);
      if (!prevEntry || prevEntry.checksum !== previousChecksum) {
        // Chain is broken
        brokenEntryIds.push(entry.id);
      }
    }

    previousChecksum = entry.checksum;
  }

  return {
    valid: brokenEntryIds.length === 0,
    brokenEntryIds,
  };
}

/**
 * Get ledger entries for an entity.
 */
export async function getLedgerEntries(
  entityType: EntityType,
  entityId: string,
  options: {
    limit?: number;
    offset?: number;
    startDate?: Date;
    endDate?: Date;
  } = {},
  tx?: PrismaTransaction
): Promise<FinancialLedger[]> {
  const db = tx || prisma;
  const { limit = 50, offset = 0, startDate, endDate } = options;

  return db.financialLedger.findMany({
    where: {
      ...(entityType === "student" ? { student_id: entityId } : { benefactor_id: entityId }),
      ...(startDate && { created_at: { gte: startDate } }),
      ...(endDate && { created_at: { lte: endDate } }),
    },
    orderBy: { created_at: "desc" },
    take: limit,
    skip: offset,
  });
}
