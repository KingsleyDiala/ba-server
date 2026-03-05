/**
 * Script to regenerate ALL document PDFs with the updated template design.
 * This includes:
 * - Invoices (SERVICE, REGISTRATION, ADVANCE_PAYMENT, STATEMENT)
 * - Receipts (RECEIPT)
 * - Credit Notes (CREDIT_NOTE)
 *
 * Run this script with:
 * pnpm tsx scripts/regenerate-all-documents.ts
 */

import { regenerateAllInvoicePDFs } from "../src/services/db/fahrschule/invoiceService.js";
import { regenerateAllReceiptsPDFs } from "../src/services/db/fahrschule/receiptService.js";
import { regenerateAllGutschriftPDFs } from "../src/services/db/fahrschule/gutschriftService.js";

interface RegenerationResults {
  total: number;
  success: number;
  failed: number;
  errors: Array<{ id: string; error: string }>;
}

async function main() {
  console.log("🚀 Starting complete document PDF regeneration...\n");
  console.log("=".repeat(60));

  const allResults: {
    invoices: RegenerationResults;
    receipts: RegenerationResults;
    creditNotes: RegenerationResults;
  } = {
    invoices: { total: 0, success: 0, failed: 0, errors: [] },
    receipts: { total: 0, success: 0, failed: 0, errors: [] },
    creditNotes: { total: 0, success: 0, failed: 0, errors: [] },
  };

  try {
    // 1. Regenerate Invoices
    console.log("\n📄 INVOICES (SERVICE, REGISTRATION, ADVANCE_PAYMENT, STATEMENT)");
    console.log("-".repeat(60));
    const invoiceResults = await regenerateAllInvoicePDFs();
    allResults.invoices = {
      ...invoiceResults,
      errors: invoiceResults.errors.map(e => ({ id: e.invoiceId, error: e.error })),
    };

    // 2. Regenerate Receipts
    console.log("\n🧾 RECEIPTS");
    console.log("-".repeat(60));
    const receiptResults = await regenerateAllReceiptsPDFs();
    allResults.receipts = {
      ...receiptResults,
      errors: receiptResults.errors.map(e => ({ id: e.receiptId, error: e.error })),
    };

    // 3. Regenerate Credit Notes
    console.log("\n💳 CREDIT NOTES");
    console.log("-".repeat(60));
    const creditNoteResults = await regenerateAllGutschriftPDFs();
    allResults.creditNotes = {
      ...creditNoteResults,
      errors: creditNoteResults.errors.map(e => ({ id: e.gutschriftId, error: e.error })),
    };

    // Summary
    console.log("\n" + "=".repeat(60));
    console.log("✨ COMPLETE REGENERATION SUMMARY");
    console.log("=".repeat(60));

    const totalDocuments =
      allResults.invoices.total + allResults.receipts.total + allResults.creditNotes.total;
    const totalSuccess =
      allResults.invoices.success + allResults.receipts.success + allResults.creditNotes.success;
    const totalFailed =
      allResults.invoices.failed + allResults.receipts.failed + allResults.creditNotes.failed;

    console.log(`\n📊 Overall Statistics:`);
    console.log(`   Total documents: ${totalDocuments}`);
    console.log(`   ✅ Successfully regenerated: ${totalSuccess}`);
    console.log(`   ❌ Failed: ${totalFailed}`);

    console.log(`\n📄 Invoices:`);
    console.log(
      `   Total: ${allResults.invoices.total} | Success: ${allResults.invoices.success} | Failed: ${allResults.invoices.failed}`
    );

    console.log(`\n🧾 Receipts:`);
    console.log(
      `   Total: ${allResults.receipts.total} | Success: ${allResults.receipts.success} | Failed: ${allResults.receipts.failed}`
    );

    console.log(`\n💳 Credit Notes:`);
    console.log(
      `   Total: ${allResults.creditNotes.total} | Success: ${allResults.creditNotes.success} | Failed: ${allResults.creditNotes.failed}`
    );

    // List all errors
    const allErrors = [
      ...allResults.invoices.errors.map(e => ({ type: "Invoice", ...e })),
      ...allResults.receipts.errors.map(e => ({ type: "Receipt", ...e })),
      ...allResults.creditNotes.errors.map(e => ({ type: "Credit Note", ...e })),
    ];

    if (allErrors.length > 0) {
      console.log("\n⚠️ All Errors:");
      allErrors.forEach(({ type, id, error }) => {
        console.log(`   [${type}] ${id}: ${error}`);
      });
    }

    process.exit(totalFailed > 0 ? 1 : 0);
  } catch (error) {
    console.error("❌ Fatal error:", error);
    process.exit(1);
  }
}

main();
