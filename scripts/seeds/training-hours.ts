import prisma from "../../src/prismaClient.js";
import { TrainingHoursType } from "@prisma/client";

/**
 * German Driving School Training Hours Seed Data
 * Based on FahrschAusbO (Fahrschüler-Ausbildungsordnung) and Anlage 4
 *
 * THEORY hours are now split into grundstoff_hours (basic, shared across classes)
 * and zusatzstoff_hours (class-specific additional theory).
 *
 * For Ersterwerb (first license): grundstoff = 12 Doppelstunden
 * For Erweiterung (extension, already holds a class): grundstoff = 6 Doppelstunden
 * The extension reduction is handled at runtime, not in seed data.
 * Seed data always stores the Ersterwerb (first acquisition) values.
 *
 * C/D classes always require B first, so their grundstoff is stored as 6
 * (they are always extensions by definition).
 *
 * Training hours are school-wide regulatory requirements.
 * This seed will update existing records with corrected values.
 */

// Type definition for training hour configuration
interface TrainingHourConfig {
  type: TrainingHoursType;
  mandatory_hours: number;
  mins_per_hour: number; // 45 = standard driving lesson, 90 = double theory block
  grundstoff_hours?: number | null; // Only for THEORY type
  zusatzstoff_hours?: number | null; // Only for THEORY type
}

