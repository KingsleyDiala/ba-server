import prisma from "../../src/prismaClient.js";
import { PriceListEntryCategory } from "@prisma/client";

async function taxRates() {
  const taxRates = [
    {
      rate: 19.0,
      description: "Standard 19% Mehrwertsteuer",
      applicable_rules: "Steuerpflichtig mit 19% USt.",
    },
    {
      rate: 0.0,
      description: "Steuerfrei gemäß § 4 Nr. 21 UStG",
      applicable_rules: "Steuerfrei nach § 4 Nr. 21 UStG",
    },
    {
      rate: 0.0,
      description: "Durchlaufender Posten",
      applicable_rules: "Durchlaufender Posten",
    },
    {
      rate: 7.0,
      description: "Ermäßigter Steuersatz",
      applicable_rules: "Ermäßigter Steuersatz",
    },
  ];

  for (const taxRate of taxRates) {
    // Check if tax rate already exists by rate and description
    const existing = await prisma.taxRate.findFirst({
      where: {
        rate: taxRate.rate,
        description: taxRate.description,
      },
    });

    if (existing) {
      console.log(`⏭️  Tax rate already exists: ${taxRate.rate}% (${taxRate.description})`);
    } else {
      await prisma.taxRate.create({
        data: {
          rate: taxRate.rate,
          description: taxRate.description,
          applicable_rules: taxRate.applicable_rules,
        },
      });
      console.log(`✅ Created tax rate: ${taxRate.rate}% (${taxRate.description})`);
    }
  }

  console.log("Tax rates have been seeded successfully.");
}

