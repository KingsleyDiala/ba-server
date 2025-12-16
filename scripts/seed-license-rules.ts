/**
 * License Training Rules Seed Script
 *
 * Seeds the German driving license prerequisites and credit rules.
 * This follows the official German Fahrerlaubnisverordnung (FeV) regulations.
 *
 * Run with: pnpm tsx scripts/seed-license-rules.ts
 */

import { PrismaClient, TrainingHoursType, CreditRuleType } from "@prisma/client";

const prisma = new PrismaClient();

/**
 * German License Classes with their minimum ages and prerequisites
 * Based on Fahrerlaubnisverordnung (FeV)
 */
const LICENSE_PREREQUISITES = [
  // ==================== MOTORCYCLE CLASSES ====================
  // AM - Moped/Leichtmofa (from age 15)
  {
    targetClass: "AM",
    requiredClass: null,
    minAge: 15,
    examMinAge: 15,
    minMonthsHeld: 0,
    notes: "Moped, Leichtmofa bis 45 km/h",
  },

  // A1 - Leichtkrafträder (from age 16)
  {
    targetClass: "A1",
    requiredClass: null,
    minAge: 16,
    examMinAge: 16,
    minMonthsHeld: 0,
    notes: "Leichtkrafträder bis 125 ccm, max 11 kW",
  },

  // A2 - Mittlere Motorräder (from age 18)
  {
    targetClass: "A2",
    requiredClass: null,
    minAge: 18,
    examMinAge: 18,
    minMonthsHeld: 0,
    notes: "Motorräder bis 35 kW",
  },
  {
    targetClass: "A2",
    requiredClass: "A1",
    minAge: 18,
    examMinAge: 18,
    minMonthsHeld: 24,
    notes: "Stufenführerschein: Nach 2 Jahren A1",
  },

  // A - Große Motorräder
  {
    targetClass: "A",
    requiredClass: null,
    minAge: 24,
    examMinAge: 24,
    minMonthsHeld: 0,
    notes: "Direkteinstieg ab 24 Jahre",
  },
  {
    targetClass: "A",
    requiredClass: "A2",
    minAge: 20,
    examMinAge: 20,
    minMonthsHeld: 24,
    notes: "Stufenführerschein: Nach 2 Jahren A2",
  },

  // ==================== CAR CLASSES ====================
  // B - PKW (from age 17 with Begleitperson, 18 solo)
  {
    targetClass: "B",
    requiredClass: null,
    minAge: 17,
    examMinAge: 17,
    minMonthsHeld: 0,
    notes: "BF17: Begleitetes Fahren ab 17",
  },
  {
    targetClass: "B197",
    requiredClass: null,
    minAge: 17,
    examMinAge: 17,
    minMonthsHeld: 0,
    notes: "B mit Automatik-Ausbildung, Schaltkompetenz nachweisen",
  },

  // BE - PKW mit Anhänger
  {
    targetClass: "BE",
    requiredClass: "B",
    minAge: 17,
    examMinAge: 17,
    minMonthsHeld: 0,
    notes: "Anhänger über 750 kg",
  },

  // B96 - PKW mit schwerem Anhänger (Schlüsselzahl, keine Prüfung)
  {
    targetClass: "B96",
    requiredClass: "B",
    minAge: 17,
    examMinAge: 17,
    minMonthsHeld: 0,
    notes: "Nur Schulung, keine Prüfung erforderlich",
  },

  // ==================== TRUCK CLASSES ====================
  // C1 - Leichte LKW
  {
    targetClass: "C1",
    requiredClass: "B",
    minAge: 18,
    examMinAge: 18,
    minMonthsHeld: 0,
    notes: "LKW 3.5-7.5 t",
  },

  // C1E - Leichte LKW mit Anhänger
  {
    targetClass: "C1E",
    requiredClass: "C1",
    minAge: 18,
    examMinAge: 18,
    minMonthsHeld: 0,
    notes: "C1 mit Anhänger",
  },

  // C - Schwere LKW
  {
    targetClass: "C",
    requiredClass: "B",
    minAge: 21,
    examMinAge: 21,
    minMonthsHeld: 0,
    notes: "LKW über 7.5 t",
  },
  {
    targetClass: "C",
    requiredClass: "B",
    minAge: 18,
    examMinAge: 18,
    minMonthsHeld: 0,
    notes: "Mit Berufskraftfahrer-Ausbildung ab 18",
  },

  // CE - Schwere LKW mit Anhänger
  {
    targetClass: "CE",
    requiredClass: "C",
    minAge: 21,
    examMinAge: 21,
    minMonthsHeld: 0,
    notes: "Sattelzug, Lastzug",
  },

  // ==================== BUS CLASSES ====================
  // D1 - Kleinbus
  {
    targetClass: "D1",
    requiredClass: "B",
    minAge: 21,
    examMinAge: 21,
    minMonthsHeld: 0,
    notes: "Bus bis 16 Fahrgäste",
  },

  // D1E - Kleinbus mit Anhänger
  {
    targetClass: "D1E",
    requiredClass: "D1",
    minAge: 21,
    examMinAge: 21,
    minMonthsHeld: 0,
    notes: "D1 mit Anhänger",
  },

  // D - Große Busse
  {
    targetClass: "D",
    requiredClass: "B",
    minAge: 24,
    examMinAge: 24,
    minMonthsHeld: 0,
    notes: "Bus über 16 Fahrgäste",
  },
  {
    targetClass: "D",
    requiredClass: "B",
    minAge: 21,
    examMinAge: 21,
    minMonthsHeld: 0,
    notes: "Mit Berufskraftfahrer-Ausbildung ab 21",
  },

  // DE - Große Busse mit Anhänger
  {
    targetClass: "DE",
    requiredClass: "D",
    minAge: 24,
    examMinAge: 24,
    minMonthsHeld: 0,
    notes: "D mit Anhänger",
  },

  // ==================== SPECIAL CLASSES ====================
  // L - Land- und Forstwirtschaft
  {
    targetClass: "L",
    requiredClass: null,
    minAge: 16,
    examMinAge: 16,
    minMonthsHeld: 0,
    notes: "Zugmaschinen bis 40 km/h",
  },

  // T - Große Zugmaschinen Land/Forst
  {
    targetClass: "T",
    requiredClass: null,
    minAge: 16,
    examMinAge: 16,
    minMonthsHeld: 0,
    notes: "Zugmaschinen bis 60 km/h ab 18, bis 40 km/h ab 16",
  },
];

