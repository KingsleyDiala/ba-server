/**
 * Financial Ledger Migration Script
 *
 * Migrates all historical financial data into the FinancialLedger system:
 * - Invoices → INVOICE_ISSUED entries
 * - PaymentRecords → PAYMENT_RECEIVED entries
 * - CreditTransactions → TOP_UP, DEDUCTION, ADJUSTMENT, REFUND entries
 *
 * Run with: pnpm build && node dist/scripts/migrate-to-financial-ledger.js
 *
 * This script should be run ONCE to backfill ledger entries for existing data.
 * After running, the UI can switch to displaying FinancialLedger instead of
 * CreditTransaction for payment history.
 */

import {
  PrismaClient,
  LedgerEntryType,
  LedgerReferenceType,
  CreditTransactionType,
} from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";
import crypto from "crypto";

const prisma = new PrismaClient();

// =============================================================================
// Types
// =============================================================================

interface FinancialEvent {
  date: Date;
  type: "invoice" | "payment" | "credit_transaction";
  entryType: LedgerEntryType;
  referenceType: LedgerReferenceType;
  referenceId: string;
  amount: Decimal;
  description: string;
  entityType: "student" | "benefactor";
  entityId: string;
}

interface MigrationStats {
  studentsProcessed: number;
  benefactorsProcessed: number;
  ledgerEntriesCreated: number;
  invoiceEntries: number;
  paymentEntries: number;
  creditTransactionEntries: number;
  errors: number;
  skipped: number;
}

// =============================================================================
// Helper Functions
// =============================================================================

