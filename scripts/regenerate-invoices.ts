/**
 * Script to regenerate all invoice PDFs with the updated template design.
 * This includes SERVICE, REGISTRATION, ADVANCE_PAYMENT, and STATEMENT types.
 * (RECEIPT and CREDIT_NOTE types have their own regeneration scripts)
 *
 * Run this script with:
 * pnpm tsx scripts/regenerate-invoices.ts
 */

import { regenerateAllInvoicePDFs } from "../src/services/db/fahrschule/invoiceService.js";

async function main() {
  console.log("🚀 Starting invoice PDF regeneration...\n");
  console.log(
    "ℹ️  This will regenerate PDFs for: SERVICE, REGISTRATION, ADVANCE_PAYMENT, STATEMENT\n"
  );

  try {
    const results = await regenerateAllInvoicePDFs();

    console.log("\n✨ Regeneration complete!");
    console.log(`   📊 Total invoices: ${results.total}`);
    console.log(`   ✅ Successfully regenerated: ${results.success}`);
    console.log(`   ❌ Failed: ${results.failed}`);

    if (results.errors.length > 0) {
      console.log("\n⚠️ Errors:");
      results.errors.forEach(({ invoiceId, error }) => {
        console.log(`   - ${invoiceId}: ${error}`);
      });
    }

    process.exit(results.failed > 0 ? 1 : 0);
  } catch (error) {
    console.error("❌ Fatal error:", error);
    process.exit(1);
  }
}

main();