/**
 * Credit Rules for license upgrades (Umschreibung/Erweiterung)
 * These define reductions in training hours when upgrading from one class to another
 */
const LICENSE_CREDIT_RULES = [
  // ==================== MOTORCYCLE UPGRADES ====================
  // A1 → A2 (after 2 years): Reduced practical training
  {
    sourceClass: "A1",
    targetClass: "A2",
    trainingType: TrainingHoursType.PRACTICAL,
    creditType: CreditRuleType.REDUCE_HOURS,
    creditValue: 6,
    minMonthsHeld: null,
    notes: "Nach 2 Jahren A1-Besitz",
  },
  {
    sourceClass: "A1",
    targetClass: "A2",
    trainingType: TrainingHoursType.SPECIAL_HIGHWAY,
    creditType: CreditRuleType.WAIVE,
    creditValue: 0,
    minMonthsHeld: null,
    notes: "Sonderfahrten entfallen",
  },
  {
    sourceClass: "A1",
    targetClass: "A2",
    trainingType: TrainingHoursType.SPECIAL_RURAL,
    creditType: CreditRuleType.WAIVE,
    creditValue: 0,
    minMonthsHeld: null,
    notes: "Sonderfahrten entfallen",
  },
  {
    sourceClass: "A1",
    targetClass: "A2",
    trainingType: TrainingHoursType.SPECIAL_NIGHT,
    creditType: CreditRuleType.WAIVE,
    creditValue: 0,
    minMonthsHeld: null,
    notes: "Sonderfahrten entfallen",
  },
  {
    sourceClass: "A1",
    targetClass: "A2",
    trainingType: TrainingHoursType.THEORY,
    creditType: CreditRuleType.WAIVE,
    creditValue: 0,
    minMonthsHeld: null,
    notes: "Keine Theorieprüfung bei Aufstieg",
  },

  // A2 → A (after 2 years): Reduced practical training
  {
    sourceClass: "A2",
    targetClass: "A",
    trainingType: TrainingHoursType.PRACTICAL,
    creditType: CreditRuleType.REDUCE_HOURS,
    creditValue: 6,
    minMonthsHeld: null,
    notes: "Nach 2 Jahren A2-Besitz",
  },
  {
    sourceClass: "A2",
    targetClass: "A",
    trainingType: TrainingHoursType.SPECIAL_HIGHWAY,
    creditType: CreditRuleType.WAIVE,
    creditValue: 0,
    minMonthsHeld: null,
    notes: "Sonderfahrten entfallen",
  },
  {
    sourceClass: "A2",
    targetClass: "A",
    trainingType: TrainingHoursType.SPECIAL_RURAL,
    creditType: CreditRuleType.WAIVE,
    creditValue: 0,
    minMonthsHeld: null,
    notes: "Sonderfahrten entfallen",
  },
  {
    sourceClass: "A2",
    targetClass: "A",
    trainingType: TrainingHoursType.SPECIAL_NIGHT,
    creditType: CreditRuleType.WAIVE,
    creditValue: 0,
    minMonthsHeld: null,
    notes: "Sonderfahrten entfallen",
  },
  {
    sourceClass: "A2",
    targetClass: "A",
    trainingType: TrainingHoursType.THEORY,
    creditType: CreditRuleType.WAIVE,
    creditValue: 0,
    minMonthsHeld: null,
    notes: "Keine Theorieprüfung bei Aufstieg",
  },

  // ==================== CAR UPGRADES ====================
  // B → BE: Reduced theory (already has B knowledge)
  {
    sourceClass: "B",
    targetClass: "BE",
    trainingType: TrainingHoursType.THEORY,
    creditType: CreditRuleType.WAIVE,
    creditValue: 0,
    minMonthsHeld: null,
    notes: "Keine separate Theorieprüfung",
  },

  // B197 → B (Schaltkompetenz): Only practical test needed
  {
    sourceClass: "B197",
    targetClass: "B",
    trainingType: TrainingHoursType.PRACTICAL,
    creditType: CreditRuleType.REDUCE_HOURS,
    creditValue: 10,
    minMonthsHeld: null,
    notes: "Nur Schaltkompetenz-Nachweis (10 Fahrstunden)",
  },
  {
    sourceClass: "B197",
    targetClass: "B",
    trainingType: TrainingHoursType.THEORY,
    creditType: CreditRuleType.WAIVE,
    creditValue: 0,
    minMonthsHeld: null,
    notes: "Keine Theorieprüfung erforderlich",
  },

  // ==================== TRUCK UPGRADES ====================
  // C1 → C: Reduced training
  {
    sourceClass: "C1",
    targetClass: "C",
    trainingType: TrainingHoursType.THEORY,
    creditType: CreditRuleType.REDUCE_HOURS,
    creditValue: 4,
    minMonthsHeld: null,
    notes: "Reduzierte Theorie bei Erweiterung",
  },
  {
    sourceClass: "C1",
    targetClass: "C",
    trainingType: TrainingHoursType.PRACTICAL,
    creditType: CreditRuleType.REDUCE_HOURS,
    creditValue: 6,
    minMonthsHeld: null,
    notes: "Reduzierte Praxis bei Erweiterung",
  },

  // C → CE: Combined training credit
  {
    sourceClass: "C",
    targetClass: "CE",
    trainingType: TrainingHoursType.THEORY,
    creditType: CreditRuleType.WAIVE,
    creditValue: 0,
    minMonthsHeld: null,
    notes: "Kombinierte Ausbildung möglich",
  },

  // ==================== BUS UPGRADES ====================
  // D1 → D: Reduced training
  {
    sourceClass: "D1",
    targetClass: "D",
    trainingType: TrainingHoursType.THEORY,
    creditType: CreditRuleType.REDUCE_HOURS,
    creditValue: 6,
    minMonthsHeld: null,
    notes: "Reduzierte Theorie bei Erweiterung",
  },
  {
    sourceClass: "D1",
    targetClass: "D",
    trainingType: TrainingHoursType.PRACTICAL,
    creditType: CreditRuleType.REDUCE_HOURS,
    creditValue: 8,
    minMonthsHeld: null,
    notes: "Reduzierte Praxis bei Erweiterung",
  },

  // ==================== CROSS-CATEGORY CREDITS ====================
  // C → D: Cross-training credits
  {
    sourceClass: "C",
    targetClass: "D",
    trainingType: TrainingHoursType.THEORY,
    creditType: CreditRuleType.REDUCE_HOURS,
    creditValue: 8,
    minMonthsHeld: null,
    notes: "Vorbesitz C reduziert D-Theorie",
  },
  {
    sourceClass: "C",
    targetClass: "D",
    trainingType: TrainingHoursType.PRACTICAL,
    creditType: CreditRuleType.REDUCE_HOURS,
    creditValue: 14,
    minMonthsHeld: null,
    notes: "Vorbesitz C reduziert D-Praxis",
  },

  // D → C: Cross-training credits
  {
    sourceClass: "D",
    targetClass: "C",
    trainingType: TrainingHoursType.THEORY,
    creditType: CreditRuleType.REDUCE_HOURS,
    creditValue: 8,
    minMonthsHeld: null,
    notes: "Vorbesitz D reduziert C-Theorie",
  },
  {
    sourceClass: "D",
    targetClass: "C",
    trainingType: TrainingHoursType.PRACTICAL,
    creditType: CreditRuleType.REDUCE_HOURS,
    creditValue: 14,
    minMonthsHeld: null,
    notes: "Vorbesitz D reduziert C-Praxis",
  },
];

