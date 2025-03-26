import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
async function taxRates() {
    const taxRates = [
        {
            id: "1",
            rate: 19.0,
            description: "Standard 19% VAT",
            applicable_rules: "Steuerpflichtig mit 19% USt.",
        },
        {
            id: "2",
            rate: 0.0,
            description: "Tax-free under § 4 No. 21 UStG",
            applicable_rules: "Steuerfrei nach § 4 Nr. 21 UStG",
        },
        {
            id: "3",
            rate: 0.0,
            description: "Pass-through item",
            applicable_rules: "Durchlaufender Posten",
        },
        {
            id: "4",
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
            description: "Sonstige Kosten, die mit der Dienstleistung verbunden sind.",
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
async function seedClasses() {
    const classes = [
        {
            name: "A",
            description: "",
            category: "Motorrad",
            is_active: true,
            training_details: [
                { type: "Theorie", mandatory_hours: 16, mins_per_hour: 90 },
                { type: "Überlandfahrt", mandatory_hours: 5, mins_per_hour: 45 },
                { type: "Autobahnfahrt", mandatory_hours: 4, mins_per_hour: 45 },
                { type: "Nachtfahrt", mandatory_hours: 3, mins_per_hour: 45 },
                { type: "Grundfahraufgabe", mandatory_hours: 0, mins_per_hour: 45 },
            ],
        },
        {
            name: "A1",
            description: "",
            category: "Motorrad",
            is_active: true,
            training_details: [
                { type: "Theorie", mandatory_hours: 16, mins_per_hour: 90 },
                { type: "Überlandfahrt", mandatory_hours: 5, mins_per_hour: 45 },
                { type: "Autobahnfahrt", mandatory_hours: 4, mins_per_hour: 45 },
                { type: "Nachtfahrt", mandatory_hours: 3, mins_per_hour: 45 },
                { type: "Grundfahraufgabe", mandatory_hours: 0, mins_per_hour: 45 },
            ],
        },
        {
            name: "A2",
            description: "",
            category: "Motorrad",
            is_active: true,
            training_details: [
                { type: "Theorie", mandatory_hours: 16, mins_per_hour: 90 },
                { type: "Überlandfahrt", mandatory_hours: 5, mins_per_hour: 45 },
                { type: "Autobahnfahrt", mandatory_hours: 4, mins_per_hour: 45 },
                { type: "Nachtfahrt", mandatory_hours: 3, mins_per_hour: 45 },
                { type: "Grundfahraufgabe", mandatory_hours: 0, mins_per_hour: 45 },
            ],
        },
        {
            name: "ADR",
            description: "",
            category: "Qualifikation",
            is_active: false,
            training_details: [
                { type: "Theorie", mandatory_hours: 18, mins_per_hour: 90 }, // ADR basic course
                { type: "Praktische Übung", mandatory_hours: 2, mins_per_hour: 45 }, // Practical safety training
            ],
        },
        {
            name: "AM",
            description: "",
            category: "Motorrad",
            is_active: true,
            training_details: [
                { type: "Theorie", mandatory_hours: 14, mins_per_hour: 90 },
                { type: "Übungsfahrt", mandatory_hours: 2, mins_per_hour: 45 },
                { type: "Grundfahraufgabe", mandatory_hours: 0, mins_per_hour: 45 },
            ],
        },
        {
            name: "ASF",
            description: "",
            category: "Seminar",
            is_active: true,
            training_details: [
                { type: "Theorie", mandatory_hours: 8, mins_per_hour: 90 }, // Aufbauseminar für Fahranfänger
                { type: "Beobachtungsfahrt", mandatory_hours: 1, mins_per_hour: 45 },
            ],
        },
        {
            name: "B",
            description: "B Klasse",
            category: "PKW",
            is_active: true,
            training_details: [
                { type: "Autobahnfahrt", mandatory_hours: 3, mins_per_hour: 0 },
                { type: "Theorie", mandatory_hours: 12, mins_per_hour: 0 },
                { type: "Überlandfahrt", mandatory_hours: 5, mins_per_hour: 0 },
                { type: "Nachtfahrt", mandatory_hours: 3, mins_per_hour: 0 },
                { type: "Fehlstunde", mandatory_hours: 0, mins_per_hour: 0 },
                { type: "Grundfahraufgabe", mandatory_hours: 2, mins_per_hour: 0 },
            ],
        },
        {
            name: "B196",
            description: "",
            category: "Motorrad",
            is_active: true,
            training_details: [
                { type: "Autobahnfahrt", mandatory_hours: 3, mins_per_hour: 90 },
                { type: "Grundfahraufgabe", mandatory_hours: 2, mins_per_hour: 90 },
                { type: "Übungsfahrt", mandatory_hours: 3, mins_per_hour: 90 },
                { type: "Theorie", mandatory_hours: 4, mins_per_hour: 90 },
            ],
        },
        {
            name: "B197",
            description: "",
            category: "PKW",
            is_active: true,
            training_details: [
                { type: "Schaltstunde", mandatory_hours: 10, mins_per_hour: 0 },
                { type: "Fehlstunde", mandatory_hours: 0, mins_per_hour: 0 },
                { type: "Theorie", mandatory_hours: 14, mins_per_hour: 0 },
                { type: "Autobahnfahrt", mandatory_hours: 4, mins_per_hour: 0 },
                { type: "Überlandfahrt", mandatory_hours: 5, mins_per_hour: 0 },
                { type: "Nachtfahrt", mandatory_hours: 3, mins_per_hour: 0 },
                { type: "Grundfahraufgabe", mandatory_hours: 0, mins_per_hour: 0 },
            ],
        },
        {
            name: "B96",
            description: "",
            category: "PKW",
            is_active: true,
            training_details: [
                { type: "Theorie", mandatory_hours: 7, mins_per_hour: 90 }, // Trailer training
                { type: "Übungsfahrt", mandatory_hours: 3, mins_per_hour: 45 },
                { type: "Grundfahraufgabe", mandatory_hours: 1, mins_per_hour: 45 },
            ],
        },
        {
            name: "BA",
            description: "",
            category: "PKW",
            is_active: true,
            training_details: [
                { type: "Theorie", mandatory_hours: 14, mins_per_hour: 90 },
                { type: "Überlandfahrt", mandatory_hours: 5, mins_per_hour: 45 },
                { type: "Autobahnfahrt", mandatory_hours: 4, mins_per_hour: 45 },
                { type: "Nachtfahrt", mandatory_hours: 3, mins_per_hour: 45 },
                { type: "Grundfahraufgabe", mandatory_hours: 2, mins_per_hour: 45 },
            ],
        },
        {
            name: "BE",
            description: "",
            category: "PKW",
            is_active: true,
            training_details: [
                { type: "Theorie", mandatory_hours: 10, mins_per_hour: 90 },
                { type: "Überlandfahrt", mandatory_hours: 3, mins_per_hour: 45 },
                { type: "Autobahnfahrt", mandatory_hours: 2, mins_per_hour: 45 },
                { type: "Nachtfahrt", mandatory_hours: 1, mins_per_hour: 45 },
                { type: "Grundfahraufgabe", mandatory_hours: 1, mins_per_hour: 45 },
            ],
        },
        {
            name: "BF17",
            description: "",
            category: "PKW",
            is_active: true,
            training_details: [
                { type: "Theorie", mandatory_hours: 14, mins_per_hour: 90 },
                { type: "Überlandfahrt", mandatory_hours: 5, mins_per_hour: 45 },
                { type: "Autobahnfahrt", mandatory_hours: 4, mins_per_hour: 45 },
                { type: "Nachtfahrt", mandatory_hours: 3, mins_per_hour: 45 },
                { type: "Grundfahraufgabe", mandatory_hours: 2, mins_per_hour: 45 },
            ],
        },
        {
            name: "BOTE",
            description: "",
            category: "Seminar",
            is_active: true,
            training_details: [
                { type: "Theorie", mandatory_hours: 10, mins_per_hour: 90 }, // Boating seminar
                { type: "Praktische Übung", mandatory_hours: 2, mins_per_hour: 45 },
            ],
        },
        {
            name: "BSP",
            description: "",
            category: "Boot",
            is_active: false,
            training_details: [
                { type: "Theorie", mandatory_hours: 12, mins_per_hour: 90 },
                { type: "Übungsfahrt", mandatory_hours: 2, mins_per_hour: 45 },
                { type: "Grundfahraufgabe", mandatory_hours: 0, mins_per_hour: 45 },
            ],
        },
        {
            name: "C",
            description: "",
            category: "LKW",
            is_active: true,
            training_details: [
                { type: "Theorie", mandatory_hours: 20, mins_per_hour: 90 },
                { type: "Überlandfahrt", mandatory_hours: 5, mins_per_hour: 45 },
                { type: "Autobahnfahrt", mandatory_hours: 4, mins_per_hour: 45 },
                { type: "Nachtfahrt", mandatory_hours: 2, mins_per_hour: 45 },
                { type: "Grundfahraufgabe", mandatory_hours: 2, mins_per_hour: 45 },
            ],
        },
        {
            name: "C1",
            description: "",
            category: "LKW",
            is_active: true,
            training_details: [
                { type: "Theorie", mandatory_hours: 16, mins_per_hour: 90 },
                { type: "Überlandfahrt", mandatory_hours: 3, mins_per_hour: 45 },
                { type: "Autobahnfahrt", mandatory_hours: 2, mins_per_hour: 45 },
                { type: "Nachtfahrt", mandatory_hours: 1, mins_per_hour: 45 },
                { type: "Grundfahraufgabe", mandatory_hours: 1, mins_per_hour: 45 },
            ],
        },
        {
            name: "C1E",
            description: "",
            category: "LKW",
            is_active: true,
            training_details: [
                { type: "Theorie", mandatory_hours: 12, mins_per_hour: 90 },
                { type: "Überlandfahrt", mandatory_hours: 3, mins_per_hour: 45 },
                { type: "Autobahnfahrt", mandatory_hours: 2, mins_per_hour: 45 },
                { type: "Grundfahraufgabe", mandatory_hours: 1, mins_per_hour: 45 },
            ],
        },
        {
            name: "CE",
            description: "",
            category: "LKW",
            is_active: true,
            training_details: [
                { type: "Theorie", mandatory_hours: 16, mins_per_hour: 90 },
                { type: "Überlandfahrt", mandatory_hours: 5, mins_per_hour: 45 },
                { type: "Autobahnfahrt", mandatory_hours: 4, mins_per_hour: 45 },
                { type: "Grundfahraufgabe", mandatory_hours: 2, mins_per_hour: 45 },
            ],
        },
        {
            name: "D",
            description: "",
            category: "Bus",
            is_active: true,
            training_details: [
                { type: "Theorie", mandatory_hours: 20, mins_per_hour: 90 },
                { type: "Überlandfahrt", mandatory_hours: 6, mins_per_hour: 45 },
                { type: "Autobahnfahrt", mandatory_hours: 4, mins_per_hour: 45 },
                { type: "Nachtfahrt", mandatory_hours: 2, mins_per_hour: 45 },
                { type: "Grundfahraufgabe", mandatory_hours: 2, mins_per_hour: 45 },
            ],
        },
        {
            name: "D-A1/A3",
            description: "",
            category: "Drohne",
            is_active: false,
            training_details: [
                { type: "Theorie", mandatory_hours: 4, mins_per_hour: 90 }, // Drone A1/A3 certificate
                { type: "Praktische Übung", mandatory_hours: 1, mins_per_hour: 45 },
            ],
        },
        {
            name: "D-A2",
            description: "",
            category: "Drohne",
            is_active: false,
            training_details: [
                { type: "Theorie", mandatory_hours: 6, mins_per_hour: 90 }, // Drone A2 certificate
                { type: "Praktische Übung", mandatory_hours: 2, mins_per_hour: 45 },
            ],
        },
        {
            name: "D1",
            description: "",
            category: "Bus",
            is_active: true,
            training_details: [
                { type: "Theorie", mandatory_hours: 16, mins_per_hour: 90 },
                { type: "Überlandfahrt", mandatory_hours: 4, mins_per_hour: 45 },
                { type: "Autobahnfahrt", mandatory_hours: 3, mins_per_hour: 45 },
                { type: "Nachtfahrt", mandatory_hours: 1, mins_per_hour: 45 },
                { type: "Grundfahraufgabe", mandatory_hours: 1, mins_per_hour: 45 },
            ],
        },
        {
            name: "D1E",
            description: "",
            category: "Bus",
            is_active: true,
            training_details: [
                { type: "Theorie", mandatory_hours: 12, mins_per_hour: 90 },
                { type: "Überlandfahrt", mandatory_hours: 3, mins_per_hour: 45 },
                { type: "Autobahnfahrt", mandatory_hours: 2, mins_per_hour: 45 },
                { type: "Grundfahraufgabe", mandatory_hours: 1, mins_per_hour: 45 },
            ],
        },
        {
            name: "DE",
            description: "",
            category: "Bus",
            is_active: true,
            training_details: [
                { type: "Theorie", mandatory_hours: 16, mins_per_hour: 90 },
                { type: "Überlandfahrt", mandatory_hours: 5, mins_per_hour: 45 },
                { type: "Autobahnfahrt", mandatory_hours: 4, mins_per_hour: 45 },
                { type: "Grundfahraufgabe", mandatory_hours: 2, mins_per_hour: 45 },
            ],
        },
        {
            name: "ECO",
            description: "",
            category: "Qualifikation",
            is_active: false,
            training_details: [
                { type: "Theorie", mandatory_hours: 10, mins_per_hour: 90 }, // Eco-training
                { type: "Praktische Übung", mandatory_hours: 2, mins_per_hour: 45 },
            ],
        },
        {
            name: "EH",
            description: "",
            category: "Seminar",
            is_active: true,
            training_details: [
                { type: "Theorie", mandatory_hours: 8, mins_per_hour: 90 }, // First aid course
            ],
        },
        {
            name: "ERDB.",
            description: "",
            category: "Qualifikation",
            is_active: false,
            training_details: [
                { type: "Theorie", mandatory_hours: 12, mins_per_hour: 90 }, // Earth-moving equipment
                { type: "Praktische Übung", mandatory_hours: 4, mins_per_hour: 45 },
            ],
        },
        {
            name: "FES",
            description: "",
            category: "Seminar",
            is_active: true,
            training_details: [
                { type: "Theorie", mandatory_hours: 8, mins_per_hour: 90 }, // Fahreignungsseminar
                { type: "Beobachtungsfahrt", mandatory_hours: 1, mins_per_hour: 45 },
            ],
        },
        {
            name: "GQC",
            description: "",
            category: "LKW",
            is_active: true,
            training_details: [
                { type: "Theorie", mandatory_hours: 35, mins_per_hour: 90 }, // Grundqualifikation C
                { type: "Praktische Übung", mandatory_hours: 5, mins_per_hour: 45 },
            ],
        },
        {
            name: "GWD",
            description: "",
            category: "Bus",
            is_active: true,
            training_details: [
                { type: "Theorie", mandatory_hours: 35, mins_per_hour: 90 }, // Grundqualifikation D
                { type: "Praktische Übung", mandatory_hours: 5, mins_per_hour: 45 },
            ],
        },
        {
            name: "HUBA.",
            description: "",
            category: "Qualifikation",
            is_active: false,
            training_details: [
                { type: "Theorie", mandatory_hours: 12, mins_per_hour: 90 }, // Lifting platforms
                { type: "Praktische Übung", mandatory_hours: 4, mins_per_hour: 45 },
            ],
        },
        {
            name: "L",
            description: "",
            category: "Traktor",
            is_active: true,
            training_details: [
                { type: "Theorie", mandatory_hours: 12, mins_per_hour: 90 },
                { type: "Übungsfahrt", mandatory_hours: 2, mins_per_hour: 45 },
                { type: "Grundfahraufgabe", mandatory_hours: 1, mins_per_hour: 45 },
            ],
        },
        {
            name: "LADE",
            description: "",
            category: "Qualifikation",
            is_active: false,
            training_details: [
                { type: "Theorie", mandatory_hours: 10, mins_per_hour: 90 }, // Loading equipment
                { type: "Praktische Übung", mandatory_hours: 3, mins_per_hour: 45 },
            ],
        },
        {
            name: "LASI.",
            description: "",
            category: "Qualifikation",
            is_active: false,
            training_details: [
                { type: "Theorie", mandatory_hours: 14, mins_per_hour: 90 }, // Load securing
                { type: "Praktische Übung", mandatory_hours: 2, mins_per_hour: 45 },
            ],
        },
        {
            name: "LRC",
            description: "",
            category: "Boot",
            is_active: false,
            training_details: [
                { type: "Theorie", mandatory_hours: 10, mins_per_hour: 90 }, // Long Range Certificate
                { type: "Praktische Übung", mandatory_hours: 1, mins_per_hour: 45 },
            ],
        },
        {
            name: "MO",
            description: "",
            category: "Motorrad",
            is_active: true,
            training_details: [
                { type: "Theorie", mandatory_hours: 12, mins_per_hour: 90 },
                { type: "Übungsfahrt", mandatory_hours: 2, mins_per_hour: 45 },
                { type: "Grundfahraufgabe", mandatory_hours: 0, mins_per_hour: 45 },
            ],
        },
        {
            name: "MPU",
            description: "",
            category: "Seminar",
            is_active: true,
            training_details: [
                { type: "Theorie", mandatory_hours: 10, mins_per_hour: 90 }, // Medizinisch-Psychologische Untersuchung prep
                { type: "Beobachtungsfahrt", mandatory_hours: 1, mins_per_hour: 45 },
            ],
        },
        {
            name: "PERFI",
            description: "",
            category: "Qualifikation",
            is_active: false,
            training_details: [
                { type: "Theorie", mandatory_hours: 35, mins_per_hour: 90 }, // Perfektionierung
                { type: "Praktische Übung", mandatory_hours: 5, mins_per_hour: 45 },
            ],
        },
        {
            name: "S",
            description: "",
            category: "Sonstiges",
            is_active: false,
            training_details: [
                { type: "Theorie", mandatory_hours: 4, mins_per_hour: 90 }, // Generic "other" training
                { type: "Praktische Übung", mandatory_hours: 1, mins_per_hour: 45 },
            ],
        },
        {
            name: "SBF-B",
            description: "",
            category: "Boot",
            is_active: false,
            training_details: [
                { type: "Theorie", mandatory_hours: 10, mins_per_hour: 90 },
                { type: "Übungsfahrt", mandatory_hours: 1, mins_per_hour: 90 },
                { type: "Grundfahraufgabe", mandatory_hours: 0, mins_per_hour: 45 },
            ],
        },
        {
            name: "SBFS",
            description: "",
            category: "Boot",
            is_active: false,
            training_details: [
                { type: "Theorie", mandatory_hours: 12, mins_per_hour: 90 }, // Sportbootführerschein See
                { type: "Übungsfahrt", mandatory_hours: 2, mins_per_hour: 45 },
                { type: "Grundfahraufgabe", mandatory_hours: 0, mins_per_hour: 45 },
            ],
        },
        {
            name: "SON",
            description: "",
            category: "Sonstiges",
            is_active: false,
            training_details: [
                { type: "Theorie", mandatory_hours: 4, mins_per_hour: 90 }, // Generic "other" training
                { type: "Praktische Übung", mandatory_hours: 1, mins_per_hour: 45 },
            ],
        },
        {
            name: "SRC",
            description: "",
            category: "Qualifikation",
            is_active: false,
            training_details: [
                { type: "Theorie", mandatory_hours: 8, mins_per_hour: 90 }, // Short Range Certificate
                { type: "Praktische Übung", mandatory_hours: 1, mins_per_hour: 45 },
            ],
        },
        {
            name: "STAP.",
            description: "",
            category: "Qualifikation",
            is_active: false,
            training_details: [
                { type: "Theorie", mandatory_hours: 12, mins_per_hour: 90 }, // Stapler (forklift)
                { type: "Praktische Übung", mandatory_hours: 4, mins_per_hour: 45 },
            ],
        },
        {
            name: "T",
            description: "",
            category: "Traktor",
            is_active: true,
            training_details: [
                { type: "Theorie", mandatory_hours: 14, mins_per_hour: 90 },
                { type: "Übungsfahrt", mandatory_hours: 3, mins_per_hour: 45 },
                { type: "Grundfahraufgabe", mandatory_hours: 1, mins_per_hour: 45 },
            ],
        },
        {
            name: "UBI",
            description: "",
            category: "Boot",
            is_active: false,
            training_details: [
                { type: "Theorie", mandatory_hours: 8, mins_per_hour: 90 }, // UBI radio certificate
                { type: "Praktische Übung", mandatory_hours: 1, mins_per_hour: 45 },
            ],
        },
    ];
    for (const classData of classes) {
        await prisma.class.upsert({
            where: { name: classData.name },
            update: {
                description: classData.description,
                category: classData.category,
                is_active: classData.is_active,
            },
            create: {
                name: classData.name,
                description: classData.description,
                category: classData.category,
                is_active: classData.is_active,
                training_details: {
                    create: classData.training_details.map((detail) => ({
                        type: detail.type,
                        mandatory_hours: detail.mandatory_hours,
                        mins_per_hour: detail.mins_per_hour,
                    })),
                },
            },
        });
    }
    console.log("Classes and Training Details seeded.");
}
async function seedPaymentMethods() {
    const paymentMethods = [
        {
            name: "Banküberweisung",
            description: "Eine formelle Zahlungsaufforderung mit Angaben zu Dienstleistungen, Kosten, Steuern und Zahlungsbedingungen. Enthält Aussteller/Empfänger, Rechnungsnummer, Datum, Kostenaufstellung, Mehrwertsteuer (falls zutreffend) und Zahlungsfrist. Zahlung per Banküberweisung.",
            is_active: true,
        },
        {
            name: "Bargeld (Kasse)",
            description: "Ein Zahlungsmittel für direkte Transaktionen, bei dem Bargeld sofort gegen Dienstleistungen getauscht wird. Es erfordert keine Bankverbindung und wird häufig für kleinere Beträge genutzt.",
            is_active: true,
        },
        {
            name: "Karte (Kasse)",
            description: "Ein Zahlungsbeleg für Kartenzahlungen an der Kasse. Er enthält Informationen zum Händler, Datum, Uhrzeit, Betrag, Zahlungsart und ggf. eine Transaktionsnummer.",
            is_active: true,
        },
        {
            name: "Kreditkarte",
            description: "Ein Zahlungsmittel für direkte Transaktionen, bei dem Bargeld sofort gegen Dienstleistungen getauscht wird.",
            is_active: true,
        },
        {
            name: "Paypal",
            description: "PayPal ermöglicht das einfache Erstellen und Versenden von Rechnungen sowie sichere Online-Zahlungen.",
            is_active: false,
        },
        {
            name: "Rechnung",
            description: "Eine formelle Zahlungsaufforderung, in der Dienstleistungen, Kosten, Steuern und Zahlungsbedingungen aufgeführt sind. Sie enthält Angaben zum Aussteller/Empfänger, Rechnungsnummer, Datum, Kostenaufstellung, Mehrwertsteuer (falls zutreffend) und eine Zahlungsfrist.",
            is_active: true,
        },
    ];
    for (const paymentMethod of paymentMethods) {
        await prisma.studentPaymentMethod.upsert({
            where: { name: paymentMethod.name }, // Use `name` as the unique identifier
            update: {
                description: paymentMethod.description,
                is_active: paymentMethod.is_active,
            },
            create: {
                name: paymentMethod.name,
                description: paymentMethod.description,
                is_active: paymentMethod.is_active,
            },
        });
    }
    console.log("Payment Methods seeded.");
}
async function seedBranches() {
    const branches = [
        {
            name: "Artern Niederlassung",
            address: "Kachstedter Straße 4",
            city: "Artern",
            postcode: "406556", // Note: This seems unusually long; typical German postcode is 5 digits (e.g., "06556")
            country: "Deutschland",
            is_active: true,
        },
        {
            name: "Bad Frankenhausen Niederlassung",
            address: "Klosterstraße 14",
            city: "Bad Frankenhausen",
            postcode: "06567",
            country: "Deutschland",
            is_active: true,
        },
        {
            name: "Erfurt Niederlassung",
            address: "Stotternheimer Str. 70",
            city: "Erfurt",
            postcode: "99098",
            country: "Deutschland",
            is_active: true,
        },
        {
            name: "Schlossvipach Niederlassung",
            address: "Lange Str. 20",
            city: "Schloßvippach",
            postcode: "99195",
            country: "Deutschland",
            is_active: true,
        },
        {
            name: "Sömmerda",
            address: "Weissenseerstraße 52",
            city: "Großbrembach",
            postcode: "99610",
            country: "Deutschland",
            is_active: true,
        },
    ];
    for (const branch of branches) {
        await prisma.branch.upsert({
            where: { name: branch.name }, // Use `name` as the unique identifier
            update: {
                address: branch.address,
                city: branch.city,
                postcode: branch.postcode,
                country: branch.country,
                is_active: branch.is_active,
            },
            create: {
                name: branch.name,
                address: branch.address,
                city: branch.city,
                postcode: branch.postcode,
                country: branch.country,
                is_active: branch.is_active,
            },
        });
    }
    console.log("Branches seeded.");
}
async function seedVehicles() {
    const vehiclesData = [
        {
            id: "88442",
            name: "Anhänger",
            license_plate: "BF II 4711",
            chassis_no: "",
            transmission: "Automatik",
            status: "Aktiv",
            created_at: new Date("2024-04-17T17:06:49.012Z"),
            deleted_at: null,
            archived_at: null,
            classes: [],
        },
        {
            id: "86218",
            name: "Anhänger BE",
            license_plate: "EF BA 45",
            chassis_no: "",
            transmission: "Schaltung",
            status: "Aktiv",
            created_at: new Date("2024-04-17T17:09:29.067Z"),
            deleted_at: null,
            archived_at: null,
            classes: [],
        },
        {
            id: "46460",
            name: "Ford Focus (blau grau) 676",
            license_plate: "EF BA 676",
            chassis_no: "",
            transmission: "Schaltung",
            status: "Aktiv",
            created_at: new Date("2024-04-17T17:10:57.235Z"),
            deleted_at: null,
            archived_at: null,
            classes: [],
        },
        {
            id: "76780",
            name: "Ford Focus (blau-grau) 382",
            license_plate: " EF BA 382",
            chassis_no: "07",
            transmission: "Schaltung",
            status: "Aktiv",
            created_at: new Date("2024-04-17T17:13:48.895Z"),
            deleted_at: null,
            archived_at: null,
            classes: [],
        },
        {
            id: "35923",
            name: "Ford Focus (hellblau)",
            license_plate: "EF BA 646",
            chassis_no: "",
            transmission: "Automatik",
            status: "Beschädigt",
            created_at: new Date("2024-04-17T17:29:04.594Z"),
            deleted_at: null,
            archived_at: null,
            classes: [],
        },
        {
            id: "21544",
            name: "Ford Focus 1",
            license_plate: "EF BA 636",
            chassis_no: "",
            transmission: "Schaltung",
            status: "Aktiv",
            created_at: new Date("2024-04-17T17:36:59.098Z"),
            deleted_at: null,
            archived_at: null,
            classes: [],
        },
        {
            id: "70070",
            name: "Ford Focus 626",
            license_plate: "EF BA 626",
            chassis_no: "",
            transmission: "Schaltung",
            status: "Reserviert",
            created_at: new Date("2024-04-17T17:38:42.690Z"),
            deleted_at: null,
            archived_at: null,
            classes: [],
        },
        {
            id: "03480",
            name: "Ford Focus Schalter 161",
            license_plate: "EF BA 161",
            chassis_no: "15",
            transmission: "Schaltung",
            status: "Aktiv",
            created_at: new Date("2024-04-17T17:39:26.340Z"),
            deleted_at: null,
            archived_at: null,
            classes: [],
        },
        {
            id: "87126",
            name: "Ford Focus Weiß",
            license_plate: " EF BA 616",
            chassis_no: "13",
            transmission: "Automatik",
            status: "Aktiv",
            created_at: new Date("2024-04-17T17:41:18.870Z"),
            deleted_at: null,
            archived_at: null,
            classes: [],
        },
        {
            id: "79219",
            name: "Ford Kuga",
            license_plate: " EF BA 185",
            chassis_no: "03",
            transmission: "Automatik",
            status: "Aktiv",
            created_at: new Date("2024-04-17T17:43:01.162Z"),
            deleted_at: null,
            archived_at: null,
            classes: [],
        },
        {
            id: "42767",
            name: "Ford Kuga Hybrid",
            license_plate: "EF BA 242",
            chassis_no: "",
            transmission: "Automatik",
            status: "Aktiv",
            created_at: new Date("2024-04-17T17:43:55.476Z"),
            deleted_at: null,
            archived_at: null,
            classes: [],
        },
        {
            id: "43189",
            name: "Honda",
            license_plate: " EF CU 47",
            chassis_no: "",
            transmission: "Schaltung",
            status: "Aktiv",
            created_at: new Date("2024-04-17T17:44:38.060Z"),
            deleted_at: null,
            archived_at: null,
            classes: [],
        },
        {
            id: "54963",
            name: "Honda A1",
            license_plate: "EF CU 47",
            chassis_no: "",
            transmission: "Schaltung",
            status: "Inaktiv",
            created_at: new Date("2024-04-17T17:45:18.814Z"),
            deleted_at: null,
            archived_at: null,
            classes: [],
        },
        {
            id: "19668",
            name: "IVECO, 1A3C",
            license_plate: "EF BA 923",
            chassis_no: "16",
            transmission: "Automatik",
            status: "Aktiv",
            created_at: new Date("2024-04-17T17:46:07.228Z"),
            deleted_at: null,
            archived_at: null,
            classes: [],
        },
    ];
    // Upsert vehicles and their relationships
    for (const vehicle of vehiclesData) {
        await prisma.vehicle.upsert({
            where: { id: vehicle.id },
            update: {
                name: vehicle.name,
                license_plate: vehicle.license_plate,
                chassis_no: vehicle.chassis_no,
                transmission: vehicle.transmission,
                status: vehicle.status,
                created_at: vehicle.created_at,
                deleted_at: vehicle.deleted_at,
                archived_at: vehicle.archived_at,
            },
            create: {
                id: vehicle.id,
                name: vehicle.name,
                license_plate: vehicle.license_plate,
                chassis_no: vehicle.chassis_no,
                transmission: vehicle.transmission,
                status: vehicle.status,
                created_at: vehicle.created_at,
                deleted_at: vehicle.deleted_at,
                archived_at: vehicle.archived_at,
            },
        });
    }
    console.log("Vehicles seeded successfully!");
}
async function main() {
    await taxRates();
    await PriceListTypes();
    await seedClasses();
    await seedPaymentMethods();
    await seedBranches();
    await seedVehicles();
}
main()
    .catch((e) => {
    console.error(e);
    process.exit(1);
})
    .finally(async () => {
    await prisma.$disconnect();
});
//# sourceMappingURL=seed.js.map