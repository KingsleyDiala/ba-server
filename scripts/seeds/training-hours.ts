import prisma from "../../src/prismaClient.js";
import { TrainingHoursType } from "@prisma/client";

/**
 * German Driving School Training Hours Seed Data
 * Based on current German regulations (Fahrschüler-Ausbildungsordnung)
 *
 * Training hours are school-wide regulatory requirements.
 * This seed will skip existing records to avoid duplicates.
 */

// Type definition for training hour configuration
interface TrainingHourConfig {
  type: TrainingHoursType;
  mandatory_hours: number;
  mins_per_hour: number; // 45 = standard driving lesson, 90 = double theory block
}

// Training hours configuration per class based on German regulations
const trainingHoursData: Record<string, TrainingHourConfig[]> = {
  // ==========================================
  // PKW Classes (Car)
  // ==========================================
  B: [
    { type: "THEORY", mandatory_hours: 12, mins_per_hour: 90 }, // 12 basic theory + class-specific
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 }, // Variable based on student
    { type: "SPECIAL_RURAL", mandatory_hours: 5, mins_per_hour: 45 }, // Überlandfahrt
    { type: "SPECIAL_HIGHWAY", mandatory_hours: 4, mins_per_hour: 45 }, // Autobahnfahrt
    { type: "SPECIAL_NIGHT", mandatory_hours: 3, mins_per_hour: 45 }, // Nachtfahrt
    { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 }, // Grundfahraufgabe
    { type: "SIMULATOR", mandatory_hours: 0, mins_per_hour: 45 }, // Optional
  ],
  BF17: [
    { type: "THEORY", mandatory_hours: 12, mins_per_hour: 90 },
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
    { type: "SPECIAL_RURAL", mandatory_hours: 5, mins_per_hour: 45 },
    { type: "SPECIAL_HIGHWAY", mandatory_hours: 4, mins_per_hour: 45 },
    { type: "SPECIAL_NIGHT", mandatory_hours: 3, mins_per_hour: 45 },
    { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
  ],
  BA: [
    { type: "THEORY", mandatory_hours: 12, mins_per_hour: 90 },
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
    { type: "SPECIAL_RURAL", mandatory_hours: 5, mins_per_hour: 45 },
    { type: "SPECIAL_HIGHWAY", mandatory_hours: 4, mins_per_hour: 45 },
    { type: "SPECIAL_NIGHT", mandatory_hours: 3, mins_per_hour: 45 },
    { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
  ],
  B197: [
    { type: "THEORY", mandatory_hours: 12, mins_per_hour: 90 },
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
    { type: "SPECIAL_RURAL", mandatory_hours: 5, mins_per_hour: 45 },
    { type: "SPECIAL_HIGHWAY", mandatory_hours: 4, mins_per_hour: 45 },
    { type: "SPECIAL_NIGHT", mandatory_hours: 3, mins_per_hour: 45 },
    { type: "MANUAL_TRANSMISSION", mandatory_hours: 10, mins_per_hour: 45 }, // 10 Schaltstunden required
    { type: "MANUAL_COMPETENCY", mandatory_hours: 1, mins_per_hour: 45 }, // Schaltkompetenz test (15 min)
    { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
  ],
  B96: [
    { type: "THEORY", mandatory_hours: 2.5, mins_per_hour: 90 }, // 150 min theory
    { type: "PRACTICAL", mandatory_hours: 1, mins_per_hour: 45 }, // 60 min driving
    { type: "PRACTICE_TYPE1", mandatory_hours: 3.5, mins_per_hour: 45 }, // 210 min practical exercises
  ],
  BE: [
    { type: "THEORY", mandatory_hours: 0, mins_per_hour: 90 }, // No separate theory required
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
    { type: "SPECIAL_RURAL", mandatory_hours: 3, mins_per_hour: 45 },
    { type: "SPECIAL_HIGHWAY", mandatory_hours: 1, mins_per_hour: 45 },
    { type: "SPECIAL_NIGHT", mandatory_hours: 1, mins_per_hour: 45 },
    { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
  ],
  B196: [
    { type: "THEORY", mandatory_hours: 4, mins_per_hour: 90 }, // 4 theory blocks
    { type: "PRACTICAL", mandatory_hours: 5, mins_per_hour: 45 }, // 5 practical lessons (min 10 total)
    { type: "PRACTICE_TYPE1", mandatory_hours: 5, mins_per_hour: 45 },
  ],

  // ==========================================
  // Motorcycle Classes
  // ==========================================
  A: [
    { type: "THEORY", mandatory_hours: 12, mins_per_hour: 90 }, // 12 basic + 4 class-specific
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
    { type: "SPECIAL_RURAL", mandatory_hours: 5, mins_per_hour: 45 },
    { type: "SPECIAL_HIGHWAY", mandatory_hours: 4, mins_per_hour: 45 },
    { type: "SPECIAL_NIGHT", mandatory_hours: 3, mins_per_hour: 45 },
    { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
  ],
  A1: [
    { type: "THEORY", mandatory_hours: 12, mins_per_hour: 90 },
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
    { type: "SPECIAL_RURAL", mandatory_hours: 5, mins_per_hour: 45 },
    { type: "SPECIAL_HIGHWAY", mandatory_hours: 4, mins_per_hour: 45 },
    { type: "SPECIAL_NIGHT", mandatory_hours: 3, mins_per_hour: 45 },
    { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
  ],
  A2: [
    { type: "THEORY", mandatory_hours: 12, mins_per_hour: 90 },
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
    { type: "SPECIAL_RURAL", mandatory_hours: 5, mins_per_hour: 45 },
    { type: "SPECIAL_HIGHWAY", mandatory_hours: 4, mins_per_hour: 45 },
    { type: "SPECIAL_NIGHT", mandatory_hours: 3, mins_per_hour: 45 },
    { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
  ],
  AM: [
    { type: "THEORY", mandatory_hours: 12, mins_per_hour: 90 }, // 12 basic + 2 class-specific
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
    { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
  ],
  MO: [
    // Mofa (moped certificate)
    { type: "THEORY", mandatory_hours: 6, mins_per_hour: 90 },
    { type: "PRACTICAL", mandatory_hours: 1, mins_per_hour: 90 }, // 90 min practical training
  ],

  // ==========================================
  // Truck Classes (LKW)
  // ==========================================
  C: [
    { type: "THEORY", mandatory_hours: 6, mins_per_hour: 90 }, // When already holding B
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
    { type: "SPECIAL_RURAL", mandatory_hours: 3, mins_per_hour: 45 },
    { type: "SPECIAL_HIGHWAY", mandatory_hours: 1, mins_per_hour: 45 },
    { type: "SPECIAL_NIGHT", mandatory_hours: 0, mins_per_hour: 45 },
    { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
  ],
  C1: [
    { type: "THEORY", mandatory_hours: 6, mins_per_hour: 90 },
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
    { type: "SPECIAL_RURAL", mandatory_hours: 3, mins_per_hour: 45 },
    { type: "SPECIAL_HIGHWAY", mandatory_hours: 1, mins_per_hour: 45 },
    { type: "SPECIAL_NIGHT", mandatory_hours: 1, mins_per_hour: 45 },
    { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
  ],
  CE: [
    { type: "THEORY", mandatory_hours: 4, mins_per_hour: 90 }, // Additional for trailer
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
    { type: "SPECIAL_RURAL", mandatory_hours: 5, mins_per_hour: 45 },
    { type: "SPECIAL_HIGHWAY", mandatory_hours: 2, mins_per_hour: 45 },
    { type: "SPECIAL_NIGHT", mandatory_hours: 3, mins_per_hour: 45 },
    { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
  ],
  C1E: [
    { type: "THEORY", mandatory_hours: 4, mins_per_hour: 90 },
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
    { type: "SPECIAL_RURAL", mandatory_hours: 3, mins_per_hour: 45 },
    { type: "SPECIAL_HIGHWAY", mandatory_hours: 1, mins_per_hour: 45 },
    { type: "SPECIAL_NIGHT", mandatory_hours: 1, mins_per_hour: 45 },
    { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
  ],

  // ==========================================
  // Bus Classes
  // ==========================================
  D: [
    { type: "THEORY", mandatory_hours: 18, mins_per_hour: 90 },
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
    { type: "SPECIAL_RURAL", mandatory_hours: 8, mins_per_hour: 45 },
    { type: "SPECIAL_HIGHWAY", mandatory_hours: 4, mins_per_hour: 45 },
    { type: "SPECIAL_NIGHT", mandatory_hours: 4, mins_per_hour: 45 },
    { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
  ],
  D1: [
    { type: "THEORY", mandatory_hours: 10, mins_per_hour: 90 },
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
    { type: "SPECIAL_RURAL", mandatory_hours: 4, mins_per_hour: 45 },
    { type: "SPECIAL_HIGHWAY", mandatory_hours: 2, mins_per_hour: 45 },
    { type: "SPECIAL_NIGHT", mandatory_hours: 2, mins_per_hour: 45 },
    { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
  ],
  DE: [
    { type: "THEORY", mandatory_hours: 4, mins_per_hour: 90 },
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
    { type: "SPECIAL_RURAL", mandatory_hours: 4, mins_per_hour: 45 },
    { type: "SPECIAL_HIGHWAY", mandatory_hours: 2, mins_per_hour: 45 },
    { type: "SPECIAL_NIGHT", mandatory_hours: 2, mins_per_hour: 45 },
    { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
  ],
  D1E: [
    { type: "THEORY", mandatory_hours: 4, mins_per_hour: 90 },
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
    { type: "SPECIAL_RURAL", mandatory_hours: 3, mins_per_hour: 45 },
    { type: "SPECIAL_HIGHWAY", mandatory_hours: 1, mins_per_hour: 45 },
    { type: "SPECIAL_NIGHT", mandatory_hours: 1, mins_per_hour: 45 },
    { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
  ],

  // ==========================================
  // Tractor Classes
  // ==========================================
  L: [
    { type: "THEORY", mandatory_hours: 12, mins_per_hour: 90 }, // 12 basic + 2 class-specific
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 }, // No mandatory practical
  ],
  T: [
    { type: "THEORY", mandatory_hours: 12, mins_per_hour: 90 }, // 12 basic + 6 class-specific
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
    { type: "BASIC_DRIVING_TASK", mandatory_hours: 0, mins_per_hour: 45 },
  ],

  // ==========================================
  // Special Qualifications & Seminars
  // ==========================================
  ADR: [
    { type: "THEORY", mandatory_hours: 18, mins_per_hour: 90 }, // Hazmat basic course
    { type: "PRACTICAL_EXERCISE", mandatory_hours: 2, mins_per_hour: 45 },
  ],
  ASF: [
    // Aufbauseminar für Fahranfänger (Advanced seminar for novice drivers)
    { type: "THEORY", mandatory_hours: 9, mins_per_hour: 90 }, // 4 sessions
    { type: "OBSERVATION", mandatory_hours: 1, mins_per_hour: 45 }, // Observation drive
  ],
  FES: [
    // Fahreignungsseminar (Driver fitness seminar)
    { type: "THEORY", mandatory_hours: 9, mins_per_hour: 90 },
    { type: "PRACTICAL_EXERCISE", mandatory_hours: 2, mins_per_hour: 45 },
  ],
  MPU: [
    // MPU-Vorbereitung (Medical-psychological assessment preparation)
    { type: "THEORY", mandatory_hours: 10, mins_per_hour: 90 },
  ],
  EH: [
    // Erste Hilfe (First aid course)
    { type: "THEORY", mandatory_hours: 9, mins_per_hour: 45 }, // 9 units x 45 min
    { type: "PRACTICAL_EXERCISE", mandatory_hours: 0, mins_per_hour: 45 },
  ],
  ECO: [
    // Eco-driving training
    { type: "THEORY", mandatory_hours: 4, mins_per_hour: 90 },
    { type: "PRACTICAL", mandatory_hours: 2, mins_per_hour: 45 },
  ],
  GQC: [
    // Grundqualifikation C (Basic qualification for trucks)
    { type: "THEORY", mandatory_hours: 140, mins_per_hour: 45 }, // 140 hours mandatory
  ],
  GWD: [
    // Grundqualifikation D (Basic qualification for buses)
    { type: "THEORY", mandatory_hours: 140, mins_per_hour: 45 },
  ],
  PERFI: [
    // Perfektionstraining (Advanced driving training)
    { type: "PRACTICAL", mandatory_hours: 4, mins_per_hour: 45 },
    { type: "THEORY", mandatory_hours: 2, mins_per_hour: 90 },
  ],

  // ==========================================
  // Boat/Ship Classes
  // ==========================================
  "SBF-B": [
    // Sportbootführerschein Binnen
    { type: "THEORY", mandatory_hours: 6, mins_per_hour: 90 },
    { type: "PRACTICAL", mandatory_hours: 2, mins_per_hour: 45 },
  ],
  SBFS: [
    // Sportbootführerschein See
    { type: "THEORY", mandatory_hours: 10, mins_per_hour: 90 },
    { type: "PRACTICAL", mandatory_hours: 2, mins_per_hour: 45 },
  ],
  BSP: [
    { type: "THEORY", mandatory_hours: 12, mins_per_hour: 90 },
    { type: "PRACTICAL", mandatory_hours: 2, mins_per_hour: 45 },
  ],
  LRC: [
    // Long Range Certificate (radio license)
    { type: "THEORY", mandatory_hours: 12, mins_per_hour: 90 },
  ],
  SRC: [
    // Short Range Certificate
    { type: "THEORY", mandatory_hours: 8, mins_per_hour: 90 },
  ],
  UBI: [
    // UKW-Sprechfunkzeugnis für den Binnenschifffahrtsfunk
    { type: "THEORY", mandatory_hours: 6, mins_per_hour: 90 },
  ],
  BOTE: [
    // Boat theory seminar
    { type: "THEORY", mandatory_hours: 10, mins_per_hour: 90 },
    { type: "PRACTICAL_EXERCISE", mandatory_hours: 2, mins_per_hour: 45 },
  ],

  // ==========================================
  // Drone Classes
  // ==========================================
  "D-A1/A3": [
    // Drone open category A1/A3
    { type: "THEORY", mandatory_hours: 4, mins_per_hour: 90 },
  ],
  "D-A2": [
    // Drone open category A2
    { type: "THEORY", mandatory_hours: 6, mins_per_hour: 90 },
    { type: "PRACTICAL_EXERCISE", mandatory_hours: 2, mins_per_hour: 45 },
  ],

  // ==========================================
  // Other Qualifications
  // ==========================================
  "ERDB.": [
    // Erdbaumaschinenführer
    { type: "THEORY", mandatory_hours: 8, mins_per_hour: 90 },
    { type: "PRACTICAL", mandatory_hours: 4, mins_per_hour: 45 },
  ],
  "HUBA.": [
    // Hubarbeitsbühne
    { type: "THEORY", mandatory_hours: 6, mins_per_hour: 90 },
    { type: "PRACTICAL", mandatory_hours: 2, mins_per_hour: 45 },
  ],
  LADE: [
    // Ladekran
    { type: "THEORY", mandatory_hours: 8, mins_per_hour: 90 },
    { type: "PRACTICAL", mandatory_hours: 4, mins_per_hour: 45 },
  ],
  "LASI.": [
    // Ladungssicherung
    { type: "THEORY", mandatory_hours: 8, mins_per_hour: 90 },
    { type: "PRACTICAL_EXERCISE", mandatory_hours: 2, mins_per_hour: 45 },
  ],
  "STAP.": [
    // Stapler
    { type: "THEORY", mandatory_hours: 10, mins_per_hour: 90 },
    { type: "PRACTICAL", mandatory_hours: 4, mins_per_hour: 45 },
  ],
  S: [
    // Sonstiges
    { type: "THEORY", mandatory_hours: 0, mins_per_hour: 90 },
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
  ],
  SON: [
    // Sonstige
    { type: "THEORY", mandatory_hours: 0, mins_per_hour: 90 },
    { type: "PRACTICAL", mandatory_hours: 0, mins_per_hour: 45 },
  ],
};

/**
 * Seed training hours for all classes
 * Skips existing records to avoid duplicates
 */
async function seedTrainingHours() {
  console.log("🚗 Seeding training hours...");

  // Get all classes from the database
  const allClasses = await prisma.class.findMany({
    where: { deleted_at: null },
    select: { id: true, name: true, is_active: true },
  });

  console.log(`📋 Found ${allClasses.length} classes in database`);

  let created = 0;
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
      // Check if this training hour already exists
      const existing = await prisma.trainingHours.findFirst({
        where: {
          class_id: cls.id,
          type: hour.type,
          deleted_at: null,
        },
      });

      if (existing) {
        console.log(`⏭️  Training hour exists: ${cls.name} - ${hour.type}`);
        skipped++;
        continue;
      }

      // Create new training hour
      await prisma.trainingHours.create({
        data: {
          class_id: cls.id,
          type: hour.type,
          mandatory_hours: hour.mandatory_hours,
          mins_per_hour: hour.mins_per_hour,
        },
      });

      console.log(`✅ Created: ${cls.name} - ${hour.type} (${hour.mandatory_hours} hours)`);
      created++;
    }
  }

  console.log("\n📊 Training Hours Summary:");
  console.log(`   ✅ Created: ${created}`);
  console.log(`   ⏭️  Skipped (existing): ${skipped}`);
  console.log(`   ⚠️  No config: ${noConfig}`);
}

/**
 * Main export function
 */
export async function seedTrainingHoursData() {
  try {
    console.log("🌱 Seeding training hours data...\n");

    await seedTrainingHours();

    // Print total count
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
