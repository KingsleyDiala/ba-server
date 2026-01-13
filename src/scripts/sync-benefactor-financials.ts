/**
 * Benefactor Financials Sync Migration Script
 *
 * This script syncs all benefactor financial fields (balance, to_pay, paid, total)
 * with their calculated values from first principles (invoices and payments).
 *
 * Run with: npx ts-node src/scripts/sync-benefactor-financials.ts
 *
 * This script should be run ONCE to fix existing benefactor records that have
 * incorrect financial data due to the fields not being updated on invoice/payment operations.
 */

import { PrismaClient } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";
import {
  syncAllBenefactorFinancials,
  calculateBenefactorFinancials,
} from "../services/db/fahrschule/reconciliation/benefactorFinancialsService.js";

const prisma = new PrismaClient();

interface BenefactorUpdate {
  id: string;
  name: string;
  before: {
    balance: string;
    toPay: string;
    paid: string;
    total: string;
  };
  after: {
    balance: string;
    toPay: string;
    paid: string;
    total: string;
  };
  changed: boolean;
}

async function runBenefactorFinancialsSync() {
  console.log("\n========================================================");
  console.log("       BENEFACTOR FINANCIALS SYNC MIGRATION             ");
  console.log("========================================================\n");
  console.log(`Started at: ${new Date().toISOString()}\n`);

  const startTime = Date.now();
  const updates: BenefactorUpdate[] = [];

  try {
    // =======================================================================
    // PHASE 1: PREVIEW CHANGES (DRY RUN)
    // =======================================================================
    console.log("PHASE 1: Preview Changes (Dry Run)");
    console.log("-----------------------------------\n");

    const benefactors = await prisma.benefactor.findMany({
      where: { deleted_at: null },
      select: {
        id: true,
        name: true,
        balance: true,
        to_pay: true,
        paid: true,
        total: true,
      },
    });

    console.log(`Found ${benefactors.length} benefactors to process...\n`);

    let changesNeeded = 0;
    for (const benefactor of benefactors) {
      const calculated = await calculateBenefactorFinancials(benefactor.id);

      const before = {
        balance: new Decimal(benefactor.balance ?? 0).toFixed(2),
        toPay: new Decimal(benefactor.to_pay ?? 0).toFixed(2),
        paid: new Decimal(benefactor.paid ?? 0).toFixed(2),
        total: new Decimal(benefactor.total ?? 0).toFixed(2),
      };

      const after = {
        balance: calculated.balance.toFixed(2),
        toPay: calculated.totalToPay.toFixed(2),
        paid: calculated.totalPaid.toFixed(2),
        total: calculated.totalInvoiced.toFixed(2),
      };

      const changed =
        before.balance !== after.balance ||
        before.toPay !== after.toPay ||
        before.paid !== after.paid ||
        before.total !== after.total;

      if (changed) {
        changesNeeded++;
        console.log(`  📝 ${benefactor.name}:`);
        console.log(`     balance: ${before.balance}€ → ${after.balance}€`);
        console.log(`     to_pay:  ${before.toPay}€ → ${after.toPay}€`);
        console.log(`     paid:    ${before.paid}€ → ${after.paid}€`);
        console.log(`     total:   ${before.total}€ → ${after.total}€`);
        console.log("");
      }

      updates.push({
        id: benefactor.id,
        name: benefactor.name,
        before,
        after,
        changed,
      });
    }

    console.log(
      `\n✅ Preview complete: ${changesNeeded}/${benefactors.length} benefactors need updates\n`
    );

    if (changesNeeded === 0) {
      console.log("\n✅ NO CHANGES NEEDED - All benefactor financials are correct!");
      return {
        success: true,
        totalChecked: benefactors.length,
        changesNeeded: 0,
        updated: 0,
        errors: 0,
        duration: Date.now() - startTime,
      };
    }

    // =======================================================================
    // PHASE 2: APPLY CHANGES
    // =======================================================================
    console.log("PHASE 2: Applying Changes");
    console.log("-------------------------\n");

    const result = await syncAllBenefactorFinancials();

    console.log(`\n✅ Sync completed:`);
    console.log(`  - Total benefactors: ${result.total}`);
    console.log(`  - Successfully updated: ${result.updated}`);
    console.log(`  - Errors: ${result.errors}\n`);

    // =======================================================================
    // PHASE 3: GENERATE REPORT
    // =======================================================================
    const duration = Date.now() - startTime;

    console.log("\n========================================================");
    console.log("                    SYNC REPORT                          ");
    console.log("========================================================\n");

    console.log(`Completed at: ${new Date().toISOString()}`);
    console.log(`Duration: ${(duration / 1000).toFixed(2)} seconds\n`);

    console.log("SUMMARY:");
    console.log("--------");
    console.log(`Benefactors processed: ${benefactors.length}`);
    console.log(`Changes needed: ${changesNeeded}`);
    console.log(`Successfully updated: ${result.updated}`);
    console.log(`Errors: ${result.errors}\n`);

    if (result.errors > 0) {
      console.log("\n⚠️  SOME UPDATES FAILED - Check server logs for details\n");
    } else {
      console.log("\n✅ ALL BENEFACTOR FINANCIALS SYNCED SUCCESSFULLY");
      console.log("---------------------------------------------------");
      console.log("Benefactor balance, to_pay, paid, and total fields are now");
      console.log("correctly calculated from their invoices and payments.\n");
    }

    // =======================================================================
    // PHASE 4: OUTPUT JSON REPORT
    // =======================================================================
    const changedUpdates = updates.filter(u => u.changed);
    if (changedUpdates.length > 0) {
      console.log("\n========================================================");
      console.log("                  CHANGE LOG (JSON)                      ");
      console.log("========================================================\n");
      console.log(JSON.stringify(changedUpdates, null, 2));
    }

    return {
      success: result.errors === 0,
      totalChecked: benefactors.length,
      changesNeeded,
      updated: result.updated,
      errors: result.errors,
      duration,
    };
  } catch (error) {
    console.error("\n❌ SYNC FAILED:", error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

// Run the script
runBenefactorFinancialsSync()
  .then(result => {
    console.log("\n========================================================");
    console.log("                 SCRIPT COMPLETED                        ");
    console.log("========================================================\n");
    console.log(`Result: ${result.success ? "SUCCESS" : "FAILED"}`);
    console.log(`Benefactors checked: ${result.totalChecked}`);
    console.log(`Changes needed: ${result.changesNeeded}`);
    console.log(`Updated: ${result.updated}`);
    console.log(`Errors: ${result.errors}`);
    process.exit(result.errors > 0 ? 1 : 0);
  })
  .catch(error => {
    console.error("\n❌ Script failed with error:", error);
    process.exit(1);
  });
