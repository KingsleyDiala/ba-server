/**
 * Cleanup Duplicate Discrepancies Script
 *
 * This script removes duplicate discrepancies that were created from
 * multiple reconciliation runs, keeping only the most recent one for each
 * unique entity/discrepancy type combination.
 */

import prisma from "../prismaClient.js";

async function cleanupDuplicateDiscrepancies() {
  console.log("🔍 Checking for duplicate discrepancies...\n");

  // Find all duplicates (same entity_type, entity_id, discrepancy_type with PENDING status)
  const duplicates = await prisma.$queryRaw<
    Array<{
      entity_type: string;
      entity_id: string;
      discrepancy_type: string;
      count: number;
    }>
  >`
    SELECT entity_type, entity_id, discrepancy_type, COUNT(*)::int as count
    FROM "financial_discrepancies"
    WHERE status = 'PENDING'
    GROUP BY entity_type, entity_id, discrepancy_type
    HAVING COUNT(*) > 1
    ORDER BY count DESC
  `;

  const totalBefore = await prisma.financialDiscrepancy.count({
    where: { status: "PENDING" },
  });
  console.log(`📊 Total pending discrepancies before cleanup: ${totalBefore}`);
  console.log(`📊 Found ${duplicates.length} groups with duplicates\n`);

  if (duplicates.length === 0) {
    console.log("✅ No duplicates found. Database is clean.");
    await prisma.$disconnect();
    return;
  }

  let totalDeleted = 0;

  for (const dup of duplicates) {
    // Get all discrepancies for this entity/type combination, ordered by detected_at DESC
    const allDiscrepancies = await prisma.financialDiscrepancy.findMany({
      where: {
        entity_type: dup.entity_type as any,
        entity_id: dup.entity_id,
        discrepancy_type: dup.discrepancy_type as any,
        status: "PENDING",
      },
      orderBy: { detected_at: "desc" },
      select: { id: true, detected_at: true },
    });

    // Keep the first one (most recent), delete the rest
    const toDelete = allDiscrepancies.slice(1).map(d => d.id);

    if (toDelete.length > 0) {
      await prisma.financialDiscrepancy.deleteMany({
        where: { id: { in: toDelete } },
      });
      totalDeleted += toDelete.length;
      console.log(
        `  Deleted ${toDelete.length} duplicates for ${dup.entity_type} ${dup.entity_id} (${dup.discrepancy_type})`
      );
    }
  }

  const totalAfter = await prisma.financialDiscrepancy.count({
    where: { status: "PENDING" },
  });

  console.log(`\n✅ Cleanup complete!`);
  console.log(`   Deleted: ${totalDeleted} duplicate discrepancies`);
  console.log(`   Remaining: ${totalAfter} pending discrepancies`);

  await prisma.$disconnect();
}

cleanupDuplicateDiscrepancies()
  .then(() => process.exit(0))
  .catch(err => {
    console.error("❌ Error:", err);
    process.exit(1);
  });
