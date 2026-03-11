/**
 * Phase 1 Data Migration Script
 * Backfills existing database records with the new regulatory fields.
 *
 * This script is IDEMPOTENT — safe to run multiple times.
 *
 * Run with: pnpm tsx scripts/migrations/phase1-data-migration.ts
 *
 * Steps:
 * 1. Backfill Chapter.type and Chapter.topic_number
 * 2. Backfill TrainingHours.grundstoff_hours and .zusatzstoff_hours
 * 3. Verify data integrity
 */

import { PrismaClient, ChapterType } from "@prisma/client";

const prisma = new PrismaClient();

/**
 * The 12 standard Grundstoff topic names per FahrschAusbO Anlage 1.
 * Used to classify existing chapters.
 */
const GRUNDSTOFF_TOPIC_MAP: Record<string, number> = {
  "Persönliche Voraussetzungen": 1,
  "Risikofaktoren": 2,
  "Verkehrsrecht": 3,
  "Verkehrszeichen": 4,
  "Vorfahrtsregeln": 5,
  "Geschwindigkeit und Abstand": 6,
  "Andere Verkehrsteilnehmer": 7,
  "Fahrtechniken": 8,
  "Fahrzeugtechnik": 9,
  "Umweltbewusstes Fahren": 10,
  "Unfallverhalten": 11,
  "Besondere Situationen": 12,
};

/**
 * Correct theory hour splits per class.
 * Format: [grundstoff_hours, zusatzstoff_hours, total_mandatory_hours]
 *
 * C/D classes use grundstoff=6 because they always require B (always Erweiterung).
 * E-classes (trailer extensions) have no Grundstoff.
 * Schlüsselzahlen (B96, B196) have no Grundstoff.
 */
const THEORY_SPLITS: Record<string, [number, number, number]> = {
  // PKW
  B: [12, 2, 14],
  BF17: [12, 2, 14],
  BA: [12, 2, 14],
  B197: [12, 2, 14],
  B96: [0, 2.5, 2.5],
  BE: [0, 0, 0],
  B196: [0, 4, 4],
  // Motorcycle
  A: [12, 4, 16],
  A1: [12, 4, 16],
  A2: [12, 4, 16],
  AM: [12, 2, 14],
  MO: [6, 0, 6],
  // Truck (always Erweiterung from B)
  C: [6, 10, 16],
  C1: [6, 6, 12],
  CE: [0, 4, 4],
  C1E: [0, 4, 4],
  // Bus (always Erweiterung from B)
  D: [6, 18, 24],
  D1: [6, 10, 16],
  DE: [0, 4, 4],
  D1E: [0, 4, 4],
  // Tractor
  L: [12, 2, 14],
  T: [12, 6, 18],
};

/**
 * Correct special drive hours per class.
 * Format: { SPECIAL_RURAL, SPECIAL_HIGHWAY, SPECIAL_NIGHT }
 * Per FahrschAusbO Anlage 4.
 */
const SPECIAL_DRIVES: Record<string, { rural: number; highway: number; night: number }> = {
  B: { rural: 5, highway: 4, night: 3 },
  BF17: { rural: 5, highway: 4, night: 3 },
  BA: { rural: 5, highway: 4, night: 3 },
  B197: { rural: 5, highway: 4, night: 3 },
  BE: { rural: 3, highway: 1, night: 1 },
  A: { rural: 5, highway: 4, night: 3 },
  A1: { rural: 5, highway: 4, night: 3 },
  A2: { rural: 5, highway: 4, night: 3 },
  C: { rural: 5, highway: 2, night: 3 },
  C1: { rural: 3, highway: 1, night: 1 },
  CE: { rural: 5, highway: 2, night: 3 },
  C1E: { rural: 3, highway: 1, night: 1 },
  D: { rural: 8, highway: 4, night: 4 },
  D1: { rural: 4, highway: 2, night: 2 },
  DE: { rural: 4, highway: 2, night: 2 },
  D1E: { rural: 3, highway: 1, night: 1 },
};