// Training hours configuration per class based on German regulations
// Sources: FahrschAusbO Anlage 1 (theory) and Anlage 4 (special drives)
const trainingHoursData: Record<string, TrainingHourConfig[]> = {
  // ==========================================
  // PKW Classes (Car)
  // ==========================================

  // Class B: 12 Grundstoff + 2 Zusatzstoff = 14 theory total
  // Special drives per Anlage 4: 5 rural, 4 highway, 3 night (each 45 min)
  B: [
    { type: "THEORY", mandatory_hours: 14, mins_per_hour: 90, grundstoff_hours: 12, zusatzstoff_hours: 2 },
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
    { type: "SPECIAL_RURAL", mandatory_hours: 5, mins_per_hour: 45 },
    { type: "SPECIAL_HIGHWAY", mandatory_hours: 4, mins_per_hour: 45 },
    { type: "SPECIAL_NIGHT", mandatory_hours: 3, mins_per_hour: 45 },
    { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
    { type: "SIMULATOR", mandatory_hours: 0, mins_per_hour: 45 },
  ],

  // BF17: Same as B (Begleitetes Fahren ab 17)
  BF17: [
    { type: "THEORY", mandatory_hours: 14, mins_per_hour: 90, grundstoff_hours: 12, zusatzstoff_hours: 2 },
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
    { type: "SPECIAL_RURAL", mandatory_hours: 5, mins_per_hour: 45 },
    { type: "SPECIAL_HIGHWAY", mandatory_hours: 4, mins_per_hour: 45 },
    { type: "SPECIAL_NIGHT", mandatory_hours: 3, mins_per_hour: 45 },
    { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
  ],

  // BA: B Automatik - same theory and special drives as B
  BA: [
    { type: "THEORY", mandatory_hours: 14, mins_per_hour: 90, grundstoff_hours: 12, zusatzstoff_hours: 2 },
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
    { type: "SPECIAL_RURAL", mandatory_hours: 5, mins_per_hour: 45 },
    { type: "SPECIAL_HIGHWAY", mandatory_hours: 4, mins_per_hour: 45 },
    { type: "SPECIAL_NIGHT", mandatory_hours: 3, mins_per_hour: 45 },
    { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
  ],

  // B197: Same theory as B + Schaltkompetenz requirements
  B197: [
    { type: "THEORY", mandatory_hours: 14, mins_per_hour: 90, grundstoff_hours: 12, zusatzstoff_hours: 2 },
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
    { type: "SPECIAL_RURAL", mandatory_hours: 5, mins_per_hour: 45 },
    { type: "SPECIAL_HIGHWAY", mandatory_hours: 4, mins_per_hour: 45 },
    { type: "SPECIAL_NIGHT", mandatory_hours: 3, mins_per_hour: 45 },
    { type: "MANUAL_TRANSMISSION", mandatory_hours: 10, mins_per_hour: 45 }, // 10 Schaltstunden required
    { type: "MANUAL_COMPETENCY", mandatory_hours: 1, mins_per_hour: 45 }, // 15 min Schaltkompetenz test
    { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
  ],

  // B96: Schlüsselzahl - special abbreviated training, no full exam
  // 2.5h theory at 60 min each (not standard Doppelstunde format)
  B96: [
    { type: "THEORY", mandatory_hours: 2.5, mins_per_hour: 60, grundstoff_hours: 0, zusatzstoff_hours: 2.5 },
    { type: "PRACTICAL", mandatory_hours: 4.5, mins_per_hour: 45 },
  ],

  // BE: No separate theory required per FahrschAusbO
  BE: [
    { type: "THEORY", mandatory_hours: 0, mins_per_hour: 90, grundstoff_hours: 0, zusatzstoff_hours: 0 },
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
    { type: "SPECIAL_RURAL", mandatory_hours: 3, mins_per_hour: 45 },
    { type: "SPECIAL_HIGHWAY", mandatory_hours: 1, mins_per_hour: 45 },
    { type: "SPECIAL_NIGHT", mandatory_hours: 1, mins_per_hour: 45 },
    { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
  ],

  // B196: Schlüsselzahl 196 - no exam, only training
  // 4 theory blocks (class-specific only, no Grundstoff)
  B196: [
    { type: "THEORY", mandatory_hours: 4, mins_per_hour: 90, grundstoff_hours: 0, zusatzstoff_hours: 4 },
    { type: "PRACTICAL", mandatory_hours: 10, mins_per_hour: 45 },
  ],

  // ==========================================
  // Motorcycle Classes
  // 12 Grundstoff + 4 Zusatzstoff = 16 theory total
  // Special drives per Anlage 4: 5 rural, 4 highway, 3 night
  // ==========================================
  A: [
    { type: "THEORY", mandatory_hours: 16, mins_per_hour: 90, grundstoff_hours: 12, zusatzstoff_hours: 4 },
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
    { type: "SPECIAL_RURAL", mandatory_hours: 5, mins_per_hour: 45 },
    { type: "SPECIAL_HIGHWAY", mandatory_hours: 4, mins_per_hour: 45 },
    { type: "SPECIAL_NIGHT", mandatory_hours: 3, mins_per_hour: 45 },
    { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
  ],
  A1: [
    { type: "THEORY", mandatory_hours: 16, mins_per_hour: 90, grundstoff_hours: 12, zusatzstoff_hours: 4 },
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
    { type: "SPECIAL_RURAL", mandatory_hours: 5, mins_per_hour: 45 },
    { type: "SPECIAL_HIGHWAY", mandatory_hours: 4, mins_per_hour: 45 },
    { type: "SPECIAL_NIGHT", mandatory_hours: 3, mins_per_hour: 45 },
    { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
  ],
  A2: [
    { type: "THEORY", mandatory_hours: 16, mins_per_hour: 90, grundstoff_hours: 12, zusatzstoff_hours: 4 },
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
    { type: "SPECIAL_RURAL", mandatory_hours: 5, mins_per_hour: 45 },
    { type: "SPECIAL_HIGHWAY", mandatory_hours: 4, mins_per_hour: 45 },
    { type: "SPECIAL_NIGHT", mandatory_hours: 3, mins_per_hour: 45 },
    { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
  ],

  // AM: 12 Grundstoff + 2 Zusatzstoff = 14 theory total
  // No special drives required
  AM: [
    { type: "THEORY", mandatory_hours: 14, mins_per_hour: 90, grundstoff_hours: 12, zusatzstoff_hours: 2 },
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
    { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
  ],

  // MO: Mofa certificate - 6 Doppelstunden theory (no Grundstoff/Zusatzstoff split)
  MO: [
    { type: "THEORY", mandatory_hours: 6, mins_per_hour: 90, grundstoff_hours: 6, zusatzstoff_hours: 0 },
    { type: "PRACTICAL", mandatory_hours: 1, mins_per_hour: 90 },
  ],

  // ==========================================
  // Truck Classes (LKW)
  // C/D classes always require B → always Erweiterung → grundstoff = 6
  // ==========================================

  // C: 6 Grundstoff (Erweiterung) + 10 Zusatzstoff = 16 theory total
  // Special drives per Anlage 4: 5 rural, 2 highway, 3 night
  C: [
    { type: "THEORY", mandatory_hours: 16, mins_per_hour: 90, grundstoff_hours: 6, zusatzstoff_hours: 10 },
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
    { type: "SPECIAL_RURAL", mandatory_hours: 5, mins_per_hour: 45 },
    { type: "SPECIAL_HIGHWAY", mandatory_hours: 2, mins_per_hour: 45 },
    { type: "SPECIAL_NIGHT", mandatory_hours: 3, mins_per_hour: 45 },
    { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
  ],

  // C1: 6 Grundstoff (Erweiterung) + 6 Zusatzstoff = 12 theory total
  // Special drives per Anlage 4: 3 rural, 1 highway, 1 night
  C1: [
    { type: "THEORY", mandatory_hours: 12, mins_per_hour: 90, grundstoff_hours: 6, zusatzstoff_hours: 6 },
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
    { type: "SPECIAL_RURAL", mandatory_hours: 3, mins_per_hour: 45 },
    { type: "SPECIAL_HIGHWAY", mandatory_hours: 1, mins_per_hour: 45 },
    { type: "SPECIAL_NIGHT", mandatory_hours: 1, mins_per_hour: 45 },
    { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
  ],

  // CE: Additional trailer theory (no Grundstoff needed)
  // Special drives per Anlage 4: 5 rural, 2 highway, 3 night
  CE: [
    { type: "THEORY", mandatory_hours: 4, mins_per_hour: 90, grundstoff_hours: 0, zusatzstoff_hours: 4 },
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
    { type: "SPECIAL_RURAL", mandatory_hours: 5, mins_per_hour: 45 },
    { type: "SPECIAL_HIGHWAY", mandatory_hours: 2, mins_per_hour: 45 },
    { type: "SPECIAL_NIGHT", mandatory_hours: 3, mins_per_hour: 45 },
    { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
  ],

  // C1E: Additional trailer theory (no Grundstoff needed)
  C1E: [
    { type: "THEORY", mandatory_hours: 4, mins_per_hour: 90, grundstoff_hours: 0, zusatzstoff_hours: 4 },
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
    { type: "SPECIAL_RURAL", mandatory_hours: 3, mins_per_hour: 45 },
    { type: "SPECIAL_HIGHWAY", mandatory_hours: 1, mins_per_hour: 45 },
    { type: "SPECIAL_NIGHT", mandatory_hours: 1, mins_per_hour: 45 },
    { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
  ],

  // ==========================================
  // Bus Classes
  // D classes always require B → always Erweiterung → grundstoff = 6
  // ==========================================

  // D: 6 Grundstoff (Erweiterung) + 18 Zusatzstoff = 24 theory total (from B holder)
  // Special drives vary by prerequisite - seed the "from B" values (most common)
  D: [
    { type: "THEORY", mandatory_hours: 24, mins_per_hour: 90, grundstoff_hours: 6, zusatzstoff_hours: 18 },
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
    { type: "SPECIAL_RURAL", mandatory_hours: 8, mins_per_hour: 45 },
    { type: "SPECIAL_HIGHWAY", mandatory_hours: 4, mins_per_hour: 45 },
    { type: "SPECIAL_NIGHT", mandatory_hours: 4, mins_per_hour: 45 },
    { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
  ],

  // D1: 6 Grundstoff (Erweiterung) + 10 Zusatzstoff = 16 theory total
  D1: [
    { type: "THEORY", mandatory_hours: 16, mins_per_hour: 90, grundstoff_hours: 6, zusatzstoff_hours: 10 },
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
    { type: "SPECIAL_RURAL", mandatory_hours: 4, mins_per_hour: 45 },
    { type: "SPECIAL_HIGHWAY", mandatory_hours: 2, mins_per_hour: 45 },
    { type: "SPECIAL_NIGHT", mandatory_hours: 2, mins_per_hour: 45 },
    { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
  ],

  // DE: Additional trailer theory (no Grundstoff needed)
  DE: [
    { type: "THEORY", mandatory_hours: 4, mins_per_hour: 90, grundstoff_hours: 0, zusatzstoff_hours: 4 },
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
    { type: "SPECIAL_RURAL", mandatory_hours: 4, mins_per_hour: 45 },
    { type: "SPECIAL_HIGHWAY", mandatory_hours: 2, mins_per_hour: 45 },
    { type: "SPECIAL_NIGHT", mandatory_hours: 2, mins_per_hour: 45 },
    { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
  ],

  // D1E: Additional trailer theory
  D1E: [
    { type: "THEORY", mandatory_hours: 4, mins_per_hour: 90, grundstoff_hours: 0, zusatzstoff_hours: 4 },
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
    { type: "SPECIAL_RURAL", mandatory_hours: 3, mins_per_hour: 45 },
    { type: "SPECIAL_HIGHWAY", mandatory_hours: 1, mins_per_hour: 45 },
    { type: "SPECIAL_NIGHT", mandatory_hours: 1, mins_per_hour: 45 },
    { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
  ],

  // ==========================================
  // Tractor Classes
  // ==========================================

  // L: 12 Grundstoff + 2 Zusatzstoff = 14 theory total
  L: [
    { type: "THEORY", mandatory_hours: 14, mins_per_hour: 90, grundstoff_hours: 12, zusatzstoff_hours: 2 },
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
  ],

  // T: 12 Grundstoff + 6 Zusatzstoff = 18 theory total
  T: [
    { type: "THEORY", mandatory_hours: 18, mins_per_hour: 90, grundstoff_hours: 12, zusatzstoff_hours: 6 },
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
    { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
  ],

  // ==========================================
  // Special Qualifications & Seminars
  // These don't follow the Grundstoff/Zusatzstoff pattern
  // ==========================================
  ADR: [
    { type: "THEORY", mandatory_hours: 18, mins_per_hour: 90 },
    { type: "PRACTICAL", mandatory_hours: 2, mins_per_hour: 45 },
  ],
  ASF: [
    { type: "THEORY", mandatory_hours: 9, mins_per_hour: 90 },
    { type: "PRACTICAL", mandatory_hours: 1, mins_per_hour: 45 },
  ],
  FES: [
    { type: "THEORY", mandatory_hours: 9, mins_per_hour: 90 },
    { type: "PRACTICAL", mandatory_hours: 2, mins_per_hour: 45 },
  ],
  MPU: [
    { type: "THEORY", mandatory_hours: 10, mins_per_hour: 90 },
  ],
  EH: [
    { type: "THEORY", mandatory_hours: 9, mins_per_hour: 45 },
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
  ],
  ECO: [
    { type: "THEORY", mandatory_hours: 4, mins_per_hour: 90 },
    { type: "PRACTICAL", mandatory_hours: 2, mins_per_hour: 45 },
  ],
  GQC: [
    { type: "THEORY", mandatory_hours: 140, mins_per_hour: 45 },
  ],
  GWD: [
    { type: "THEORY", mandatory_hours: 140, mins_per_hour: 45 },
  ],
  PERFI: [
    { type: "PRACTICAL", mandatory_hours: 4, mins_per_hour: 45 },
    { type: "THEORY", mandatory_hours: 2, mins_per_hour: 90 },
  ],

  // ==========================================
  // Boat/Ship Classes
  // ==========================================
  "SBF-B": [
    { type: "THEORY", mandatory_hours: 6, mins_per_hour: 90 },
    { type: "PRACTICAL", mandatory_hours: 2, mins_per_hour: 45 },
  ],
  SBFS: [
    { type: "THEORY", mandatory_hours: 10, mins_per_hour: 90 },
    { type: "PRACTICAL", mandatory_hours: 2, mins_per_hour: 45 },
  ],
  BSP: [
    { type: "THEORY", mandatory_hours: 12, mins_per_hour: 90 },
    { type: "PRACTICAL", mandatory_hours: 2, mins_per_hour: 45 },
  ],
  LRC: [
    { type: "THEORY", mandatory_hours: 12, mins_per_hour: 90 },
  ],
  SRC: [
    { type: "THEORY", mandatory_hours: 8, mins_per_hour: 90 },
  ],
  UBI: [
    { type: "THEORY", mandatory_hours: 6, mins_per_hour: 90 },
  ],
  BOTE: [
    { type: "THEORY", mandatory_hours: 10, mins_per_hour: 90 },
    { type: "PRACTICAL", mandatory_hours: 2, mins_per_hour: 45 },
  ],

  // ==========================================
  // Drone Classes
  // ==========================================
  "D-A1/A3": [
    { type: "THEORY", mandatory_hours: 4, mins_per_hour: 90 },
  ],
  "D-A2": [
    { type: "THEORY", mandatory_hours: 6, mins_per_hour: 90 },
    { type: "PRACTICAL", mandatory_hours: 2, mins_per_hour: 45 },
  ],

  // ==========================================
  // Other Qualifications
  // ==========================================
  "ERDB.": [
    { type: "THEORY", mandatory_hours: 8, mins_per_hour: 90 },
    { type: "PRACTICAL", mandatory_hours: 4, mins_per_hour: 45 },
  ],
  "HUBA.": [
    { type: "THEORY", mandatory_hours: 6, mins_per_hour: 90 },
    { type: "PRACTICAL", mandatory_hours: 2, mins_per_hour: 45 },
  ],
  LADE: [
    { type: "THEORY", mandatory_hours: 8, mins_per_hour: 90 },
    { type: "PRACTICAL", mandatory_hours: 4, mins_per_hour: 45 },
  ],
  "LASI.": [
    { type: "THEORY", mandatory_hours: 8, mins_per_hour: 90 },
    { type: "PRACTICAL", mandatory_hours: 2, mins_per_hour: 45 },
  ],
  "STAP.": [
    { type: "THEORY", mandatory_hours: 10, mins_per_hour: 90 },
    { type: "PRACTICAL", mandatory_hours: 4, mins_per_hour: 45 },
  ],
  S: [
    { type: "THEORY", mandatory_hours: 0, mins_per_hour: 90 },
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
  ],
  SON: [
    { type: "THEORY", mandatory_hours: 0, mins_per_hour: 90 },
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
  ],
};

/**
 * Exported for use in tests and data migration scripts
 */
export { trainingHoursData };

/**
 * Seed training hours for all classes
 * Creates new records or updates existing ones with corrected values
 */
async function seedTrainingHours() {
  console.log("🚗 Seeding training hours...");

  const allClasses = await prisma.class.findMany({
    where: { deleted_at: null },
    select: { id: true, name: true, is_active: true },
  });

  console.log(`📋 Found ${allClasses.length} classes in database`);

  let created = 0;
  let updated = 0;
  let skipped = 0;
  let noConfig = 0;

  for (const cls of allClasses) {
    const config = trainingHoursData[cls.name];

    if (!config) {
      console.log(`⚠️  No training hours config for class: ${cls.name}`);
      noConfig++;
      continue;
    }

    for (const hour of config) {
      const existing = await prisma.trainingHours.findFirst({
        where: {
          class_id: cls.id,
          type: hour.type,
          deleted_at: null,
        },
      });

      const data = {
        class_id: cls.id,
        type: hour.type,
        mandatory_hours: hour.mandatory_hours,
        mins_per_hour: hour.mins_per_hour,
        grundstoff_hours: hour.grundstoff_hours ?? null,
        zusatzstoff_hours: hour.zusatzstoff_hours ?? null,
      };

      if (existing) {
        // Update if values differ
        const needsUpdate =
          existing.mandatory_hours !== hour.mandatory_hours ||
          existing.mins_per_hour !== hour.mins_per_hour ||
          existing.grundstoff_hours !== (hour.grundstoff_hours ?? null) ||
          existing.zusatzstoff_hours !== (hour.zusatzstoff_hours ?? null);

        if (needsUpdate) {
          await prisma.trainingHours.update({
            where: { id: existing.id },
            data: {
              mandatory_hours: hour.mandatory_hours,
              mins_per_hour: hour.mins_per_hour,
              grundstoff_hours: hour.grundstoff_hours ?? null,
              zusatzstoff_hours: hour.zusatzstoff_hours ?? null,
            },
          });
          console.log(`🔄 Updated: ${cls.name} - ${hour.type} (${hour.mandatory_hours}h)`);
          updated++;
        } else {
          skipped++;
        }
        continue;
      }

      await prisma.trainingHours.create({ data });
      console.log(`✅ Created: ${cls.name} - ${hour.type} (${hour.mandatory_hours}h)`);
      created++;
    }
  }

  console.log("\n📊 Training Hours Summary:");
  console.log(`   ✅ Created: ${created}`);
  console.log(`   🔄 Updated: ${updated}`);
  console.log(`   ⏭️  Skipped (unchanged): ${skipped}`);
  console.log(`   ⚠️  No config: ${noConfig}`);
}

/**
 * Map TrainingHoursType → PriceListEntryType name.
 * Used to backfill product_id on TrainingHours records that have none.
 * This is the single source of truth for the mapping — imported by prisma/seed.ts.
 */
export const TRAINING_TYPE_TO_ENTRY_NAME: Partial<Record<TrainingHoursType, string>> = {
  PRACTICAL: "Übungsfahrt",
  SPECIAL_RURAL: "Überlandfahrt",
  SPECIAL_HIGHWAY: "Autobahnfahrt",
  SPECIAL_NIGHT: "Nachtfahrt/Beleuchtungsfahrt",
  MANUAL_TRANSMISSION: "Schaltstunde",
  MANUAL_COMPETENCY: "Schaltkompetenz",
  SIMULATOR: "Simulatorstunde",
  THEORY: "Unterweisung",
  BASIC_DRIVING_TASK: "Grundfahraufgabe",
  EXAM_DRIVE: "Prüfungsfahrt",
};

/**
 * Backfill product_id on TrainingHours records where it is NULL.
 * Links each TrainingHoursType to its corresponding PriceListEntryType by name.
 * Idempotent — only updates rows where product_id IS NULL.
 */
async function backfillTrainingHoursProductIds() {
  const entryTypeNames = Object.values(TRAINING_TYPE_TO_ENTRY_NAME) as string[];
  const entryTypes = await prisma.priceListEntryType.findMany({
    where: { name: { in: entryTypeNames } },
    select: { id: true, name: true },
  });
  const nameToId = new Map(entryTypes.map(et => [et.name, et.id]));

  let updated = 0;
  for (const [trainingType, entryName] of Object.entries(TRAINING_TYPE_TO_ENTRY_NAME)) {
    const entryTypeId = nameToId.get(entryName);
    if (!entryTypeId) continue;
    const result = await prisma.trainingHours.updateMany({
      where: { type: trainingType as TrainingHoursType, product_id: null, deleted_at: null },
      data: { product_id: entryTypeId },
    });
    updated += result.count;
  }

  console.log(`🔗 TrainingHours product_id backfill: ${updated} records linked.`);
}

/**
 * Main export function
 */
export async function seedTrainingHoursData() {
  try {
    console.log("🌱 Seeding training hours data...\n");

    await seedTrainingHours();
    await backfillTrainingHoursProductIds();

    const totalTrainingHours = await prisma.trainingHours.count({
      where: { deleted_at: null },
    });

    console.log(`\n🎉 Training hours seeding completed!`);
    console.log(`📊 Total training hours in database: ${totalTrainingHours}`);
  } catch (error) {
    console.error("❌ Error seeding training hours:", error);
    throw error;
  }
}

// Allow running directly
const isDirectRun =
  import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("training-hours.ts");

if (isDirectRun) {
  seedTrainingHoursData()
    .then(() => {
      console.log("\n✅ Direct execution completed");
      process.exit(0);
    })
    .catch(error => {
      console.error("❌ Direct execution failed:", error);
      process.exit(1);
    });
}