async function getClassIdByName(name: string): Promise<string | null> {
  const cls = await prisma.class.findFirst({
    where: { name, deleted_at: null },
    select: { id: true },
  });
  return cls?.id ?? null;
}

async function seedLicensePrerequisites() {
  console.log("🚗 Seeding license prerequisites...");

  let created = 0;
  let skipped = 0;

  for (const prereq of LICENSE_PREREQUISITES) {
    const targetClassId = await getClassIdByName(prereq.targetClass);
    if (!targetClassId) {
      console.log(`  ⚠️  Skipping prerequisite for ${prereq.targetClass} - class not found`);
      skipped++;
      continue;
    }

    let requiredClassId: string | null = null;
    if (prereq.requiredClass) {
      requiredClassId = await getClassIdByName(prereq.requiredClass);
      if (!requiredClassId) {
        console.log(
          `  ⚠️  Skipping prerequisite ${prereq.targetClass} ← ${prereq.requiredClass} - required class not found`
        );
        skipped++;
        continue;
      }
    }

    // Check if already exists
    const existing = await prisma.licensePrerequisite.findFirst({
      where: {
        target_class_id: targetClassId,
        required_class_id: requiredClassId,
        deleted_at: null,
      },
    });

    if (existing) {
      console.log(
        `  ℹ️  Prerequisite for ${prereq.targetClass}${prereq.requiredClass ? ` ← ${prereq.requiredClass}` : ""} already exists`
      );
      skipped++;
      continue;
    }

    await prisma.licensePrerequisite.create({
      data: {
        target_class_id: targetClassId,
        required_class_id: requiredClassId,
        min_age: prereq.minAge,
        exam_min_age: prereq.examMinAge,
        min_months_held: prereq.minMonthsHeld,
        notes: prereq.notes,
      },
    });

    console.log(
      `  ✅ Created prerequisite for ${prereq.targetClass}${prereq.requiredClass ? ` ← ${prereq.requiredClass}` : ""}`
    );
    created++;
  }

  console.log(`📊 Prerequisites: ${created} created, ${skipped} skipped\n`);
}

