/**
 * Full Financials Sync Migration Script
 *
 * This script syncs all student and benefactor financial fields (balance, to_pay, paid)
 * with their calculated values from first principles (invoices and payments).
 *
 * Run with: npx ts-node src/scripts/sync-all-financials.ts
 *
 * This script should be run ONCE to fix existing records that have
 * incorrect financial data due to the fields not being updated on invoice/payment operations.
 *
 * Balance Logic:
 * - paid = sum of all completed payments (minus refunds)
 * - to_pay = sum of all unpaid invoice balance_due amounts (always >= 0)
 * - balance = paid - total_owed (positive = credit, negative = debt)
 *   - If balance is negative, to_pay = |balance|
 *   - If balance is positive or zero, to_pay = 0
 */

import { PrismaClient } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";
import {
  syncAllStudentFinancials,
  calculateStudentFinancials,
} from "../services/db/fahrschule/reconciliation/studentFinancialsService.js";
import {
  syncAllBenefactorFinancials,
  calculateBenefactorFinancials,
} from "../services/db/fahrschule/reconciliation/benefactorFinancialsService.js";

const prisma = new PrismaClient();

interface EntityUpdate {
  id: string;
  name: string;
  type: "student" | "benefactor";
  before: {
    balance: string;
    toPay: string;
    paid: string;
  };
  after: {
    balance: string;
    toPay: string;
    paid: string;
  };
  changed: boolean;
}