async function PriceListTypes() {
  // Entry types with proper categories for filtering
  // Categories: PRACTICE, SPECIAL_TRIP, THEORY, EXAM (bookable)
  //             FEE, MISSING, MATERIAL, OTHER (not bookable)
  const entryTypes: Array<{
    name: string;
    name_en: string;
    description: string;
    category: PriceListEntryCategory;
  }> = [
    // Fees (Gebühren) - NOT bookable
    {
      name: "Grundbetrag",
      name_en: "Base Fee",
      description: "Basisgebühr für Dienstleistungen.",
      category: PriceListEntryCategory.FEE,
    },
    {
      name: "Grundbetrag Erweiterung",
      name_en: "Extension Fee",
      description: "Erweiterung der Basisgebühr.",
      category: PriceListEntryCategory.FEE,
    },
    {
      name: "Grundbetrag Umschreibung",
      name_en: "Transfer Fee",
      description: "Umschreibung der Basisgebühr.",
      category: PriceListEntryCategory.FEE,
    },
    {
      name: "Grundbetrag Aufstieg",
      name_en: "Upgrade Fee",
      description: "Aufstiegsgebühr von der Basis.",
      category: PriceListEntryCategory.FEE,
    },
    {
      name: "Grundbetrag Wiedererteilung",
      name_en: "Reissuance Fee",
      description: "Neuausstellung der Basisgebühr.",
      category: PriceListEntryCategory.FEE,
    },

    // Materials - NOT bookable
    {
      name: "Lehrmaterial",
      name_en: "Learning Materials",
      description: "Basisgebühr für Lehrmaterialien.",
      category: PriceListEntryCategory.MATERIAL,
    },

    // Practice driving - BOOKABLE
    {
      name: "Grundfahraufgabe",
      name_en: "Basic Driving Task",
      description: "Gebühr für die Grundfahraufgabe.",
      category: PriceListEntryCategory.PRACTICE,
    },
    {
      name: "Schaltstunde",
      name_en: "Manual Transmission Lesson",
      description: "Gebühr für eine Fahrstunde mit Schaltgetriebe.",
      category: PriceListEntryCategory.PRACTICE,
    },
    {
      name: "Schaltkompetenz",
      name_en: "Manual Competency Test",
      description: "Gebühr für die Feststellung der Schaltkompetenz (z.B. B197).",
      category: PriceListEntryCategory.PRACTICE,
    },
    {
      name: "Übungsfahrt",
      name_en: "Practice Drive",
      description: "Gebühr für die Übungsfahrt.",
      category: PriceListEntryCategory.PRACTICE,
    },
    {
      name: "Übungsfahrt Typ 1",
      name_en: "Practice Drive Type 1",
      description: "Gebühr für Übungsfahrt Typ 1.",
      category: PriceListEntryCategory.PRACTICE,
    },
    {
      name: "Übungsfahrt Typ 2",
      name_en: "Practice Drive Type 2",
      description: "Gebühr für Übungsfahrt Typ 2.",
      category: PriceListEntryCategory.PRACTICE,
    },
    {
      name: "Praktische Übung",
      name_en: "Practical Exercise",
      description: "Gebühr für die praktische Übung.",
      category: PriceListEntryCategory.PRACTICE,
    },
    {
      name: "Beobachtungsfahrt",
      name_en: "Observation Drive",
      description: "Gebühr für die Beobachtungsfahrt.",
      category: PriceListEntryCategory.PRACTICE,
    },
    {
      name: "Testfahrt",
      name_en: "Test Drive",
      description: "Gebühr für die Testfahrt.",
      category: PriceListEntryCategory.PRACTICE,
    },
    {
      name: "Prüfungsfahrt",
      name_en: "Exam Drive",
      description: "Gebühr für die Prüfungsfahrt.",
      category: PriceListEntryCategory.EXAM,
    },

    // Special trips - BOOKABLE
    {
      name: "Überlandfahrt",
      name_en: "Overland Drive",
      description: "Gebühr für die Überlandfahrt.",
      category: PriceListEntryCategory.SPECIAL_TRIP,
    },
    {
      name: "Autobahnfahrt",
      name_en: "Highway Drive",
      description: "Gebühr für die Autobahnfahrt.",
      category: PriceListEntryCategory.SPECIAL_TRIP,
    },
    {
      name: "Nachtfahrt/Beleuchtungsfahrt",
      name_en: "Night/Lighting Drive",
      description: "Gebühr für die Beleuchtungsfahrt.",
      category: PriceListEntryCategory.SPECIAL_TRIP,
    },

    // Theory - BOOKABLE
    {
      name: "Unterweisung",
      name_en: "Instruction",
      description: "Gebühr für die Unterweisung.",
      category: PriceListEntryCategory.THEORY,
    },
    {
      name: "Simulatorstunde",
      name_en: "Simulator Lesson",
      description: "Gebühr für eine Simulatorstunde.",
      category: PriceListEntryCategory.THEORY,
    },

    // Exams - BOOKABLE (exam preparation/scheduling)
    {
      name: "Theoretische Prüfung",
      name_en: "Theory Exam",
      description: "Gebühr für die theoretische Prüfung.",
      category: PriceListEntryCategory.EXAM,
    },
    {
      name: "Praktische Prüfung",
      name_en: "Practical Exam",
      description: "Gebühr für die praktische Prüfung.",
      category: PriceListEntryCategory.EXAM,
    },

    // TÜV Fees - NOT bookable (external fees)
    {
      name: "TÜV Gebühr Theorie",
      name_en: "TÜV Theory Fee",
      description: "Gebühr für die theoretische TÜV-Prüfung.",
      category: PriceListEntryCategory.FEE,
    },
    {
      name: "TÜV Gebühr Praxis",
      name_en: "TÜV Practical Fee",
      description: "Gebühr für die praktische TÜV-Prüfung.",
      category: PriceListEntryCategory.FEE,
    },

    // Other/Missing - NOT bookable
    {
      name: "Sonstige/Fehlstunde",
      name_en: "Other/Missed Lesson",
      description: "Sonstige Gebühr oder Fehlstunde.",
      category: PriceListEntryCategory.MISSING,
    },
    {
      name: "Retourgebühr Bank",
      name_en: "Bank Return Fee",
      description: "Gebühr für Rücküberweisungen von der Bank.",
      category: PriceListEntryCategory.FEE,
    },
    {
      name: "Sonstige Kosten",
      name_en: "Other Costs",
      description: "Sonstige Kosten, die mit der Dienstleistung verbunden sind.",
      category: PriceListEntryCategory.OTHER,
    },
  ];

  for (const entryType of entryTypes) {
    const existing = await prisma.priceListEntryType.findUnique({
      where: { name: entryType.name },
    });

    if (existing) {
      console.log(`⏭️  Price list entry type already exists: ${entryType.name}`);
      await prisma.priceListEntryType.update({
        where: { name: entryType.name },
        data: {
          description: entryType.description,
          name_en: entryType.name_en,
          category: entryType.category,
        },
      });
    } else {
      await prisma.priceListEntryType.create({
        data: {
          name: entryType.name,
          name_en: entryType.name_en,
          description: entryType.description,
          category: entryType.category,
        },
      });
      console.log(`✅ Created price list entry type: ${entryType.name}`);
    }
  }

  console.log("Price List Item Types seeded.");
}

/**
 * Main function to run all tax and pricing seeds
 */
export async function seedTaxAndPricing() {
  try {
    console.log("🌱 Seeding tax and pricing data...");

    await taxRates();
    await PriceListTypes();

    console.log("🎉 Tax and pricing seeding completed!");
  } catch (error) {
    console.error("❌ Error seeding tax and pricing:", error);
    throw error;
  }
}