async function seedLicenseCreditRules() {
  console.log("🎓 Seeding license credit rules...");

  let created = 0;
  let skipped = 0;

  for (const rule of LICENSE_CREDIT_RULES) {
    const sourceClassId = await getClassIdByName(rule.sourceClass);
    const targetClassId = await getClassIdByName(rule.targetClass);

    if (!sourceClassId) {
      console.log(
        `  ⚠️  Skipping credit rule ${rule.sourceClass} → ${rule.targetClass} - source class not found`
      );
      skipped++;
      continue;
    }

    if (!targetClassId) {
      console.log(
        `  ⚠️  Skipping credit rule ${rule.sourceClass} → ${rule.targetClass} - target class not found`
      );
      skipped++;
      continue;
    }

    // Check if already exists
    const existing = await prisma.licenseCreditRule.findFirst({
      where: {
        source_class_id: sourceClassId,
        target_class_id: targetClassId,
        training_type: rule.trainingType,
        deleted_at: null,
      },
    });

    if (existing) {
      console.log(
        `  ℹ️  Credit rule ${rule.sourceClass} → ${rule.targetClass} (${rule.trainingType}) already exists`
      );
      skipped++;
      continue;
    }

    await prisma.licenseCreditRule.create({
      data: {
        source_class_id: sourceClassId,
        target_class_id: targetClassId,
        training_type: rule.trainingType,
        credit_type: rule.creditType,
        credit_value: rule.creditValue,
        min_months_held: rule.minMonthsHeld,
        description: rule.notes,
      },
    });

    console.log(
      `  ✅ Created credit rule ${rule.sourceClass} → ${rule.targetClass} (${rule.trainingType})`
    );
    created++;
  }

  console.log(`📊 Credit rules: ${created} created, ${skipped} skipped\n`);
}

async function main() {
  console.log("════════════════════════════════════════════════════════════════");
  console.log("       German Driving License Training Rules Seed Script        ");
  console.log("════════════════════════════════════════════════════════════════\n");

  try {
    await seedLicensePrerequisites();
    await seedLicenseCreditRules();

    console.log("════════════════════════════════════════════════════════════════");
    console.log("                    ✅ Seeding completed!                       ");
    console.log("════════════════════════════════════════════════════════════════");
  } catch (error) {
    console.error("❌ Error seeding license rules:", error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

main();
