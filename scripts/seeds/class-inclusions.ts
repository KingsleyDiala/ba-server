import prisma from "../../src/prismaClient.js";

/**
 * German Driving License Class Inclusions (Eingeschlossene Klassen)
 * Based on §6 Abs. 3 Fahrerlaubnisverordnung (FeV)
 *
 * When a driver obtains a certain license class, they automatically
 * receive permission to drive vehicles of the included classes.
 */

interface ClassInclusionConfig {
  parent: string;
  included: string;
  legalBasis: string;
}

const CLASS_INCLUSIONS: ClassInclusionConfig[] = [
  // B includes AM and L
  { parent: "B", included: "AM", legalBasis: "§6 Abs. 3 Nr. 4 FeV" },
  { parent: "B", included: "L", legalBasis: "§6 Abs. 3 Nr. 4 FeV" },

  // A1 includes AM
  { parent: "A1", included: "AM", legalBasis: "§6 Abs. 3 Nr. 1 FeV" },

  // A2 includes A1 and AM
  { parent: "A2", included: "A1", legalBasis: "§6 Abs. 3 Nr. 2 FeV" },
  { parent: "A2", included: "AM", legalBasis: "§6 Abs. 3 Nr. 2 FeV" },

  // A includes A2, A1, and AM
  { parent: "A", included: "A2", legalBasis: "§6 Abs. 3 Nr. 3 FeV" },
  { parent: "A", included: "A1", legalBasis: "§6 Abs. 3 Nr. 3 FeV" },
  { parent: "A", included: "AM", legalBasis: "§6 Abs. 3 Nr. 3 FeV" },

  // C includes C1
  { parent: "C", included: "C1", legalBasis: "§6 Abs. 3 Nr. 5 FeV" },

  // CE includes C1E, BE, and T
  { parent: "CE", included: "C1E", legalBasis: "§6 Abs. 3 Nr. 6 FeV" },
  { parent: "CE", included: "BE", legalBasis: "§6 Abs. 3 Nr. 6 FeV" },
  { parent: "CE", included: "T", legalBasis: "§6 Abs. 3 Nr. 6 FeV" },

  // D includes D1
  { parent: "D", included: "D1", legalBasis: "§6 Abs. 3 Nr. 7 FeV" },

  // DE includes D1E and BE
  { parent: "DE", included: "D1E", legalBasis: "§6 Abs. 3 Nr. 8 FeV" },
  { parent: "DE", included: "BE", legalBasis: "§6 Abs. 3 Nr. 8 FeV" },

  // T includes AM and L
  { parent: "T", included: "AM", legalBasis: "§6 Abs. 3 Nr. 9 FeV" },
  { parent: "T", included: "L", legalBasis: "§6 Abs. 3 Nr. 9 FeV" },
];

async function getClassIdByName(name: string): Promise<string | null> {
  const cls = await prisma.class.findFirst({
    where: { name, deleted_at: null },
    select: { id: true },
  });
  return cls?.id ?? null;
}

async function seedClassInclusionsData() {
  console.log("🔗 Seeding class inclusions (§6 FeV)...");

  let created = 0;
  let skipped = 0;

  for (const inclusion of CLASS_INCLUSIONS) {
    const parentClassId = await getClassIdByName(inclusion.parent);
    const includedClassId = await getClassIdByName(inclusion.included);

    if (!parentClassId) {
      console.log(`  ⚠️  Skipping ${inclusion.parent} → ${inclusion.included}: parent class not found`);
      skipped++;
      continue;
    }

    if (!includedClassId) {
      console.log(`  ⚠️  Skipping ${inclusion.parent} → ${inclusion.included}: included class not found`);
      skipped++;
      continue;
    }

    // Check if already exists
    const existing = await prisma.classInclusion.findFirst({
      where: {
        parent_class_id: parentClassId,
        included_class_id: includedClassId,
      },
    });

    if (existing) {
      console.log(`  ℹ️  ${inclusion.parent} → ${inclusion.included} already exists`);
      skipped++;
      continue;
    }

    await prisma.classInclusion.create({
      data: {
        parent_class_id: parentClassId,
        included_class_id: includedClassId,
        legal_basis: inclusion.legalBasis,
      },
    });

    console.log(`  ✅ Created: ${inclusion.parent} → ${inclusion.included} (${inclusion.legalBasis})`);
    created++;
  }

  console.log(`📊 Class inclusions: ${created} created, ${skipped} skipped\n`);
}

export async function seedClassInclusions() {
  try {
    console.log("🌱 Seeding class inclusions...\n");

    await seedClassInclusionsData();

    const total = await prisma.classInclusion.count();
    console.log(`🎉 Class inclusions seeding completed! Total: ${total}`);
  } catch (error) {
    console.error("❌ Error seeding class inclusions:", error);
    throw error;
  }
}

// Allow running directly
const isDirectRun =
  import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("class-inclusions.ts");

if (isDirectRun) {
  seedClassInclusions()
    .then(() => {
      console.log("\n✅ Direct execution completed");
      process.exit(0);
    })
    .catch(error => {
      console.error("❌ Direct execution failed:", error);
      process.exit(1);
    });
}
