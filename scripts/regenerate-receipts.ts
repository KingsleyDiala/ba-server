/**
 * Script to regenerate all receipt PDFs with the updated template design.
 *
 * Run this script with:
 * pnpm tsx scripts/regenerate-receipts.ts
 */

import { regenerateAllReceiptsPDFs } from "../src/services/db/fahrschule/receiptService.js";

async function main() {
  console.log("🚀 Starting receipt PDF regeneration...\n");

  try {
    const results = await regenerateAllReceiptsPDFs();

    console.log("\n✨ Regeneration complete!");
    console.log(`   📊 Total receipts: ${results.total}`);
    console.log(`   ✅ Successfully regenerated: ${results.success}`);
    console.log(`   ❌ Failed: ${results.failed}`);

    if (results.errors.length > 0) {
      console.log("\n⚠️ Errors:");
      results.errors.forEach(({ receiptId, error }) => {
        console.log(`   - ${receiptId}: ${error}`);
      });
    }

    process.exit(results.failed > 0 ? 1 : 0);
  } catch (error) {
    console.error("❌ Fatal error:", error);
    process.exit(1);
  }
}

main();
