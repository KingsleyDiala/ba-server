/**
 * Script: Update All Benefactor Credit Limits to €2000
 *
 * Run with: pnpm exec tsx scripts/update-benefactor-limits.ts
 */

import prisma from "../src/prismaClient.js";

async function updateAllBenefactorLimits() {
  console.log("🚀 Updating all benefactor credit limits to €2000...\n");

  // Check current state
  const before = await prisma.benefactor.findMany({
    where: { deleted_at: null },
    select: { id: true, name: true, credit_limit: true },
  });

  console.log("📋 Current benefactor credit limits:");
  before.forEach(b => {
    const limit = b.credit_limit !== null ? `€${b.credit_limit}` : "null";
    console.log(`   - ${b.name}: ${limit}`);
  });

  // Update ALL benefactors to 2000
  const result = await prisma.benefactor.updateMany({
    where: { deleted_at: null },
    data: { credit_limit: 2000 },
  });

  console.log(`\n✅ Updated ${result.count} benefactors to €2000`);

  // Verify
  const after = await prisma.benefactor.findMany({
    where: { deleted_at: null },
    select: { id: true, name: true, credit_limit: true },
  });

  console.log("\n📋 Updated benefactor credit limits:");
  after.forEach(b => {
    console.log(`   - ${b.name}: €${b.credit_limit}`);
  });
}

updateAllBenefactorLimits()
  .then(() => process.exit(0))
  .catch(e => {
    console.error("❌ Error:", e);
    process.exit(1);
  });
