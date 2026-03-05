/**
 * Migration Script: Set Default Credit Limits
 *
 * This script sets default credit limits for all existing students and benefactors
 * that don't already have a credit limit set.
 *
 * Default values:
 * - Students: 500 EUR
 * - Benefactors: 2000 EUR
 *
 * Run with: pnpm exec tsx scripts/set-default-credit-limits.ts
 */

import prisma from "../src/prismaClient.js";

const DEFAULT_STUDENT_CREDIT_LIMIT = 500;
const DEFAULT_BENEFACTOR_CREDIT_LIMIT = 2000;

async function setDefaultCreditLimits() {
  console.log("🚀 Starting credit limit migration...\n");

  // Update students without a credit limit
  console.log("📋 Updating students...");
  const studentResult = await prisma.student.updateMany({
    where: {
      credit_limit: null,
      deleted_at: null,
    },
    data: {
      credit_limit: DEFAULT_STUDENT_CREDIT_LIMIT,
    },
  });
  console.log(
    `   ✅ Updated ${studentResult.count} students to credit limit of €${DEFAULT_STUDENT_CREDIT_LIMIT}`
  );

  // Update benefactors without a credit limit
  console.log("\n📋 Updating benefactors...");
  const benefactorResult = await prisma.benefactor.updateMany({
    where: {
      credit_limit: null,
      deleted_at: null,
    },
    data: {
      credit_limit: DEFAULT_BENEFACTOR_CREDIT_LIMIT,
    },
  });
  console.log(
    `   ✅ Updated ${benefactorResult.count} benefactors to credit limit of €${DEFAULT_BENEFACTOR_CREDIT_LIMIT}`
  );

  // Summary
  console.log("\n📊 Summary:");
  console.log(`   - Students updated: ${studentResult.count}`);
  console.log(`   - Benefactors updated: ${benefactorResult.count}`);
  console.log(`   - Total records updated: ${studentResult.count + benefactorResult.count}`);

  // Verify the update
  console.log("\n🔍 Verification:");
  const studentsWithoutLimit = await prisma.student.count({
    where: { credit_limit: null, deleted_at: null },
  });
  const benefactorsWithoutLimit = await prisma.benefactor.count({
    where: { credit_limit: null, deleted_at: null },
  });

  console.log(`   - Students without credit limit: ${studentsWithoutLimit}`);
  console.log(`   - Benefactors without credit limit: ${benefactorsWithoutLimit}`);

  if (studentsWithoutLimit === 0 && benefactorsWithoutLimit === 0) {
    console.log("\n✅ Migration completed successfully! All records have credit limits set.");
  } else {
    console.log("\n⚠️ Warning: Some records still don't have credit limits set.");
  }
}

setDefaultCreditLimits()
  .then(() => process.exit(0))
  .catch(e => {
    console.error("❌ Migration failed:", e);
    process.exit(1);
  });
