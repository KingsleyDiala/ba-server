import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function taxRates() {
  const taxRates = [
    {
      id: 1,
      rate: 19.0,
      description: "Standard 19% VAT",
      applicable_rules: "Steuerpflichtig mit 19% USt.",
    },
    {
      id: 2,
      rate: 0.0,
      description: "Tax-free under § 4 No. 21 UStG",
      applicable_rules: "Steuerfrei nach § 4 Nr. 21 UStG",
    },
    {
      id: 3,
      rate: 0.0,
      description: "Pass-through item",
      applicable_rules: "Durchlaufender Posten",
    },
    {
      id: 4,
      rate: 7.0,
      description: "Reduced tax rate",
      applicable_rules: "Ermäßigter Steuersatz",
    },
  ];

  for (const taxRate of taxRates) {
    await prisma.taxRate.upsert({
      where: { id: taxRate.id },
      update: { description: taxRate.description },
      create: {
        rate: taxRate.rate,
        description: taxRate.description,
        applicable_rules: taxRate.applicable_rules,
      },
    });
  }

  console.log("Tax rates have been seeded successfully.");
}

taxRates()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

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
      name: "Lehrmaterial Grundbetrag Fahrschulwechsel",
      description: "Basisgebühr für Lehrmaterialien während des Schulwechsels.",
    },
    {
      name: "Grundfahraufgabe",
      description: "Gebühr für die Grundfahraufgabe.",
    },
    { name: "Übungsfahrt", description: "Gebühr für die Übungsfahrt." },
    { name: "Übungsfahrt Typ 1", description: "Gebühr für Übungsfahrt Typ 1." },
    { name: "Übungsfahrt Typ 2", description: "Gebühr für Übungsfahrt Typ 2." },
    { name: "Überlandfahrt", description: "Gebühr für die Überlandfahrt." },
    { name: "Autobahnfahrt", description: "Gebühr für die Autobahnfahrt." },
    {
      name: "Beleuchtungsfahrt",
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
      description:
        "Sonstige Kosten, die mit der Dienstleistung verbunden sind.",
    },
  ];

  for (const entryType of entryTypes) {
    await prisma.priceListEntryType.upsert({
      where: { name: entryType.name },
      update: { description: entryType.description },
      create: { name: entryType.name, description: entryType.description },
    });
  }

  console.log("Price List Item Types seeded.");
}

PriceListTypes()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