async function runFullFinancialsSync() {
  console.log("\n========================================================");
  console.log("       FULL FINANCIALS SYNC MIGRATION                    ");
  console.log("========================================================\n");
  console.log(`Started at: ${new Date().toISOString()}\n`);

  const startTime = Date.now();
  const updates: EntityUpdate[] = [];

  try {
    // =======================================================================
    // PHASE 1: PREVIEW STUDENT CHANGES
    // =======================================================================
    console.log("PHASE 1: Preview Student Changes (Dry Run)");
    console.log("------------------------------------------\n");

    const students = await prisma.student.findMany({
      where: { deleted_at: null },
      select: {
        id: true,
        first_name: true,
        last_name: true,
        balance: true,
        to_pay: true,
        paid: true,
      },
    });

    console.log(`Found ${students.length} students to process...\n`);

    let studentChangesNeeded = 0;
    for (const student of students) {
      const calculated = await calculateStudentFinancials(student.id);

      const before = {
        balance: new Decimal(student.balance ?? 0).toFixed(2),
        toPay: new Decimal(student.to_pay ?? 0).toFixed(2),
        paid: new Decimal(student.paid ?? 0).toFixed(2),
      };

      const after = {
        balance: calculated.balance.toFixed(2),
        toPay: calculated.totalToPay.toFixed(2),
        paid: calculated.totalPaid.toFixed(2),
      };

      const changed =
        before.balance !== after.balance ||
        before.toPay !== after.toPay ||
        before.paid !== after.paid;

      if (changed) {
        studentChangesNeeded++;
        console.log(`  📝 ${student.first_name} ${student.last_name}:`);
        console.log(`     balance: ${before.balance}€ → ${after.balance}€`);
        console.log(`     to_pay:  ${before.toPay}€ → ${after.toPay}€`);
        console.log(`     paid:    ${before.paid}€ → ${after.paid}€`);
        console.log("");
      }

      updates.push({
        id: student.id,
        name: `${student.first_name} ${student.last_name}`,
        type: "student",
        before,
        after,
        changed,
      });
    }

    console.log(
      `\n✅ Student preview complete: ${studentChangesNeeded}/${students.length} students need updates\n`
    );

    // =======================================================================
    // PHASE 2: PREVIEW BENEFACTOR CHANGES
    // =======================================================================
    console.log("PHASE 2: Preview Benefactor Changes (Dry Run)");
    console.log("---------------------------------------------\n");

    const benefactors = await prisma.benefactor.findMany({
      where: { deleted_at: null },
      select: {
        id: true,
        name: true,
        balance: true,
        to_pay: true,
        paid: true,
      },
    });

    console.log(`Found ${benefactors.length} benefactors to process...\n`);

    let benefactorChangesNeeded = 0;
    for (const benefactor of benefactors) {
      const calculated = await calculateBenefactorFinancials(benefactor.id);

      const before = {
        balance: new Decimal(benefactor.balance ?? 0).toFixed(2),
        toPay: new Decimal(benefactor.to_pay ?? 0).toFixed(2),
        paid: new Decimal(benefactor.paid ?? 0).toFixed(2),
      };

      const after = {
        balance: calculated.balance.toFixed(2),
        toPay: calculated.totalToPay.toFixed(2),
        paid: calculated.totalPaid.toFixed(2),
      };

      const changed =
        before.balance !== after.balance ||
        before.toPay !== after.toPay ||
        before.paid !== after.paid;

      if (changed) {
        benefactorChangesNeeded++;
        console.log(`  📝 ${benefactor.name}:`);
        console.log(`     balance: ${before.balance}€ → ${after.balance}€`);
        console.log(`     to_pay:  ${before.toPay}€ → ${after.toPay}€`);
        console.log(`     paid:    ${before.paid}€ → ${after.paid}€`);
        console.log("");
      }

      updates.push({
        id: benefactor.id,
        name: benefactor.name,
        type: "benefactor",
        before,
        after,
        changed,
      });
    }

    console.log(
      `\n✅ Benefactor preview complete: ${benefactorChangesNeeded}/${benefactors.length} benefactors need updates\n`
    );

    const totalChangesNeeded = studentChangesNeeded + benefactorChangesNeeded;
    if (totalChangesNeeded === 0) {
      console.log("\n✅ NO CHANGES NEEDED - All financials are correct!");
      return {
        success: true,
        students: { checked: students.length, changesNeeded: 0, updated: 0, errors: 0 },
        benefactors: { checked: benefactors.length, changesNeeded: 0, updated: 0, errors: 0 },
        duration: Date.now() - startTime,
      };
    }

    // =======================================================================
    // PHASE 3: APPLY STUDENT CHANGES
    // =======================================================================
    console.log("PHASE 3: Applying Student Changes");
    console.log("----------------------------------\n");

    const studentResult = await syncAllStudentFinancials();

    console.log(`\n✅ Student sync completed:`);
    console.log(`  - Total students: ${studentResult.total}`);
    console.log(`  - Successfully updated: ${studentResult.updated}`);
    console.log(`  - Errors: ${studentResult.errors}\n`);

    // =======================================================================
    // PHASE 4: APPLY BENEFACTOR CHANGES
    // =======================================================================
    console.log("PHASE 4: Applying Benefactor Changes");
    console.log("------------------------------------\n");

    const benefactorResult = await syncAllBenefactorFinancials();

    console.log(`\n✅ Benefactor sync completed:`);
    console.log(`  - Total benefactors: ${benefactorResult.total}`);
    console.log(`  - Successfully updated: ${benefactorResult.updated}`);
    console.log(`  - Errors: ${benefactorResult.errors}\n`);

    // =======================================================================
    // PHASE 5: GENERATE REPORT
    // =======================================================================
    const duration = Date.now() - startTime;
    const totalErrors = studentResult.errors + benefactorResult.errors;

    console.log("\n========================================================");
    console.log("                    SYNC REPORT                          ");
    console.log("========================================================\n");

    console.log(`Completed at: ${new Date().toISOString()}`);
    console.log(`Duration: ${(duration / 1000).toFixed(2)} seconds\n`);

    console.log("SUMMARY:");
    console.log("--------");
    console.log(`Students processed:    ${students.length}`);
    console.log(`Student changes:       ${studentChangesNeeded}`);
    console.log(`Students updated:      ${studentResult.updated}`);
    console.log(`Student errors:        ${studentResult.errors}\n`);

    console.log(`Benefactors processed: ${benefactors.length}`);
    console.log(`Benefactor changes:    ${benefactorChangesNeeded}`);
    console.log(`Benefactors updated:   ${benefactorResult.updated}`);
    console.log(`Benefactor errors:     ${benefactorResult.errors}\n`);

    if (totalErrors > 0) {
      console.log("\n⚠️  SOME UPDATES FAILED - Check server logs for details\n");
    } else {
      console.log("\n✅ ALL FINANCIALS SYNCED SUCCESSFULLY");
      console.log("--------------------------------------");
      console.log("Student and benefactor balance, to_pay, and paid fields are now");
      console.log("correctly calculated from their invoices and payments.\n");
    }

    // =======================================================================
    // PHASE 6: OUTPUT JSON REPORT (CHANGES ONLY)
    // =======================================================================
    const changedUpdates = updates.filter(u => u.changed);
    if (changedUpdates.length > 0) {
      console.log("\n========================================================");
      console.log("                  CHANGE LOG (JSON)                      ");
      console.log("========================================================\n");
      console.log(JSON.stringify(changedUpdates, null, 2));
    }

    return {
      success: totalErrors === 0,
      students: {
        checked: students.length,
        changesNeeded: studentChangesNeeded,
        updated: studentResult.updated,
        errors: studentResult.errors,
      },
      benefactors: {
        checked: benefactors.length,
        changesNeeded: benefactorChangesNeeded,
        updated: benefactorResult.updated,
        errors: benefactorResult.errors,
      },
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
runFullFinancialsSync()
  .then(result => {
    console.log("\n========================================================");
    console.log("                 SCRIPT COMPLETED                        ");
    console.log("========================================================\n");
    console.log(`Result: ${result.success ? "SUCCESS" : "FAILED"}`);
    console.log("");
    console.log("STUDENTS:");
    console.log(`  Checked:        ${result.students.checked}`);
    console.log(`  Changes needed: ${result.students.changesNeeded}`);
    console.log(`  Updated:        ${result.students.updated}`);
    console.log(`  Errors:         ${result.students.errors}`);
    console.log("");
    console.log("BENEFACTORS:");
    console.log(`  Checked:        ${result.benefactors.checked}`);
    console.log(`  Changes needed: ${result.benefactors.changesNeeded}`);
    console.log(`  Updated:        ${result.benefactors.updated}`);
    console.log(`  Errors:         ${result.benefactors.errors}`);

    const totalErrors = result.students.errors + result.benefactors.errors;
    process.exit(totalErrors > 0 ? 1 : 0);
  })
  .catch(error => {
    console.error("\n❌ Script failed with error:", error);
    process.exit(1);
  });
