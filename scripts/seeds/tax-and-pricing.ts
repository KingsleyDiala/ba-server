import prisma from "../../src/prismaClient.js";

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
  const entryTypes = [
    { name: "Grundbetrag", description: "Basisgebühr für Dienstleistungen." },
    {
      name: "Grundbetrag Erweiterung",
      description: "Erweiterung der Basisgebühr.",
    },
    {
      name: "Grundbetrag Umschreibung",
      description: "Umschreibung der Basisgebühr.",
    },
    {
      name: "Grundbetrag Aufstieg",
      description: "Aufstiegsgebühr von der Basis.",
    },
    {
      name: "Grundbetrag Wiedererteilung",
      description: "Neuausstellung der Basisgebühr.",
    },
    {
      name: "Lehrmaterial",
      description: "Basisgebühr für Lehrmaterialien.",
    },
    {
      name: "Grundfahraufgabe",
      description: "Gebühr für die Grundfahraufgabe.",
    },
    {
      name: "Schaltstunde",
      description: "Gebühr für eine Fahrstunde mit Schaltgetriebe.",
    },
    {
      name: "Schaltkompetenz",
      description: "Gebühr für die Feststellung der Schaltkompetenz (z.B. B197).",
    },
    { name: "Übungsfahrt", description: "Gebühr für die Übungsfahrt." },
    { name: "Übungsfahrt Typ 1", description: "Gebühr für Übungsfahrt Typ 1." },
    { name: "Übungsfahrt Typ 2", description: "Gebühr für Übungsfahrt Typ 2." },
    { name: "Überlandfahrt", description: "Gebühr für die Überlandfahrt." },
    { name: "Autobahnfahrt", description: "Gebühr für die Autobahnfahrt." },
    {
      name: "Nachtfahrt/Beleuchtungsfahrt",
      description: "Gebühr für die Beleuchtungsfahrt.",
    },
    { name: "Prüfungsfahrt", description: "Gebühr für die Prüfungsfahrt." },
    { name: "Testfahrt", description: "Gebühr für die Testfahrt." },
    {
      name: "Praktische Übung",
      description: "Gebühr für die praktische Übung.",
    },
    {
      name: "Beobachtungsfahrt",
      description: "Gebühr für die Beobachtungsfahrt.",
    },
    {
      name: "Sonstige/Fehlstunde",
      description: "Sonstige Gebühr oder Fehlstunde.",
    },
    { name: "Unterweisung", description: "Gebühr für die Unterweisung." },
    {
      name: "Simulatorstunde",
      description: "Gebühr für eine Simulatorstunde.",
    },
    {
      name: "Theoretische Prüfung",
      description: "Gebühr für die theoretische Prüfung.",
    },
    {
      name: "Praktische Prüfung",
      description: "Gebühr für die praktische Prüfung.",
    },
    {
      name: "Retourgebühr Bank",
      description: "Gebühr für Rücküberweisungen von der Bank.",
    },
    {
      name: "TÜV Gebühr Theorie",
      description: "Gebühr für die theoretische TÜV-Prüfung.",
    },
    {
      name: "TÜV Gebühr Praxis",
      description: "Gebühr für die praktische TÜV-Prüfung.",
    },
    {
      name: "Sonstige Kosten",
      description: "Sonstige Kosten, die mit der Dienstleistung verbunden sind.",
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
        data: { description: entryType.description },
      });
    } else {
      await prisma.priceListEntryType.create({
        data: { name: entryType.name, description: entryType.description },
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