// ============================================================
// Step 1: Backfill Chapter type and topic_number
// ============================================================
async function backfillChapterTypes() {
  console.log("📚 Step 1: Backfilling Chapter.type and Chapter.topic_number...\n");

  const chapters = await prisma.chapter.findMany({
    where: { deleted_at: null },
    select: { id: true, name: true, type: true, topic_number: true },
  });

  let grundstoffUpdated = 0;
  let zusatzstoffUpdated = 0;
  let alreadyCorrect = 0;

  for (const chapter of chapters) {
    const topicNumber = GRUNDSTOFF_TOPIC_MAP[chapter.name];

    if (topicNumber !== undefined) {
      // This is a Grundstoff topic
      if (chapter.type === ChapterType.GRUNDSTOFF && chapter.topic_number === topicNumber) {
        alreadyCorrect++;
        continue;
      }
      await prisma.chapter.update({
        where: { id: chapter.id },
        data: { type: ChapterType.GRUNDSTOFF, topic_number: topicNumber },
      });
      grundstoffUpdated++;
    } else {
      // This is a Zusatzstoff topic
      if (chapter.type === ChapterType.ZUSATZSTOFF && chapter.topic_number === null) {
        alreadyCorrect++;
        continue;
      }
      await prisma.chapter.update({
        where: { id: chapter.id },
        data: { type: ChapterType.ZUSATZSTOFF, topic_number: null },
      });
      zusatzstoffUpdated++;
    }
  }

  console.log(`  ✅ Grundstoff classified: ${grundstoffUpdated}`);
  console.log(`  ✅ Zusatzstoff classified: ${zusatzstoffUpdated}`);
  console.log(`  ⏭️  Already correct: ${alreadyCorrect}`);
  console.log(`  📊 Total chapters: ${chapters.length}\n`);
}

// ============================================================
// Step 2: Backfill TrainingHours grundstoff/zusatzstoff + fix hours
// ============================================================
async function backfillTrainingHoursSplit() {
  console.log("📊 Step 2: Backfilling TrainingHours theory split + correcting values...\n");

  const allClasses = await prisma.class.findMany({
    where: { deleted_at: null },
    select: { id: true, name: true },
  });

  let theoryUpdated = 0;
  let theoryAlreadyCorrect = 0;
  let specialDriveFixed = 0;

  for (const cls of allClasses) {
    // Fix theory split
    const theorySplit = THEORY_SPLITS[cls.name];
    if (theorySplit) {
      const [grundstoff, zusatzstoff, total] = theorySplit;

      const theoryRecord = await prisma.trainingHours.findFirst({
        where: { class_id: cls.id, type: "THEORY", deleted_at: null },
      });

      if (theoryRecord) {
        const needsUpdate =
          theoryRecord.grundstoff_hours !== grundstoff ||
          theoryRecord.zusatzstoff_hours !== zusatzstoff ||
          theoryRecord.mandatory_hours !== total;

        if (needsUpdate) {
          await prisma.trainingHours.update({
            where: { id: theoryRecord.id },
            data: {
              grundstoff_hours: grundstoff,
              zusatzstoff_hours: zusatzstoff,
              mandatory_hours: total,
            },
          });
          console.log(`  🔄 ${cls.name} THEORY: ${theoryRecord.mandatory_hours}h → ${total}h (G:${grundstoff} Z:${zusatzstoff})`);
          theoryUpdated++;
        } else {
          theoryAlreadyCorrect++;
        }
      }
    }

    // Fix special drive hours
    const drives = SPECIAL_DRIVES[cls.name];
    if (drives) {
      const driveTypes = [
        { type: "SPECIAL_RURAL" as const, correct: drives.rural },
        { type: "SPECIAL_HIGHWAY" as const, correct: drives.highway },
        { type: "SPECIAL_NIGHT" as const, correct: drives.night },
      ];

      for (const drive of driveTypes) {
        const record = await prisma.trainingHours.findFirst({
          where: { class_id: cls.id, type: drive.type, deleted_at: null },
        });

        if (record && record.mandatory_hours !== drive.correct) {
          await prisma.trainingHours.update({
            where: { id: record.id },
            data: { mandatory_hours: drive.correct },
          });
          console.log(`  🔄 ${cls.name} ${drive.type}: ${record.mandatory_hours}h → ${drive.correct}h`);
          specialDriveFixed++;
        }
      }
    }
  }

  console.log(`\n  ✅ Theory records updated: ${theoryUpdated}`);
  console.log(`  ⏭️  Theory already correct: ${theoryAlreadyCorrect}`);
  console.log(`  🔄 Special drive corrections: ${specialDriveFixed}\n`);
}

