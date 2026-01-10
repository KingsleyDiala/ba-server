/**
 * Script to regenerate all credit note (Gutschrift) PDFs with the updated template design.
 *
 * This script removes VAT from credit notes and updates them to match the new
 * modern template style (matching receipts/quittungen).
 *
 * Run this script with:
 * pnpm tsx scripts/regenerate-gutschriften.ts
 */

import { regenerateAllGutschriftPDFs } from "../src/services/db/fahrschule/gutschriftService.js";

async function main() {
  console.log("🚀 Starting credit note (Gutschrift) PDF regeneration...\n");
  console.log("📋 Changes being applied:");
  console.log("   - Removing VAT breakdown from credit notes");
  console.log("   - Updating to new modern template style");
  console.log("   - Matching receipt (Quittung) design");
  console.log("");

  try {
    const results = await regenerateAllGutschriftPDFs();

    console.log("\n✨ Regeneration complete!");
    console.log(`   📊 Total credit notes: ${results.total}`);
    console.log(`   ✅ Successfully regenerated: ${results.success}`);
    console.log(`   ❌ Failed: ${results.failed}`);

    if (results.errors.length > 0) {
      console.log("\n⚠️ Errors:");
      results.errors.forEach(({ gutschriftId, error }) => {
        console.log(`   - ${gutschriftId}: ${error}`);
      });
    }

    process.exit(results.failed > 0 ? 1 : 0);
  } catch (error) {
    console.error("❌ Fatal error:", error);
    process.exit(1);
  }
}

main();