function computeChecksum(data: {
  previousChecksum: string;
  entityType: string;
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

function calculateNewBalance(
  currentBalance: Decimal,
  entryType: LedgerEntryType,
  amount: Decimal
): Decimal {
  switch (entryType) {
    case LedgerEntryType.INVOICE_ISSUED:
    case LedgerEntryType.ADJUSTMENT_DEBIT:
    case LedgerEntryType.REFUND_ISSUED:
    case LedgerEntryType.CREDIT_DEDUCTION:
      return currentBalance.plus(amount);

    case LedgerEntryType.PAYMENT_RECEIVED:
    case LedgerEntryType.CREDIT_NOTE_APPLIED:
    case LedgerEntryType.CREDIT_TOP_UP:
    case LedgerEntryType.ADJUSTMENT_CREDIT:
      return currentBalance.minus(amount);

    case LedgerEntryType.VOID_REVERSAL:
      return currentBalance;

    default:
      return currentBalance;
  }
}

function mapCreditTransactionType(type: CreditTransactionType): LedgerEntryType {
  switch (type) {
    case CreditTransactionType.TOP_UP:
      return LedgerEntryType.CREDIT_TOP_UP;
    case CreditTransactionType.DEDUCTION:
      return LedgerEntryType.CREDIT_DEDUCTION;
    case CreditTransactionType.ADJUSTMENT:
      return LedgerEntryType.ADJUSTMENT_CREDIT; // Positive adjustments
    case CreditTransactionType.REFUND:
      return LedgerEntryType.REFUND_ISSUED;
    default:
      return LedgerEntryType.ADJUSTMENT_CREDIT;
  }
}

// =============================================================================
// Data Collection Functions
// =============================================================================

async function collectStudentEvents(studentId: string): Promise<FinancialEvent[]> {
  const events: FinancialEvent[] = [];

  // 1. Get all invoices for this student
  const invoices = await prisma.trainingInvoice.findMany({
    where: {
      student_id: studentId,
      benefactor_id: null, // Only direct student invoices
      status: { notIn: ["VOID", "DRAFT"] },
      deleted_at: null,
    },
    orderBy: { created_at: "asc" },
  });

  for (const invoice of invoices) {
    const amount = invoice.total_amount ? new Decimal(invoice.total_amount) : new Decimal(0);
    if (amount.isZero()) {
      continue;
    }

    events.push({
      date: invoice.created_at,
      type: "invoice",
      entryType: LedgerEntryType.INVOICE_ISSUED,
      referenceType: LedgerReferenceType.INVOICE,
      referenceId: invoice.id,
      amount,
      description: `Rechnung erstellt: ${invoice.invoice_number_formatted || invoice.id}`,
      entityType: "student",
      entityId: studentId,
    });
  }

  // 2. Get all payment records for this student
  const payments = await prisma.paymentRecord.findMany({
    where: {
      student_id: studentId,
      status: "COMPLETED",
    },
    orderBy: { created_at: "asc" },
  });

  for (const payment of payments) {
    const amount = payment.total_amount ? new Decimal(payment.total_amount) : new Decimal(0);
    if (amount.isZero()) {
      continue;
    }

    events.push({
      date: payment.created_at,
      type: "payment",
      entryType: LedgerEntryType.PAYMENT_RECEIVED,
      referenceType: LedgerReferenceType.PAYMENT_RECORD,
      referenceId: payment.id,
      amount,
      description: `Zahlung erhalten: ${payment.payment_number}`,
      entityType: "student",
      entityId: studentId,
    });
  }

  // 3. Get all credit transactions for this student
  const creditTransactions = await prisma.creditTransaction.findMany({
    where: {
      student_id: studentId,
      deleted_at: null,
    },
    orderBy: { created_at: "asc" },
  });

  for (const ct of creditTransactions) {
    // Skip if amount is null or 0
    if (!ct.amount) {
      continue;
    }
    const ctAmount = new Decimal(ct.amount);
    if (ctAmount.isZero()) {
      continue;
    }

    const entryType = mapCreditTransactionType(ct.type);
    const amount = ctAmount.abs(); // Always positive in ledger

    events.push({
      date: ct.created_at,
      type: "credit_transaction",
      entryType,
      referenceType: LedgerReferenceType.CREDIT_TRANSACTION,
      referenceId: ct.id,
      amount,
      description: ct.description || `Guthabenbuchung: ${ct.type}`,
      entityType: "student",
      entityId: studentId,
    });
  }

  // Sort all events by date
  events.sort((a, b) => a.date.getTime() - b.date.getTime());

  return events;
}

async function collectBenefactorEvents(benefactorId: string): Promise<FinancialEvent[]> {
  const events: FinancialEvent[] = [];

  // 1. Get all invoices for this benefactor
  const invoices = await prisma.trainingInvoice.findMany({
    where: {
      benefactor_id: benefactorId,
      status: { notIn: ["VOID", "DRAFT"] },
      deleted_at: null,
    },
    orderBy: { created_at: "asc" },
  });

  for (const invoice of invoices) {
    const amount = invoice.total_amount ? new Decimal(invoice.total_amount) : new Decimal(0);
    if (amount.isZero()) {
      continue;
    }

    events.push({
      date: invoice.created_at,
      type: "invoice",
      entryType: LedgerEntryType.INVOICE_ISSUED,
      referenceType: LedgerReferenceType.INVOICE,
      referenceId: invoice.id,
      amount,
      description: `Rechnung erstellt: ${invoice.invoice_number_formatted || invoice.id}`,
      entityType: "benefactor",
      entityId: benefactorId,
    });
  }

  // 2. Get all payment records for this benefactor
  const payments = await prisma.paymentRecord.findMany({
    where: {
      benefactor_id: benefactorId,
      status: "COMPLETED",
    },
    orderBy: { created_at: "asc" },
  });

  for (const payment of payments) {
    const amount = payment.total_amount ? new Decimal(payment.total_amount) : new Decimal(0);
    if (amount.isZero()) {
      continue;
    }

    events.push({
      date: payment.created_at,
      type: "payment",
      entryType: LedgerEntryType.PAYMENT_RECEIVED,
      referenceType: LedgerReferenceType.PAYMENT_RECORD,
      referenceId: payment.id,
      amount,
      description: `Zahlung erhalten: ${payment.payment_number}`,
      entityType: "benefactor",
      entityId: benefactorId,
    });
  }

  // 3. Get all credit transactions for this benefactor
  const creditTransactions = await prisma.creditTransaction.findMany({
    where: {
      benefactor_id: benefactorId,
      deleted_at: null,
    },
    orderBy: { created_at: "asc" },
  });

  for (const ct of creditTransactions) {
    if (!ct.amount) {
      continue;
    }
    const ctAmount = new Decimal(ct.amount);
    if (ctAmount.isZero()) {
      continue;
    }

    const entryType = mapCreditTransactionType(ct.type);
    const amount = ctAmount.abs();

    events.push({
      date: ct.created_at,
      type: "credit_transaction",
      entryType,
      referenceType: LedgerReferenceType.CREDIT_TRANSACTION,
      referenceId: ct.id,
      amount,
      description: ct.description || `Guthabenbuchung: ${ct.type}`,
      entityType: "benefactor",
      entityId: benefactorId,
    });
  }

  events.sort((a, b) => a.date.getTime() - b.date.getTime());

  return events;
}

// =============================================================================
// Ledger Entry Creation
// =============================================================================

async function createLedgerEntriesForEntity(
  entityType: "student" | "benefactor",
  entityId: string,
  events: FinancialEvent[],
  stats: MigrationStats
): Promise<void> {
  if (events.length === 0) {
    return;
  }

  // Check for existing ledger entries
  const existingCount = await prisma.financialLedger.count({
    where: entityType === "student" ? { student_id: entityId } : { benefactor_id: entityId },
  });

  if (existingCount > 0) {
    console.log(
      `    ⏭️  Skipping ${entityType} ${entityId} - already has ${existingCount} ledger entries`
    );
    stats.skipped++;
    return;
  }

  let currentBalance = new Decimal(0);
  let previousChecksum = "GENESIS";
  let previousEntryId: string | null = null;

  for (const event of events) {
    const balanceBefore = currentBalance;
    const balanceAfter = calculateNewBalance(currentBalance, event.entryType, event.amount);

    const checksum = computeChecksum({
      previousChecksum,
      entityType: event.entityType,
      entityId: event.entityId,
      entryType: event.entryType,
      amount: event.amount.toString(),
      balanceBefore: balanceBefore.toString(),
      balanceAfter: balanceAfter.toString(),
      referenceType: event.referenceType,
      referenceId: event.referenceId,
      timestamp: event.date.toISOString(),
    });

    try {
      const entry = await prisma.financialLedger.create({
        data: {
          student_id: entityType === "student" ? entityId : null,
          benefactor_id: entityType === "benefactor" ? entityId : null,
          entry_type: event.entryType,
          amount: event.amount,
          balance_before: balanceBefore,
          balance_after: balanceAfter,
          reference_type: event.referenceType,
          reference_id: event.referenceId,
          previous_entry_id: previousEntryId,
          checksum,
          description: event.description,
          created_at: event.date, // Preserve original timestamp
        },
      });

      currentBalance = balanceAfter;
      previousChecksum = checksum;
      previousEntryId = entry.id;

      stats.ledgerEntriesCreated++;

      if (event.type === "invoice") {
        stats.invoiceEntries++;
      } else if (event.type === "payment") {
        stats.paymentEntries++;
      } else if (event.type === "credit_transaction") {
        stats.creditTransactionEntries++;
      }
    } catch (error) {
      console.error(`    ❌ Failed to create ledger entry for ${event.referenceId}:`, error);
      stats.errors++;
    }
  }
}

// =============================================================================
// Main Migration Function
// =============================================================================

async function runMigration() {
  console.log("\n========================================================");
  console.log("       FINANCIAL LEDGER MIGRATION                        ");
  console.log("========================================================\n");
  console.log(`Started at: ${new Date().toISOString()}\n`);

  const startTime = Date.now();
  const stats: MigrationStats = {
    studentsProcessed: 0,
    benefactorsProcessed: 0,
    ledgerEntriesCreated: 0,
    invoiceEntries: 0,
    paymentEntries: 0,
    creditTransactionEntries: 0,
    errors: 0,
    skipped: 0,
  };

  try {
    // =======================================================================
    // PHASE 1: MIGRATE STUDENT DATA
    // =======================================================================
    console.log("PHASE 1: Migrating Student Financial Data");
    console.log("------------------------------------------\n");

    const students = await prisma.student.findMany({
      where: { deleted_at: null },
      select: { id: true, first_name: true, last_name: true },
      orderBy: { created_at: "asc" },
    });

    console.log(`Found ${students.length} students to process...\n`);

    for (const student of students) {
      process.stdout.write(`  Processing ${student.first_name} ${student.last_name}...`);

      const events = await collectStudentEvents(student.id);
      await createLedgerEntriesForEntity("student", student.id, events, stats);

      stats.studentsProcessed++;
      console.log(` ${events.length} events`);
    }

    console.log(`\n✅ Student migration complete\n`);

    // =======================================================================
    // PHASE 2: MIGRATE BENEFACTOR DATA
    // =======================================================================
    console.log("PHASE 2: Migrating Benefactor Financial Data");
    console.log("--------------------------------------------\n");

    const benefactors = await prisma.benefactor.findMany({
      where: { deleted_at: null },
      select: { id: true, name: true },
      orderBy: { created_at: "asc" },
    });

    console.log(`Found ${benefactors.length} benefactors to process...\n`);

    for (const benefactor of benefactors) {
      process.stdout.write(`  Processing ${benefactor.name}...`);

      const events = await collectBenefactorEvents(benefactor.id);
      await createLedgerEntriesForEntity("benefactor", benefactor.id, events, stats);

      stats.benefactorsProcessed++;
      console.log(` ${events.length} events`);
    }

    console.log(`\n✅ Benefactor migration complete\n`);

    // =======================================================================
    // PHASE 3: VERIFICATION
    // =======================================================================
    console.log("PHASE 3: Verifying Migration");
    console.log("----------------------------\n");

    const totalLedgerEntries = await prisma.financialLedger.count();
    console.log(`Total ledger entries in database: ${totalLedgerEntries}`);

    // =======================================================================
    // PHASE 4: REPORT
    // =======================================================================
    const duration = Date.now() - startTime;

    console.log("\n========================================================");
    console.log("                 MIGRATION REPORT                        ");
    console.log("========================================================\n");

    console.log(`Completed at: ${new Date().toISOString()}`);
    console.log(`Duration: ${(duration / 1000).toFixed(2)} seconds\n`);

    console.log("SUMMARY:");
    console.log("--------");
    console.log(`Students processed: ${stats.studentsProcessed}`);
    console.log(`Benefactors processed: ${stats.benefactorsProcessed}`);
    console.log(`Skipped (already migrated): ${stats.skipped}`);
    console.log(`Errors: ${stats.errors}\n`);

    console.log("LEDGER ENTRIES CREATED:");
    console.log("-----------------------");
    console.log(`Total: ${stats.ledgerEntriesCreated}`);
    console.log(`  - Invoice entries: ${stats.invoiceEntries}`);
    console.log(`  - Payment entries: ${stats.paymentEntries}`);
    console.log(`  - Credit transaction entries: ${stats.creditTransactionEntries}\n`);

    if (stats.errors > 0) {
      console.log("\n⚠️  MIGRATION COMPLETED WITH ERRORS");
      console.log("-----------------------------------");
      console.log(`${stats.errors} entries failed to create. Check logs above for details.\n`);
    } else {
      console.log("\n✅ MIGRATION COMPLETED SUCCESSFULLY");
      console.log("------------------------------------");
      console.log("All financial data has been migrated to the FinancialLedger.");
      console.log("You can now update the UI to display ledger entries.\n");
    }

    return {
      success: stats.errors === 0,
      stats,
      duration,
    };
  } catch (error) {
    console.error("\n❌ MIGRATION FAILED:", error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

// =============================================================================
// Run the script
// =============================================================================

runMigration()
  .then(result => {
    console.log("\n========================================================");
    console.log("                 SCRIPT COMPLETED                        ");
    console.log("========================================================\n");
    process.exit(result.success ? 0 : 1);
  })
  .catch(error => {
    console.error("\n❌ Script failed with error:", error);
    process.exit(1);
  });
