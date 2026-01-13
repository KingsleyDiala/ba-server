/**
 * One-Time Reconciliation Migration Script
 *
 * This script performs a full reconciliation of all existing financial data
 * and generates a report of any discrepancies found.
 *
 * Run with: npx ts-node src/scripts/one-time-reconciliation.ts
 *
 * This script should be run ONCE when deploying the reconciliation system
 * to verify the integrity of existing data before enabling pre-transaction
 * verification.
 */

import { PrismaClient } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";
import { runFullReconciliation } from "@/services/db/fahrschule/reconciliation/fullReconciliationService.js";
import {
  calculateStudentBalance,
  calculateBenefactorBalance,
} from "@/services/db/fahrschule/reconciliation/balanceCalculator.js";
import { ReconciliationTrigger } from "@prisma/client";

const prisma = new PrismaClient();

interface DiscrepancyReport {
  entityType: string;
  entityId: string;
  entityName: string;
  storedBalance: string;
  calculatedBalance: string;
  difference: string;
  breakdown: {
    invoiceTotal: string;
    paymentTotal: string;
    creditNoteTotal: string;
    topUpTotal: string;
    refundTotal: string;
    adjustmentTotal: string;
  };
}

async function runOneTimeReconciliation() {
  console.log("\n========================================================");
  console.log("       FINANCIAL RECONCILIATION - ONE-TIME MIGRATION     ");
  console.log("========================================================\n");
  console.log(`Started at: ${new Date().toISOString()}\n`);

  const startTime = Date.now();
  const discrepancyReports: DiscrepancyReport[] = [];

  try {
    // =======================================================================
    // PHASE 1: STUDENT BALANCE VERIFICATION
    // =======================================================================
    console.log("PHASE 1: Verifying Student Balances");
    console.log("------------------------------------\n");

    const students = await prisma.student.findMany({
      where: { deleted_at: null },
      select: {
        id: true,
        first_name: true,
        last_name: true,
        balance: true,
      },
    });

    console.log(`Found ${students.length} students to verify...\n`);

    let studentDiscrepancies = 0;
    for (const student of students) {
      const calculated = await calculateStudentBalance(student.id);
      const storedBalance = new Decimal(student.balance ?? 0);
      const difference = storedBalance.minus(calculated.calculatedBalance).abs();

      // Check for discrepancy (> 1 cent tolerance)
      if (difference.greaterThan(new Decimal(0.01))) {
        studentDiscrepancies++;
        const report: DiscrepancyReport = {
          entityType: "STUDENT",
          entityId: student.id,
          entityName: `${student.first_name} ${student.last_name}`,
          storedBalance: storedBalance.toFixed(2),
          calculatedBalance: calculated.calculatedBalance.toFixed(2),
          difference: difference.toFixed(2),
          breakdown: {
            invoiceTotal: calculated.invoiceTotal.toFixed(2),
            paymentTotal: calculated.paymentTotal.toFixed(2),
            creditNoteTotal: calculated.creditNoteTotal.toFixed(2),
            topUpTotal: calculated.topUpTotal.toFixed(2),
            refundTotal: calculated.refundTotal.toFixed(2),
            adjustmentTotal: calculated.adjustmentTotal.toFixed(2),
          },
        };
        discrepancyReports.push(report);

        console.log(`  ❌ DISCREPANCY: ${student.first_name} ${student.last_name}`);
        console.log(
          `     Stored: ${storedBalance.toFixed(2)}€ | Calculated: ${calculated.calculatedBalance.toFixed(2)}€ | Diff: ${difference.toFixed(2)}€`
        );
      }
    }

    console.log(
      `\n✅ Student verification complete: ${studentDiscrepancies}/${students.length} discrepancies\n`
    );

    // =======================================================================
    // PHASE 2: BENEFACTOR BALANCE VERIFICATION
    // =======================================================================
    console.log("PHASE 2: Verifying Benefactor Balances");
    console.log("--------------------------------------\n");

    const benefactors = await prisma.benefactor.findMany({
      where: { deleted_at: null },
      select: {
        id: true,
        name: true,
        balance: true,
      },
    });

    console.log(`Found ${benefactors.length} benefactors to verify...\n`);

    let benefactorDiscrepancies = 0;
    for (const benefactor of benefactors) {
      const calculated = await calculateBenefactorBalance(benefactor.id);
      const storedBalance = new Decimal(benefactor.balance ?? 0);
      const difference = storedBalance.minus(calculated.calculatedBalance).abs();

      // Check for discrepancy (> 1 cent tolerance)
      if (difference.greaterThan(new Decimal(0.01))) {
        benefactorDiscrepancies++;
        const report: DiscrepancyReport = {
          entityType: "BENEFACTOR",
          entityId: benefactor.id,
          entityName: benefactor.name,
          storedBalance: storedBalance.toFixed(2),
          calculatedBalance: calculated.calculatedBalance.toFixed(2),
          difference: difference.toFixed(2),
          breakdown: {
            invoiceTotal: calculated.invoiceTotal.toFixed(2),
            paymentTotal: calculated.paymentTotal.toFixed(2),
            creditNoteTotal: calculated.creditNoteTotal.toFixed(2),
            topUpTotal: calculated.topUpTotal.toFixed(2),
            refundTotal: calculated.refundTotal.toFixed(2),
            adjustmentTotal: calculated.adjustmentTotal.toFixed(2),
          },
        };
        discrepancyReports.push(report);

        console.log(`  ❌ DISCREPANCY: ${benefactor.name}`);
        console.log(
          `     Stored: ${storedBalance.toFixed(2)}€ | Calculated: ${calculated.calculatedBalance.toFixed(2)}€ | Diff: ${difference.toFixed(2)}€`
        );
      }
    }

    console.log(
      `\n✅ Benefactor verification complete: ${benefactorDiscrepancies}/${benefactors.length} discrepancies\n`
    );

    // =======================================================================
    // PHASE 3: RUN FULL RECONCILIATION (FOR DATABASE RECORDS)
    // =======================================================================
    console.log("PHASE 3: Running Full Reconciliation");
    console.log("-------------------------------------\n");

    const reconciliationRun = await runFullReconciliation(ReconciliationTrigger.MIGRATION);

    console.log(`Reconciliation run completed:`);
    console.log(`  - Run ID: ${reconciliationRun.id}`);
    console.log(`  - Status: ${reconciliationRun.status}`);
    console.log(`  - Entities checked: ${reconciliationRun.entities_checked}`);
    console.log(`  - Discrepancies found: ${reconciliationRun.discrepancies_found}`);
    console.log(`  - Duration: ${reconciliationRun.duration_ms}ms\n`);

    // =======================================================================
    // PHASE 4: GENERATE DETAILED REPORT
    // =======================================================================
    console.log("\n========================================================");
    console.log("                 RECONCILIATION REPORT                   ");
    console.log("========================================================\n");

    const duration = Date.now() - startTime;
    const totalDiscrepancies = discrepancyReports.length;

    console.log(`Completed at: ${new Date().toISOString()}`);
    console.log(`Duration: ${(duration / 1000).toFixed(2)} seconds\n`);

    console.log("SUMMARY:");
    console.log("--------");
    console.log(`Total entities checked: ${students.length + benefactors.length}`);
    console.log(`  - Students: ${students.length} (${studentDiscrepancies} discrepancies)`);
    console.log(
      `  - Benefactors: ${benefactors.length} (${benefactorDiscrepancies} discrepancies)`
    );
    console.log(`Total discrepancies: ${totalDiscrepancies}\n`);

    if (totalDiscrepancies > 0) {
      console.log("\n⚠️  DISCREPANCIES REQUIRE MANUAL REVIEW\n");
      console.log("========================================================");
      console.log("                 DISCREPANCY DETAILS                     ");
      console.log("========================================================\n");

      for (const report of discrepancyReports) {
        console.log(`[${report.entityType}] ${report.entityName} (${report.entityId})`);
        console.log(`  Stored Balance:     ${report.storedBalance}€`);
        console.log(`  Calculated Balance: ${report.calculatedBalance}€`);
        console.log(`  Difference:         ${report.difference}€`);
        console.log(`  Breakdown:`);
        console.log(`    - Invoices:    ${report.breakdown.invoiceTotal}€`);
        console.log(`    - Payments:    -${report.breakdown.paymentTotal}€`);
        console.log(`    - Credit Notes: -${report.breakdown.creditNoteTotal}€`);
        console.log(`    - Top-ups:     -${report.breakdown.topUpTotal}€`);
        console.log(`    - Refunds:     +${report.breakdown.refundTotal}€`);
        console.log(`    - Adjustments: ${report.breakdown.adjustmentTotal}€`);
        console.log("");
      }

      console.log("\n⚠️  ACTION REQUIRED:");
      console.log("--------------------");
      console.log("1. Review each discrepancy in the admin panel");
      console.log("2. Determine the cause (missing transactions, incorrect amounts, etc.)");
      console.log("3. Decide on resolution: fix balance or acknowledge as known issue");
      console.log(
        "4. DO NOT enable pre-transaction verification until discrepancies are resolved\n"
      );
    } else {
      console.log("\n✅ ALL BALANCES VERIFIED - NO DISCREPANCIES FOUND");
      console.log("--------------------------------------------------");
      console.log("The reconciliation system is ready for production use.");
      console.log("Pre-transaction verification can be safely enabled.\n");
    }

    // =======================================================================
    // PHASE 5: OUTPUT JSON REPORT FOR IMPORT
    // =======================================================================
    if (totalDiscrepancies > 0) {
      console.log("\n========================================================");
      console.log("                  JSON EXPORT (for import)              ");
      console.log("========================================================\n");
      console.log(JSON.stringify(discrepancyReports, null, 2));
    }

    return {
      success: true,
      totalChecked: students.length + benefactors.length,
      discrepanciesFound: totalDiscrepancies,
      runId: reconciliationRun.id,
      duration,
    };
  } catch (error) {
    console.error("\n❌ RECONCILIATION FAILED:", error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

// Run the script
runOneTimeReconciliation()
  .then(result => {
    console.log("\n========================================================");
    console.log("                 SCRIPT COMPLETED                        ");
    console.log("========================================================\n");
    console.log(`Result: ${result.success ? "SUCCESS" : "FAILED"}`);
    console.log(`Entities checked: ${result.totalChecked}`);
    console.log(`Discrepancies: ${result.discrepanciesFound}`);
    console.log(`Run ID: ${result.runId}`);
    process.exit(result.discrepanciesFound > 0 ? 1 : 0);
  })
  .catch(error => {
    console.error("\n❌ Script failed with error:", error);
    process.exit(1);
  });