// ============================================================
// Step 3: Verify data integrity
// ============================================================
async function verifyDataIntegrity() {
  console.log("🔍 Step 3: Verifying data integrity...\n");

  let errors = 0;

  // 3a. Verify all Grundstoff chapters have topic_number 1-12
  const grundstoffChapters = await prisma.chapter.findMany({
    where: { type: ChapterType.GRUNDSTOFF, deleted_at: null },
    select: { id: true, name: true, topic_number: true },
  });

  for (const ch of grundstoffChapters) {
    if (ch.topic_number === null || ch.topic_number < 1 || ch.topic_number > 12) {
      console.log(`  ❌ Grundstoff chapter "${ch.name}" has invalid topic_number: ${ch.topic_number}`);
      errors++;
    }
  }
  console.log(`  ✅ Grundstoff chapters with valid topic_numbers: ${grundstoffChapters.length - errors}/${grundstoffChapters.length}`);

  // 3b. Verify no Zusatzstoff chapter has a topic_number
  const badZusatzstoff = await prisma.chapter.count({
    where: { type: ChapterType.ZUSATZSTOFF, topic_number: { not: null }, deleted_at: null },
  });
  if (badZusatzstoff > 0) {
    console.log(`  ❌ ${badZusatzstoff} Zusatzstoff chapters have topic_number set`);
    errors++;
  } else {
    console.log(`  ✅ All Zusatzstoff chapters have null topic_number`);
  }

  // 3c. Verify THEORY records with splits sum correctly
  const theoryRecords = await prisma.trainingHours.findMany({
    where: {
      type: "THEORY",
      deleted_at: null,
      grundstoff_hours: { not: null },
      zusatzstoff_hours: { not: null },
    },
    include: { class: { select: { name: true } } },
  });

  for (const record of theoryRecords) {
    const sum = (record.grundstoff_hours ?? 0) + (record.zusatzstoff_hours ?? 0);
    if (sum !== record.mandatory_hours) {
      console.log(`  ❌ ${record.class.name} THEORY: grundstoff(${record.grundstoff_hours}) + zusatzstoff(${record.zusatzstoff_hours}) = ${sum} ≠ mandatory(${record.mandatory_hours})`);
      errors++;
    }
  }
  console.log(`  ✅ Theory hour sums verified: ${theoryRecords.length - errors}/${theoryRecords.length}`);

  // 3d. Verify class inclusions exist
  const inclusionCount = await prisma.classInclusion.count();
  console.log(`  ✅ Class inclusions in database: ${inclusionCount}`);

  if (errors > 0) {
    console.log(`\n⚠️  Found ${errors} integrity issues. Please review.`);
  } else {
    console.log(`\n✅ All integrity checks passed!`);
  }

  return errors;
}

// ============================================================
// Main
// ============================================================
async function main() {
  console.log("════════════════════════════════════════════════════════════════");
  console.log("       Phase 1: Regulatory Foundation Data Migration           ");
  console.log("════════════════════════════════════════════════════════════════\n");

  try {
    await backfillChapterTypes();
    await backfillTrainingHoursSplit();
    const errors = await verifyDataIntegrity();

    console.log("\n════════════════════════════════════════════════════════════════");
    if (errors > 0) {
      console.log(`  ⚠️  Migration completed with ${errors} issues`);
    } else {
      console.log("  ✅ Migration completed successfully!");
    }
    console.log("════════════════════════════════════════════════════════════════");

    return errors;
  } catch (error) {
    console.error("❌ Migration failed:", error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

main()
  .then(errors => process.exit(errors > 0 ? 1 : 0))
  .catch(() => process.exit(1));
