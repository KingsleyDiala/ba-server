import {
  PrismaClient,
  VehicleStatus,
  TrainingHoursType,
  CreditRuleType,
  EntityType,
  Day,
  StudentStatus,
  InstructorStatus,
  TrainingCourseStatus,
  TrainingAppointmentStatus,
  LessonStatus,
  InvoiceStatus,
  InvoiceType,
  PaymentType,
  AttendanceStatus,
  TrainingProgressStatus,
} from "@prisma/client";
import {
  PERMISSIONS,
  PERMISSION_CATEGORIES,
  PERMISSION_DESCRIPTIONS,
  ROLE_DEFINITIONS,
  getPermissionCategory,
} from "../src/constants/rbac";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

// ============================================================================
// SEED MODE CONFIGURATION
// ============================================================================
// SEED_MODE controls what gets seeded:
//   "base"  = Only configuration/lookup data (safe for production)
//   "demo"  = Base + demo entities + operational data (for staging/dev)
//
// SEED_ADMIN_EMAIL    = Admin account email (default: from env or fallback)
// SEED_ADMIN_PASSWORD = Admin account password (default: "@nMeldung2022")
// ============================================================================
const SEED_MODE = process.env.SEED_MODE || "demo";
const SEED_ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL || "dialakingsley2@gmail.com";
const SEED_ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || "@nMeldung2022";

// ============================================================================
// RBAC SEEDING (Roles & Permissions)
// ============================================================================

async function seedPermissions() {
  console.log("Seeding permissions...");

  let created = 0;
  let updated = 0;

  for (const [permName, permValue] of Object.entries(PERMISSIONS)) {
    const category = getPermissionCategory(permValue);
    const description = PERMISSION_DESCRIPTIONS[permValue as keyof typeof PERMISSION_DESCRIPTIONS];

    const existing = await prisma.permission.findUnique({
      where: { name: permValue },
    });

    if (existing) {
      // Update existing permission
      await prisma.permission.update({
        where: { id: existing.id },
        data: {
          description,
          category,
          deleted_at: null, // Restore if soft-deleted
        },
      });
      updated++;
    } else {
      // Create new permission
      await prisma.permission.create({
        data: {
          name: permValue,
          description,
          category,
        },
      });
      created++;
    }
  }

  console.log(`Permissions: ${created} created, ${updated} updated.`);
}

async function seedRoles() {
  console.log("Seeding roles...");

  let created = 0;
  let updated = 0;

  for (const roleDef of ROLE_DEFINITIONS) {
    const existing = await prisma.role.findUnique({
      where: { name: roleDef.name },
    });

    if (existing) {
      // Update existing role
      await prisma.role.update({
        where: { id: existing.id },
        data: {
          description: roleDef.description,
          is_system: roleDef.isSystem,
          deleted_at: null, // Restore if soft-deleted
        },
      });
      updated++;
    } else {
      // Create new role
      await prisma.role.create({
        data: {
          name: roleDef.name,
          description: roleDef.description,
          is_system: roleDef.isSystem,
        },
      });
      created++;
    }
  }

  console.log(`Roles: ${created} created, ${updated} updated.`);
}

async function seedRolePermissions() {
  console.log("Seeding role-permission mappings...");

  let created = 0;
  let skipped = 0;

  for (const roleDef of ROLE_DEFINITIONS) {
    // Get role from DB
    const role = await prisma.role.findUnique({
      where: { name: roleDef.name },
    });

    if (!role) {
      console.warn(`Role ${roleDef.name} not found, skipping permissions`);
      continue;
    }

    // Get all current permissions for this role
    const existingMappings = await prisma.rolePermission.findMany({
      where: { role_id: role.id, deleted_at: null },
      select: { permission_id: true },
    });
    const existingPermIds = new Set(existingMappings.map(m => m.permission_id));

    // Add missing permissions
    for (const permName of roleDef.permissions) {
      const permission = await prisma.permission.findUnique({
        where: { name: permName },
      });

      if (!permission) {
        console.warn(`Permission ${permName} not found, skipping`);
        continue;
      }

      if (existingPermIds.has(permission.id)) {
        skipped++;
        continue;
      }

      // Check if soft-deleted mapping exists
      const softDeleted = await prisma.rolePermission.findFirst({
        where: {
          role_id: role.id,
          permission_id: permission.id,
          deleted_at: { not: null },
        },
      });

      if (softDeleted) {
        // Restore soft-deleted mapping
        await prisma.rolePermission.update({
          where: { id: softDeleted.id },
          data: { deleted_at: null },
        });
      } else {
        // Create new mapping
        await prisma.rolePermission.create({
          data: {
            role_id: role.id,
            permission_id: permission.id,
          },
        });
      }
      created++;
    }
  }

  console.log(`Role-permission mappings: ${created} created, ${skipped} already exist.`);
}

async function seedRBAC() {
  console.log("\n=== Seeding RBAC System ===");
  await seedPermissions();
  await seedRoles();
  await seedRolePermissions();
  console.log("=== RBAC Seeding Complete ===\n");
}

async function assignSuperAdminToAccount(email: string) {
  console.log(`Checking SUPER_ADMIN assignment for ${email}...`);

  const account = await prisma.account.findUnique({
    where: { email },
    include: { account_roles: { include: { role: true } } },
  });

  if (!account) {
    console.log(`Account ${email} not found, skipping SUPER_ADMIN assignment.`);
    return;
  }

  const superAdminRole = await prisma.role.findUnique({
    where: { name: "SUPER_ADMIN" },
  });

  if (!superAdminRole) {
    console.error("SUPER_ADMIN role not found!");
    return;
  }

  const hasRole = account.account_roles.some(
    ar => ar.role.name === "SUPER_ADMIN" && ar.deleted_at === null
  );

  if (hasRole) {
    console.log(`Account ${email} already has SUPER_ADMIN role.`);
    return;
  }

  await prisma.accountRole.create({
    data: {
      account_id: account.id,
      role_id: superAdminRole.id,
    },
  });

  console.log(`Assigned SUPER_ADMIN role to ${email}.`);
}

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
      name: "PRACTICAL",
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
    { name: "SPECIAL_RURAL", description: "Gebühr für die Überlandfahrt." },
    { name: "SPECIAL_HIGHWAY", description: "Gebühr für die Autobahnfahrt." },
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
    await prisma.priceListEntryType.upsert({
      where: { name: entryType.name },
      update: { description: entryType.description },
      create: { name: entryType.name, description: entryType.description },
    });
  }

  console.log("Price List Item Types seeded.");
}

interface ClassSeedData {
  name: string;
  description: string;
  category: string;
  is_active: boolean;
  training_details: {
    type: TrainingHoursType;
    mandatory_hours: number;
    mins_per_hour: number;
  }[];
  chapters: {
    name: string;
    description: string;
  }[];
}

async function seedClasses() {
  const classes: ClassSeedData[] = [
    {
      name: "A",
      description: "Motorradführerschein für unbegrenzte Leistung",
      category: "Motorrad",
      is_active: true,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 16, mins_per_hour: 90 },
        { type: TrainingHoursType.SPECIAL_RURAL, mandatory_hours: 5, mins_per_hour: 45 },
        { type: TrainingHoursType.SPECIAL_HIGHWAY, mandatory_hours: 4, mins_per_hour: 45 },
        { type: TrainingHoursType.SPECIAL_NIGHT, mandatory_hours: 3, mins_per_hour: 45 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 0, mins_per_hour: 45 },
      ],
      chapters: [
        // Basic (12)
        {
          name: "Persönliche Voraussetzungen",
          description: "Fitness, Alkohol, Drogen",
        },
        {
          name: "Risikofaktoren",
          description: "Ablenkung, Müdigkeit, Risikobewertung",
        },
        {
          name: "Verkehrsrecht",
          description: "Gesetze, Haftung, Versicherung",
        },
        {
          name: "Verkehrszeichen",
          description: "Warn-, Vorschrift-, Hinweiszeichen",
        },
        { name: "Vorfahrtsregeln", description: "Kreuzungen, Vorfahrtstraßen" },
        {
          name: "Geschwindigkeit und Abstand",
          description: "Tempolimits, Sicherheitsabstand",
        },
        {
          name: "Andere Verkehrsteilnehmer",
          description: "Fußgänger, Radfahrer, Einsatzfahrzeuge",
        },
        {
          name: "Fahrtechniken",
          description: "Überholen, Abbiegen, Spurwechsel",
        },
        { name: "Fahrzeugtechnik", description: "Bremsen, Reifen, Lichter" },
        {
          name: "Umweltbewusstes Fahren",
          description: "Kraftstoffeffizienz, Emissionen",
        },
        {
          name: "Unfallverhalten",
          description: "Erste Hilfe, Unfallsicherung",
        },
        {
          name: "Besondere Situationen",
          description: "Nacht, Regen, Autobahn",
        },
        // Class A-Specific (4)
        { name: "Motorradbedienung", description: "Lenken, Bremsen, Schalten" },
        { name: "Sicherheitsausrüstung", description: "Helm, Schutzkleidung" },
        { name: "Kurvenfahrtechnik", description: "Neigung, Geschwindigkeit" },
        { name: "Motorradwartung", description: "Kette, Bremsen, Öl" },
      ],
    },
    {
      name: "A1",
      description: "Motorradführerschein bis 125 cm³",
      category: "Motorrad",
      is_active: true,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 16, mins_per_hour: 90 },
        { type: TrainingHoursType.SPECIAL_RURAL, mandatory_hours: 5, mins_per_hour: 45 },
        { type: TrainingHoursType.SPECIAL_HIGHWAY, mandatory_hours: 4, mins_per_hour: 45 },
        { type: TrainingHoursType.SPECIAL_NIGHT, mandatory_hours: 3, mins_per_hour: 45 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 0, mins_per_hour: 45 },
      ],
      chapters: [
        // Same as Class A (12 basic + 4 specific)
        {
          name: "Persönliche Voraussetzungen",
          description: "Fitness, Alkohol, Drogen",
        },
        {
          name: "Risikofaktoren",
          description: "Ablenkung, Müdigkeit, Risikobewertung",
        },
        {
          name: "Verkehrsrecht",
          description: "Gesetze, Haftung, Versicherung",
        },
        {
          name: "Verkehrszeichen",
          description: "Warn-, Vorschrift-, Hinweiszeichen",
        },
        { name: "Vorfahrtsregeln", description: "Kreuzungen, Vorfahrtstraßen" },
        {
          name: "Geschwindigkeit und Abstand",
          description: "Tempolimits, Sicherheitsabstand",
        },
        {
          name: "Andere Verkehrsteilnehmer",
          description: "Fußgänger, Radfahrer, Einsatzfahrzeuge",
        },
        {
          name: "Fahrtechniken",
          description: "Überholen, Abbiegen, Spurwechsel",
        },
        { name: "Fahrzeugtechnik", description: "Bremsen, Reifen, Lichter" },
        {
          name: "Umweltbewusstes Fahren",
          description: "Kraftstoffeffizienz, Emissionen",
        },
        {
          name: "Unfallverhalten",
          description: "Erste Hilfe, Unfallsicherung",
        },
        {
          name: "Besondere Situationen",
          description: "Nacht, Regen, Autobahn",
        },
        {
          name: "Leichtmotorradbedienung",
          description: "Lenken, Bremsen für A1",
        },
        { name: "Sicherheitsausrüstung", description: "Helm, Schutzkleidung" },
        {
          name: "Kurvenfahrtechnik A1",
          description: "Neigung für Leichtmotorräder",
        },
        {
          name: "Leichtmotorradwartung",
          description: "Pflege von 125 cm³ Bikes",
        },
      ],
    },
    {
      name: "A2",
      description: "Motorradführerschein bis 35 kW",
      category: "Motorrad",
      is_active: true,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 16, mins_per_hour: 90 },
        { type: TrainingHoursType.SPECIAL_RURAL, mandatory_hours: 5, mins_per_hour: 45 },
        { type: TrainingHoursType.SPECIAL_HIGHWAY, mandatory_hours: 4, mins_per_hour: 45 },
        { type: TrainingHoursType.SPECIAL_NIGHT, mandatory_hours: 3, mins_per_hour: 45 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 0, mins_per_hour: 45 },
      ],
      chapters: [
        // Same as Class A
        {
          name: "Persönliche Voraussetzungen",
          description: "Fitness, Alkohol, Drogen",
        },
        {
          name: "Risikofaktoren",
          description: "Ablenkung, Müdigkeit, Risikobewertung",
        },
        {
          name: "Verkehrsrecht",
          description: "Gesetze, Haftung, Versicherung",
        },
        {
          name: "Verkehrszeichen",
          description: "Warn-, Vorschrift-, Hinweiszeichen",
        },
        { name: "Vorfahrtsregeln", description: "Kreuzungen, Vorfahrtstraßen" },
        {
          name: "Geschwindigkeit und Abstand",
          description: "Tempolimits, Sicherheitsabstand",
        },
        {
          name: "Andere Verkehrsteilnehmer",
          description: "Fußgänger, Radfahrer, Einsatzfahrzeuge",
        },
        {
          name: "Fahrtechniken",
          description: "Überholen, Abbiegen, Spurwechsel",
        },
        { name: "Fahrzeugtechnik", description: "Bremsen, Reifen, Lichter" },
        {
          name: "Umweltbewusstes Fahren",
          description: "Kraftstoffeffizienz, Emissionen",
        },
        {
          name: "Unfallverhalten",
          description: "Erste Hilfe, Unfallsicherung",
        },
        {
          name: "Besondere Situationen",
          description: "Nacht, Regen, Autobahn",
        },
        {
          name: "Motorradbedienung A2",
          description: "Lenken, Bremsen für 35 kW",
        },
        { name: "Sicherheitsausrüstung", description: "Helm, Schutzkleidung" },
        {
          name: "Kurvenfahrtechnik A2",
          description: "Neigung für mittlere Motorräder",
        },
        { name: "Motorradwartung A2", description: "Pflege von A2-Bikes" },
      ],
    },
    {
      name: "ADR",
      description: "Gefahrgutschulung",
      category: "Qualifikation",
      is_active: false,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 18, mins_per_hour: 90 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 2, mins_per_hour: 45 },
      ],
      chapters: [
        {
          name: "Grundlagen Gefahrgut",
          description: "Gesetzliche Vorschriften, Klassifizierung",
        },
        {
          name: "Verpackungsvorschriften",
          description: "Kennzeichnung, Verpackung",
        },
        {
          name: "Transportvorschriften",
          description: "Lade- und Entladeverfahren",
        },
        {
          name: "Sicherheitsausrüstung",
          description: "Schutzkleidung, Notfallausrüstung",
        },
        {
          name: "Unfallmaßnahmen",
          description: "Verhalten bei Gefahrgutunfällen",
        },
      ],
    },
    {
      name: "AM",
      description: "Rollerschein bis 45 km/h",
      category: "Motorrad",
      is_active: true,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 14, mins_per_hour: 90 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 2, mins_per_hour: 45 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 0, mins_per_hour: 45 },
      ],
      chapters: [
        // Basic (12)
        {
          name: "Persönliche Voraussetzungen",
          description: "Fitness, Alkohol, Drogen",
        },
        {
          name: "Risikofaktoren",
          description: "Ablenkung, Müdigkeit, Risikobewertung",
        },
        {
          name: "Verkehrsrecht",
          description: "Gesetze, Haftung, Versicherung",
        },
        {
          name: "Verkehrszeichen",
          description: "Warn-, Vorschrift-, Hinweiszeichen",
        },
        { name: "Vorfahrtsregeln", description: "Kreuzungen, Vorfahrtstraßen" },
        {
          name: "Geschwindigkeit und Abstand",
          description: "Tempolimits, Sicherheitsabstand",
        },
        {
          name: "Andere Verkehrsteilnehmer",
          description: "Fußgänger, Radfahrer, Einsatzfahrzeuge",
        },
        {
          name: "Fahrtechniken",
          description: "Überholen, Abbiegen, Spurwechsel",
        },
        { name: "Fahrzeugtechnik", description: "Bremsen, Reifen, Lichter" },
        {
          name: "Umweltbewusstes Fahren",
          description: "Kraftstoffeffizienz, Emissionen",
        },
        {
          name: "Unfallverhalten",
          description: "Erste Hilfe, Unfallsicherung",
        },
        {
          name: "Besondere Situationen",
          description: "Nacht, Regen, Autobahn",
        },
        // AM-Specific (2)
        { name: "Rollerbedienung", description: "Lenken, Bremsen für Roller" },
        {
          name: "Sicherheitsausrüstung AM",
          description: "Helm, Schutzkleidung",
        },
      ],
    },
    {
      name: "ASF",
      description: "Aufbauseminar für Fahranfänger",
      category: "Seminar",
      is_active: true,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 8, mins_per_hour: 90 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 1, mins_per_hour: 45 },
      ],
      chapters: [
        { name: "Einführung ASF", description: "Ziele des Seminars" },
        { name: "Verkehrspsychologie", description: "Fahrverhalten, Risiken" },
        { name: "Verkehrssicherheit", description: "Defensives Fahren" },
        { name: "Gruppenarbeit", description: "Diskussion, Fallstudien" },
      ],
    },
    {
      name: "B",
      description: "PKW-Führerschein",
      category: "PKW",
      is_active: true,
      training_details: [
        { type: TrainingHoursType.SPECIAL_HIGHWAY, mandatory_hours: 3, mins_per_hour: 0 },
        { type: TrainingHoursType.THEORY, mandatory_hours: 12, mins_per_hour: 0 },
        { type: TrainingHoursType.SPECIAL_RURAL, mandatory_hours: 5, mins_per_hour: 0 },
        { type: TrainingHoursType.SPECIAL_NIGHT, mandatory_hours: 3, mins_per_hour: 0 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 0, mins_per_hour: 0 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 2, mins_per_hour: 0 },
      ],
      chapters: [
        // Basic (12)
        {
          name: "Persönliche Voraussetzungen",
          description: "Fitness, Alkohol, Drogen",
        },
        {
          name: "Risikofaktoren",
          description: "Ablenkung, Müdigkeit, Risikobewertung",
        },
        {
          name: "Verkehrsrecht",
          description: "Gesetze, Haftung, Versicherung",
        },
        {
          name: "Verkehrszeichen",
          description: "Warn-, Vorschrift-, Hinweiszeichen",
        },
        { name: "Vorfahrtsregeln", description: "Kreuzungen, Vorfahrtstraßen" },
        {
          name: "Geschwindigkeit und Abstand",
          description: "Tempolimits, Sicherheitsabstand",
        },
        {
          name: "Andere Verkehrsteilnehmer",
          description: "Fußgänger, Radfahrer, Einsatzfahrzeuge",
        },
        {
          name: "Fahrtechniken",
          description: "Überholen, Abbiegen, Spurwechsel",
        },
        { name: "Fahrzeugtechnik", description: "Bremsen, Reifen, Lichter" },
        {
          name: "Umweltbewusstes Fahren",
          description: "Kraftstoffeffizienz, Emissionen",
        },
        {
          name: "Unfallverhalten",
          description: "Erste Hilfe, Unfallsicherung",
        },
        {
          name: "Besondere Situationen",
          description: "Nacht, Regen, Autobahn",
        },
        // Class B-Specific (2)
        { name: "Fahrzeugbedienung", description: "Lenken, Bremsen, Schalten" },
        {
          name: "Sicherheitssysteme",
          description: "ABS, Airbags, Sicherheitsgurte",
        },
      ],
    },
    {
      name: "B196",
      description: "Erweiterung für Leichtmotorräder",
      category: "Motorrad",
      is_active: true,
      training_details: [
        { type: TrainingHoursType.SPECIAL_HIGHWAY, mandatory_hours: 3, mins_per_hour: 90 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 2, mins_per_hour: 90 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 3, mins_per_hour: 90 },
        { type: TrainingHoursType.THEORY, mandatory_hours: 4, mins_per_hour: 90 },
      ],
      chapters: [
        {
          name: "Leichtmotorradbedienung",
          description: "Lenken, Bremsen für B196",
        },
        { name: "Sicherheitsausrüstung", description: "Helm, Schutzkleidung" },
        { name: "Fahrtechniken B196", description: "Kurven, Geschwindigkeit" },
        {
          name: "Verkehrsregeln Motorrad",
          description: "Spezifische Vorschriften",
        },
      ],
    },
    {
      name: "B197",
      description: "PKW mit Schalt- und Automatikgetriebe",
      category: "PKW",
      is_active: true,
      training_details: [
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 10, mins_per_hour: 0 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 0, mins_per_hour: 0 },
        { type: TrainingHoursType.THEORY, mandatory_hours: 14, mins_per_hour: 0 },
        { type: TrainingHoursType.SPECIAL_HIGHWAY, mandatory_hours: 4, mins_per_hour: 0 },
        { type: TrainingHoursType.SPECIAL_RURAL, mandatory_hours: 5, mins_per_hour: 0 },
        { type: TrainingHoursType.SPECIAL_NIGHT, mandatory_hours: 3, mins_per_hour: 0 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 0, mins_per_hour: 0 },
      ],
      chapters: [
        // Same as Class B
        {
          name: "Persönliche Voraussetzungen",
          description: "Fitness, Alkohol, Drogen",
        },
        {
          name: "Risikofaktoren",
          description: "Ablenkung, Müdigkeit, Risikobewertung",
        },
        {
          name: "Verkehrsrecht",
          description: "Gesetze, Haftung, Versicherung",
        },
        {
          name: "Verkehrszeichen",
          description: "Warn-, Vorschrift-, Hinweiszeichen",
        },
        { name: "Vorfahrtsregeln", description: "Kreuzungen, Vorfahrtstraßen" },
        {
          name: "Geschwindigkeit und Abstand",
          description: "Tempolimits, Sicherheitsabstand",
        },
        {
          name: "Andere Verkehrsteilnehmer",
          description: "Fußgänger, Radfahrer, Einsatzfahrzeuge",
        },
        {
          name: "Fahrtechniken",
          description: "Überholen, Abbiegen, Spurwechsel",
        },
        { name: "Fahrzeugtechnik", description: "Bremsen, Reifen, Lichter" },
        {
          name: "Umweltbewusstes Fahren",
          description: "Kraftstoffeffizienz, Emissionen",
        },
        {
          name: "Unfallverhalten",
          description: "Erste Hilfe, Unfallsicherung",
        },
        {
          name: "Besondere Situationen",
          description: "Nacht, Regen, Autobahn",
        },
        { name: "Fahrzeugbedienung", description: "Lenken, Bremsen, Schalten" },
        {
          name: "Sicherheitssysteme",
          description: "ABS, Airbags, Sicherheitsgurte",
        },
      ],
    },
    {
      name: "B96",
      description: "PKW mit Anhänger bis 4.250 kg",
      category: "PKW",
      is_active: true,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 7, mins_per_hour: 90 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 3, mins_per_hour: 45 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 1, mins_per_hour: 45 },
      ],
      chapters: [
        {
          name: "Anhängerregelungen",
          description: "Zulässige Massen, Vorschriften",
        },
        { name: "Ladungssicherung", description: "Sicherung von Anhängern" },
        {
          name: "Fahrtechniken Anhänger",
          description: "Rückwärtsfahren, Kurven",
        },
        { name: "Fahrzeugtechnik Anhänger", description: "Kupplung, Bremsen" },
      ],
    },
    {
      name: "BA",
      description: "PKW mit Automatikgetriebe",
      category: "PKW",
      is_active: true,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 14, mins_per_hour: 90 },
        { type: TrainingHoursType.SPECIAL_RURAL, mandatory_hours: 5, mins_per_hour: 45 },
        { type: TrainingHoursType.SPECIAL_HIGHWAY, mandatory_hours: 4, mins_per_hour: 45 },
        { type: TrainingHoursType.SPECIAL_NIGHT, mandatory_hours: 3, mins_per_hour: 45 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 2, mins_per_hour: 45 },
      ],
      chapters: [
        // Same as Class B
        {
          name: "Persönliche Voraussetzungen",
          description: "Fitness, Alkohol, Drogen",
        },
        {
          name: "Risikofaktoren",
          description: "Ablenkung, Müdigkeit, Risikobewertung",
        },
        {
          name: "Verkehrsrecht",
          description: "Gesetze, Haftung, Versicherung",
        },
        {
          name: "Verkehrszeichen",
          description: "Warn-, Vorschrift-, Hinweiszeichen",
        },
        { name: "Vorfahrtsregeln", description: "Kreuzungen, Vorfahrtstraßen" },
        {
          name: "Geschwindigkeit und Abstand",
          description: "Tempolimits, Sicherheitsabstand",
        },
        {
          name: "Andere Verkehrsteilnehmer",
          description: "Fußgänger, Radfahrer, Einsatzfahrzeuge",
        },
        {
          name: "Fahrtechniken",
          description: "Überholen, Abbiegen, Spurwechsel",
        },
        { name: "Fahrzeugtechnik", description: "Bremsen, Reifen, Lichter" },
        {
          name: "Umweltbewusstes Fahren",
          description: "Kraftstoffeffizienz, Emissionen",
        },
        {
          name: "Unfallverhalten",
          description: "Erste Hilfe, Unfallsicherung",
        },
        {
          name: "Besondere Situationen",
          description: "Nacht, Regen, Autobahn",
        },
        {
          name: "Automatikbedienung",
          description: "Automatikgetriebe, Bremsen",
        },
        {
          name: "Sicherheitssysteme",
          description: "ABS, Airbags, Sicherheitsgurte",
        },
      ],
    },
    {
      name: "BE",
      description: "PKW mit Anhänger bis 7.000 kg",
      category: "PKW",
      is_active: true,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 10, mins_per_hour: 90 },
        { type: TrainingHoursType.SPECIAL_RURAL, mandatory_hours: 3, mins_per_hour: 45 },
        { type: TrainingHoursType.SPECIAL_HIGHWAY, mandatory_hours: 2, mins_per_hour: 45 },
        { type: TrainingHoursType.SPECIAL_NIGHT, mandatory_hours: 1, mins_per_hour: 45 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 1, mins_per_hour: 45 },
      ],
      chapters: [
        {
          name: "Anhängerregelungen BE",
          description: "Zulässige Massen, Vorschriften",
        },
        {
          name: "Ladungssicherung BE",
          description: "Sicherung schwerer Anhänger",
        },
        { name: "Fahrtechniken BE", description: "Rückwärtsfahren, Kurven" },
        { name: "Fahrzeugtechnik BE", description: "Kupplung, Bremsen" },
        { name: "Sicherheitsvorschriften", description: "Anhängersicherheit" },
      ],
    },
    {
      name: "BF17",
      description: "Begleitetes Fahren ab 17",
      category: "PKW",
      is_active: true,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 14, mins_per_hour: 90 },
        { type: TrainingHoursType.SPECIAL_RURAL, mandatory_hours: 5, mins_per_hour: 45 },
        { type: TrainingHoursType.SPECIAL_HIGHWAY, mandatory_hours: 4, mins_per_hour: 45 },
        { type: TrainingHoursType.SPECIAL_NIGHT, mandatory_hours: 3, mins_per_hour: 45 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 2, mins_per_hour: 45 },
      ],
      chapters: [
        // Same as Class B
        {
          name: "Persönliche Voraussetzungen",
          description: "Fitness, Alkohol, Drogen",
        },
        {
          name: "Risikofaktoren",
          description: "Ablenkung, Müdigkeit, Risikobewertung",
        },
        {
          name: "Verkehrsrecht",
          description: "Gesetze, Haftung, Versicherung",
        },
        {
          name: "Verkehrszeichen",
          description: "Warn-, Vorschrift-, Hinweiszeichen",
        },
        { name: "Vorfahrtsregeln", description: "Kreuzungen, Vorfahrtstraßen" },
        {
          name: "Geschwindigkeit und Abstand",
          description: "Tempolimits, Sicherheitsabstand",
        },
        {
          name: "Andere Verkehrsteilnehmer",
          description: "Fußgänger, Radfahrer, Einsatzfahrzeuge",
        },
        {
          name: "Fahrtechniken",
          description: "Überholen, Abbiegen, Spurwechsel",
        },
        { name: "Fahrzeugtechnik", description: "Bremsen, Reifen, Lichter" },
        {
          name: "Umweltbewusstes Fahren",
          description: "Kraftstoffeffizienz, Emissionen",
        },
        {
          name: "Unfallverhalten",
          description: "Erste Hilfe, Unfallsicherung",
        },
        {
          name: "Besondere Situationen",
          description: "Nacht, Regen, Autobahn",
        },
        { name: "Fahrzeugbedienung", description: "Lenken, Bremsen, Schalten" },
        { name: "Begleitetes Fahren", description: "Regeln für BF17" },
      ],
    },
    {
      name: "BOTE",
      description: "Bootstheorie",
      category: "Seminar",
      is_active: true,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 10, mins_per_hour: 90 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 2, mins_per_hour: 45 },
      ],
      chapters: [
        {
          name: "Schifffahrtsrecht",
          description: "Regeln auf Binnengewässern",
        },
        { name: "Navigation", description: "Kartenlesen, Orientierung" },
        {
          name: "Sicherheitsausrüstung",
          description: "Rettungswesten, Notfallausrüstung",
        },
        {
          name: "Wetterkunde",
          description: "Wetterbedingungen auf dem Wasser",
        },
      ],
    },
    {
      name: "BSP",
      description: "Bootsschein Binnen",
      category: "Boot",
      is_active: false,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 12, mins_per_hour: 90 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 2, mins_per_hour: 45 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 0, mins_per_hour: 45 },
      ],
      chapters: [
        {
          name: "Schifffahrtsrecht Binnen",
          description: "Regeln für Binnengewässer",
        },
        { name: "Navigation Binnen", description: "Karten, Orientierung" },
        {
          name: "Sicherheitsausrüstung",
          description: "Rettungswesten, Ausrüstung",
        },
        { name: "Manövrieren", description: "Anlegen, Wenden" },
      ],
    },
    {
      name: "C",
      description: "LKW-Führerschein",
      category: "LKW",
      is_active: true,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 20, mins_per_hour: 90 },
        { type: TrainingHoursType.SPECIAL_RURAL, mandatory_hours: 5, mins_per_hour: 45 },
        { type: TrainingHoursType.SPECIAL_HIGHWAY, mandatory_hours: 4, mins_per_hour: 45 },
        { type: TrainingHoursType.SPECIAL_NIGHT, mandatory_hours: 2, mins_per_hour: 45 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 2, mins_per_hour: 45 },
      ],
      chapters: [
        // Basic (10)
        {
          name: "Persönliche Voraussetzungen",
          description: "Fitness, Alkohol, Drogen",
        },
        {
          name: "Verkehrsrecht",
          description: "Gesetze, Haftung, Versicherung",
        },
        {
          name: "Verkehrszeichen",
          description: "Warn-, Vorschrift-, Hinweiszeichen",
        },
        { name: "Vorfahrtsregeln", description: "Kreuzungen, Vorfahrtstraßen" },
        {
          name: "Geschwindigkeit und Abstand",
          description: "Tempolimits, Sicherheitsabstand",
        },
        {
          name: "Andere Verkehrsteilnehmer",
          description: "Fußgänger, Radfahrer, Einsatzfahrzeuge",
        },
        {
          name: "Fahrtechniken",
          description: "Überholen, Abbiegen, Spurwechsel",
        },
        { name: "Fahrzeugtechnik", description: "Bremsen, Reifen, Lichter" },
        {
          name: "Umweltbewusstes Fahren",
          description: "Kraftstoffeffizienz, Emissionen",
        },
        {
          name: "Unfallverhalten",
          description: "Erste Hilfe, Unfallsicherung",
        },
        // Class C-Specific (10)
        { name: "LKW-Bedienung", description: "Lenken, Bremsen, Schalten" },
        { name: "Ladungssicherung", description: "Sicherung schwerer Ladung" },
        { name: "Fahrphysik LKW", description: "Gewicht, Schwerpunkt" },
        { name: "LKW-Wartung", description: "Technische Inspektion" },
        {
          name: "Sicherheitsvorschriften",
          description: "Arbeitsschutz, Vorschriften",
        },
        { name: "Fahrstreckenplanung", description: "Routen, Pausen" },
        { name: "Gefahrgutgrundlagen", description: "Einführung Gefahrgut" },
        { name: "LKW-Manöver", description: "Rückwärtsfahren, Anlegen" },
        {
          name: "Wirtschaftliches Fahren",
          description: "Kraftstoffeinsparung",
        },
        { name: "Berufskraftfahrer", description: "Rechte und Pflichten" },
      ],
    },
    {
      name: "C1",
      description: "LKW bis 7,5 t",
      category: "LKW",
      is_active: true,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 16, mins_per_hour: 90 },
        { type: TrainingHoursType.SPECIAL_RURAL, mandatory_hours: 3, mins_per_hour: 45 },
        { type: TrainingHoursType.SPECIAL_HIGHWAY, mandatory_hours: 2, mins_per_hour: 45 },
        { type: TrainingHoursType.SPECIAL_NIGHT, mandatory_hours: 1, mins_per_hour: 45 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 1, mins_per_hour: 45 },
      ],
      chapters: [
        // Basic (10)
        {
          name: "Persönliche Voraussetzungen",
          description: "Fitness, Alkohol, Drogen",
        },
        {
          name: "Verkehrsrecht",
          description: "Gesetze, Haftung, Versicherung",
        },
        {
          name: "Verkehrszeichen",
          description: "Warn-, Vorschrift-, Hinweiszeichen",
        },
        { name: "Vorfahrtsregeln", description: "Kreuzungen, Vorfahrtstraßen" },
        {
          name: "Geschwindigkeit und Abstand",
          description: "Tempolimits, Sicherheitsabstand",
        },
        {
          name: "Andere Verkehrsteilnehmer",
          description: "Fußgänger, Radfahrer, Einsatzfahrzeuge",
        },
        {
          name: "Fahrtechniken",
          description: "Überholen, Abbiegen, Spurwechsel",
        },
        { name: "Fahrzeugtechnik", description: "Bremsen, Reifen, Lichter" },
        {
          name: "Umweltbewusstes Fahren",
          description: "Kraftstoffeffizienz, Emissionen",
        },
        {
          name: "Unfallverhalten",
          description: "Erste Hilfe, Unfallsicherung",
        },
        // C1-Specific (6)
        { name: "LKW-Bedienung C1", description: "Lenken, Bremsen für 7,5 t" },
        {
          name: "Ladungssicherung C1",
          description: "Sicherung mittlerer Ladung",
        },
        { name: "Fahrphysik C1", description: "Gewicht, Schwerpunkt" },
        { name: "LKW-Wartung C1", description: "Technische Inspektion" },
        { name: "Sicherheitsvorschriften", description: "Arbeitsschutz" },
        { name: "Fahrstreckenplanung", description: "Routen, Pausen" },
      ],
    },
    {
      name: "C1E",
      description: "LKW bis 7,5 t mit Anhänger",
      category: "LKW",
      is_active: true,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 12, mins_per_hour: 90 },
        { type: TrainingHoursType.SPECIAL_RURAL, mandatory_hours: 3, mins_per_hour: 45 },
        { type: TrainingHoursType.SPECIAL_HIGHWAY, mandatory_hours: 2, mins_per_hour: 45 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 1, mins_per_hour: 45 },
      ],
      chapters: [
        // Basic (8)
        {
          name: "Persönliche Voraussetzungen",
          description: "Fitness, Alkohol, Drogen",
        },
        {
          name: "Verkehrsrecht",
          description: "Gesetze, Haftung, Versicherung",
        },
        {
          name: "Verkehrszeichen",
          description: "Warn-, Vorschrift-, Hinweiszeichen",
        },
        { name: "Vorfahrtsregeln", description: "Kreuzungen, Vorfahrtstraßen" },
        {
          name: "Geschwindigkeit und Abstand",
          description: "Tempolimits, Sicherheitsabstand",
        },
        {
          name: "Fahrtechniken",
          description: "Überholen, Abbiegen, Spurwechsel",
        },
        { name: "Fahrzeugtechnik", description: "Bremsen, Reifen, Lichter" },
        {
          name: "Unfallverhalten",
          description: "Erste Hilfe, Unfallsicherung",
        },
        // C1E-Specific (4)
        { name: "Anhängerbedienung C1E", description: "Kuppeln, Bremsen" },
        {
          name: "Ladungssicherung C1E",
          description: "Sicherung Anhängerladung",
        },
        { name: "Fahrtechniken C1E", description: "Rückwärtsfahren, Kurven" },
        { name: "Sicherheitsvorschriften", description: "Anhängersicherheit" },
      ],
    },
    {
      name: "CE",
      description: "LKW mit Anhänger",
      category: "LKW",
      is_active: true,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 16, mins_per_hour: 90 },
        { type: TrainingHoursType.SPECIAL_RURAL, mandatory_hours: 5, mins_per_hour: 45 },
        { type: TrainingHoursType.SPECIAL_HIGHWAY, mandatory_hours: 4, mins_per_hour: 45 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 2, mins_per_hour: 45 },
      ],
      chapters: [
        // Basic (10)
        {
          name: "Persönliche Voraussetzungen",
          description: "Fitness, Alkohol, Drogen",
        },
        {
          name: "Verkehrsrecht",
          description: "Gesetze, Haftung, Versicherung",
        },
        {
          name: "Verkehrszeichen",
          description: "Warn-, Vorschrift-, Hinweiszeichen",
        },
        { name: "Vorfahrtsregeln", description: "Kreuzungen, Vorfahrtstraßen" },
        {
          name: "Geschwindigkeit und Abstand",
          description: "Tempolimits, Sicherheitsabstand",
        },
        {
          name: "Andere Verkehrsteilnehmer",
          description: "Fußgänger, Radfahrer, Einsatzfahrzeuge",
        },
        {
          name: "Fahrtechniken",
          description: "Überholen, Abbiegen, Spurwechsel",
        },
        { name: "Fahrzeugtechnik", description: "Bremsen, Reifen, Lichter" },
        {
          name: "Umweltbewusstes Fahren",
          description: "Kraftstoffeffizienz, Emissionen",
        },
        {
          name: "Unfallverhalten",
          description: "Erste Hilfe, Unfallsicherung",
        },
        // CE-Specific (6)
        { name: "Anhängerbedienung CE", description: "Kuppeln, Bremsen" },
        {
          name: "Ladungssicherung CE",
          description: "Sicherung schwerer Ladung",
        },
        { name: "Fahrtechniken CE", description: "Rückwärtsfahren, Kurven" },
        { name: "Fahrzeugtechnik CE", description: "Anhängerwartung" },
        {
          name: "Sicherheitsvorschriften",
          description: "Berufskraftfahrerpflichten",
        },
        { name: "Fahrstreckenplanung", description: "Routen, Pausen" },
      ],
    },
    {
      name: "D",
      description: "Bus-Führerschein",
      category: "Bus",
      is_active: true,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 20, mins_per_hour: 90 },
        { type: TrainingHoursType.SPECIAL_RURAL, mandatory_hours: 6, mins_per_hour: 45 },
        { type: TrainingHoursType.SPECIAL_HIGHWAY, mandatory_hours: 4, mins_per_hour: 45 },
        { type: TrainingHoursType.SPECIAL_NIGHT, mandatory_hours: 2, mins_per_hour: 45 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 2, mins_per_hour: 45 },
      ],
      chapters: [
        // Basic (10)
        {
          name: "Persönliche Voraussetzungen",
          description: "Fitness, Alkohol, Drogen",
        },
        {
          name: "Verkehrsrecht",
          description: "Gesetze, Haftung, Versicherung",
        },
        {
          name: "Verkehrszeichen",
          description: "Warn-, Vorschrift-, Hinweiszeichen",
        },
        { name: "Vorfahrtsregeln", description: "Kreuzungen, Vorfahrtstraßen" },
        {
          name: "Geschwindigkeit und Abstand",
          description: "Tempolimits, Sicherheitsabstand",
        },
        {
          name: "Andere Verkehrsteilnehmer",
          description: "Fußgänger, Radfahrer, Einsatzfahrzeuge",
        },
        {
          name: "Fahrtechniken",
          description: "Überholen, Abbiegen, Spurwechsel",
        },
        { name: "Fahrzeugtechnik", description: "Bremsen, Reifen, Lichter" },
        {
          name: "Umweltbewusstes Fahren",
          description: "Kraftstoffeffizienz, Emissionen",
        },
        {
          name: "Unfallverhalten",
          description: "Erste Hilfe, Unfallsicherung",
        },
        // D-Specific (10)
        { name: "Busbedienung", description: "Lenken, Bremsen, Türen" },
        {
          name: "Passagiersicherheit",
          description: "Sicherheitsgurte, Notausgänge",
        },
        { name: "Fahrphysik Bus", description: "Gewicht, Schwerpunkt" },
        { name: "Buswartung", description: "Technische Inspektion" },
        {
          name: "Fahrgastvorschriften",
          description: "Verhalten, Kommunikation",
        },
        { name: "Fahrstreckenplanung", description: "Routen, Fahrpläne" },
        {
          name: "Sicherheitsvorschriften",
          description: "Arbeitsschutz, Vorschriften",
        },
        { name: "Busmanöver", description: "Rückwärtsfahren, Anlegen" },
        {
          name: "Wirtschaftliches Fahren",
          description: "Kraftstoffeinsparung",
        },
        { name: "Berufskraftfahrer", description: "Rechte und Pflichten" },
      ],
    },
    {
      name: "D-A1/A3",
      description: "Drohnenschein A1/A3",
      category: "Drohne",
      is_active: false,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 4, mins_per_hour: 90 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 1, mins_per_hour: 45 },
      ],
      chapters: [
        { name: "Luftfahrtrecht", description: "Drohnenvorschriften" },
        { name: "Sicherheitsregeln", description: "Flugsicherheit" },
        { name: "Drohnenbedienung", description: "Steuerung, Funktionen" },
      ],
    },
    {
      name: "D-A2",
      description: "Drohnenschein A2",
      category: "Drohne",
      is_active: false,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 6, mins_per_hour: 90 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 2, mins_per_hour: 45 },
      ],
      chapters: [
        { name: "Luftfahrtrecht A2", description: "Erweiterte Vorschriften" },
        { name: "Sicherheitsregeln A2", description: "Flugsicherheit" },
        { name: "Drohnenbedienung A2", description: "Steuerung, Funktionen" },
        { name: "Flugplanung", description: "Routen, Einschränkungen" },
      ],
    },
    {
      name: "D1",
      description: "Kleinbus bis 16 Plätze",
      category: "Bus",
      is_active: true,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 16, mins_per_hour: 90 },
        { type: TrainingHoursType.SPECIAL_RURAL, mandatory_hours: 4, mins_per_hour: 45 },
        { type: TrainingHoursType.SPECIAL_HIGHWAY, mandatory_hours: 3, mins_per_hour: 45 },
        { type: TrainingHoursType.SPECIAL_NIGHT, mandatory_hours: 1, mins_per_hour: 45 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 1, mins_per_hour: 45 },
      ],
      chapters: [
        // Basic (10)
        {
          name: "Persönliche Voraussetzungen",
          description: "Fitness, Alkohol, Drogen",
        },
        {
          name: "Verkehrsrecht",
          description: "Gesetze, Haftung, Versicherung",
        },
        {
          name: "Verkehrszeichen",
          description: "Warn-, Vorschrift-, Hinweiszeichen",
        },
        { name: "Vorfahrtsregeln", description: "Kreuzungen, Vorfahrtstraßen" },
        {
          name: "Geschwindigkeit und Abstand",
          description: "Tempolimits, Sicherheitsabstand",
        },
        {
          name: "Andere Verkehrsteilnehmer",
          description: "Fußgänger, Radfahrer, Einsatzfahrzeuge",
        },
        {
          name: "Fahrtechniken",
          description: "Überholen, Abbiegen, Spurwechsel",
        },
        { name: "Fahrzeugtechnik", description: "Bremsen, Reifen, Lichter" },
        {
          name: "Umweltbewusstes Fahren",
          description: "Kraftstoffeffizienz, Emissionen",
        },
        {
          name: "Unfallverhalten",
          description: "Erste Hilfe, Unfallsicherung",
        },
        // D1-Specific (6)
        { name: "Kleinbusbedienung", description: "Lenken, Bremsen" },
        { name: "Passagiersicherheit D1", description: "Sicherheitsgurte" },
        { name: "Fahrphysik D1", description: "Gewicht, Schwerpunkt" },
        { name: "Kleinbuswartung", description: "Technische Inspektion" },
        {
          name: "Fahrgastvorschriften",
          description: "Verhalten, Kommunikation",
        },
        { name: "Fahrstreckenplanung", description: "Routen, Fahrpläne" },
      ],
    },
    {
      name: "D1E",
      description: "Kleinbus mit Anhänger",
      category: "Bus",
      is_active: true,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 12, mins_per_hour: 90 },
        { type: TrainingHoursType.SPECIAL_RURAL, mandatory_hours: 3, mins_per_hour: 45 },
        { type: TrainingHoursType.SPECIAL_HIGHWAY, mandatory_hours: 2, mins_per_hour: 45 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 1, mins_per_hour: 45 },
      ],
      chapters: [
        // Basic (8)
        {
          name: "Persönliche Voraussetzungen",
          description: "Fitness, Alkohol, Drogen",
        },
        {
          name: "Verkehrsrecht",
          description: "Gesetze, Haftung, Versicherung",
        },
        {
          name: "Verkehrszeichen",
          description: "Warn-, Vorschrift-, Hinweiszeichen",
        },
        { name: "Vorfahrtsregeln", description: "Kreuzungen, Vorfahrtstraßen" },
        {
          name: "Geschwindigkeit und Abstand",
          description: "Tempolimits, Sicherheitsabstand",
        },
        {
          name: "Fahrtechniken",
          description: "Überholen, Abbiegen, Spurwechsel",
        },
        { name: "Fahrzeugtechnik", description: "Bremsen, Reifen, Lichter" },
        {
          name: "Unfallverhalten",
          description: "Erste Hilfe, Unfallsicherung",
        },
        // D1E-Specific (4)
        { name: "Anhängerbedienung D1E", description: "Kuppeln, Bremsen" },
        {
          name: "Ladungssicherung D1E",
          description: "Sicherung Anhängerladung",
        },
        { name: "Fahrtechniken D1E", description: "Rückwärtsfahren, Kurven" },
        { name: "Sicherheitsvorschriften", description: "Anhängersicherheit" },
      ],
    },
    {
      name: "DE",
      description: "Bus mit Anhänger",
      category: "Bus",
      is_active: true,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 16, mins_per_hour: 90 },
        { type: TrainingHoursType.SPECIAL_RURAL, mandatory_hours: 5, mins_per_hour: 45 },
        { type: TrainingHoursType.SPECIAL_HIGHWAY, mandatory_hours: 4, mins_per_hour: 45 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 2, mins_per_hour: 45 },
      ],
      chapters: [
        // Basic (10)
        {
          name: "Persönliche Voraussetzungen",
          description: "Fitness, Alkohol, Drogen",
        },
        {
          name: "Verkehrsrecht",
          description: "Gesetze, Haftung, Versicherung",
        },
        {
          name: "Verkehrszeichen",
          description: "Warn-, Vorschrift-, Hinweiszeichen",
        },
        { name: "Vorfahrtsregeln", description: "Kreuzungen, Vorfahrtstraßen" },
        {
          name: "Geschwindigkeit und Abstand",
          description: "Tempolimits, Sicherheitsabstand",
        },
        {
          name: "Andere Verkehrsteilnehmer",
          description: "Fußgänger, Radfahrer, Einsatzfahrzeuge",
        },
        {
          name: "Fahrtechniken",
          description: "Überholen, Abbiegen, Spurwechsel",
        },
        { name: "Fahrzeugtechnik", description: "Bremsen, Reifen, Lichter" },
        {
          name: "Umweltbewusstes Fahren",
          description: "Kraftstoffeffizienz, Emissionen",
        },
        {
          name: "Unfallverhalten",
          description: "Erste Hilfe, Unfallsicherung",
        },
        // DE-Specific (6)
        { name: "Anhängerbedienung DE", description: "Kuppeln, Bremsen" },
        {
          name: "Ladungssicherung DE",
          description: "Sicherung schwerer Ladung",
        },
        { name: "Fahrtechniken DE", description: "Rückwärtsfahren, Kurven" },
        { name: "Fahrzeugtechnik DE", description: "Anhängerwartung" },
        {
          name: "Sicherheitsvorschriften",
          description: "Berufskraftfahrerpflichten",
        },
        { name: "Fahrstreckenplanung", description: "Routen, Pausen" },
      ],
    },
    {
      name: "ECO",
      description: "Ökologisches Fahren",
      category: "Qualifikation",
      is_active: false,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 10, mins_per_hour: 90 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 2, mins_per_hour: 45 },
      ],
      chapters: [
        {
          name: "Kraftstoffeffizienz",
          description: "Fahrtechniken zur Einsparung",
        },
        { name: "Fahrzeugwartung", description: "Technik für Ökofahren" },
        { name: "Verkehrsplanung", description: "Routenoptimierung" },
        { name: "Umweltvorschriften", description: "Emissionsregeln" },
      ],
    },
    {
      name: "EH",
      description: "Erste-Hilfe-Kurs",
      category: "Seminar",
      is_active: true,
      training_details: [{ type: TrainingHoursType.THEORY, mandatory_hours: 8, mins_per_hour: 90 }],
      chapters: [
        {
          name: "Grundlagen Erste Hilfe",
          description: "Lebensrettende Maßnahmen",
        },
        { name: "Wundversorgung", description: "Verbände, Blutstillung" },
        { name: "Notruf", description: "Verhalten bei Notfällen" },
        { name: "Reanimation", description: "Herz-Lungen-Wiederbelebung" },
      ],
    },
    {
      name: "ERDB.",
      description: "Erdbaumaschinen",
      category: "Qualifikation",
      is_active: false,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 12, mins_per_hour: 90 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 4, mins_per_hour: 45 },
      ],
      chapters: [
        {
          name: "Maschinenbedienung",
          description: "Grundlagen Bagger, Radlader",
        },
        { name: "Sicherheitsvorschriften", description: "Arbeitsschutz" },
        { name: "Wartung", description: "Technische Inspektion" },
        { name: "Baustellenregeln", description: "Verhalten auf Baustellen" },
      ],
    },
    {
      name: "FES",
      description: "Fahreignungsseminar",
      category: "Seminar",
      is_active: true,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 8, mins_per_hour: 90 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 1, mins_per_hour: 45 },
      ],
      chapters: [
        { name: "Einführung FES", description: "Ziele des Seminars" },
        { name: "Verkehrspsychologie", description: "Fahrverhalten, Risiken" },
        { name: "Verkehrssicherheit", description: "Defensives Fahren" },
        { name: "Gruppenarbeit", description: "Diskussion, Fallstudien" },
      ],
    },
    {
      name: "GQC",
      description: "Grundqualifikation LKW",
      category: "LKW",
      is_active: true,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 35, mins_per_hour: 90 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 5, mins_per_hour: 45 },
      ],
      chapters: [
        { name: "Verkehrsrecht LKW", description: "Berufskraftfahrerrecht" },
        { name: "Sicherheitsvorschriften", description: "Arbeitsschutz" },
        { name: "Ladungssicherung", description: "Techniken und Vorschriften" },
        { name: "Fahrphysik", description: "Gewicht, Schwerpunkt" },
        {
          name: "Wirtschaftliches Fahren",
          description: "Kraftstoffeinsparung",
        },
        { name: "Fahrstreckenplanung", description: "Routen, Pausen" },
        { name: "Fahrzeugtechnik", description: "Wartung, Inspektion" },
      ],
    },
    {
      name: "GWD",
      description: "Grundqualifikation Bus",
      category: "Bus",
      is_active: true,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 35, mins_per_hour: 90 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 5, mins_per_hour: 45 },
      ],
      chapters: [
        { name: "Verkehrsrecht Bus", description: "Berufskraftfahrerrecht" },
        { name: "Passagiersicherheit", description: "Sicherheitsvorkehrungen" },
        {
          name: "Fahrgastvorschriften",
          description: "Kommunikation, Verhalten",
        },
        { name: "Fahrphysik", description: "Gewicht, Schwerpunkt" },
        {
          name: "Wirtschaftliches Fahren",
          description: "Kraftstoffeinsparung",
        },
        { name: "Fahrstreckenplanung", description: "Routen, Fahrpläne" },
        { name: "Fahrzeugtechnik", description: "Wartung, Inspektion" },
      ],
    },
    {
      name: "HUBA.",
      description: "Hebebühnen",
      category: "Qualifikation",
      is_active: false,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 12, mins_per_hour: 90 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 4, mins_per_hour: 45 },
      ],
      chapters: [
        { name: "Hebebühnenbedienung", description: "Grundlagen, Steuerung" },
        { name: "Sicherheitsvorschriften", description: "Arbeitsschutz" },
        { name: "Wartung", description: "Technische Inspektion" },
        { name: "Arbeitsregeln", description: "Verhalten bei Hebebühnen" },
      ],
    },
    {
      name: "L",
      description: "Traktorführerschein bis 40 km/h",
      category: "Traktor",
      is_active: true,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 12, mins_per_hour: 90 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 2, mins_per_hour: 45 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 1, mins_per_hour: 45 },
      ],
      chapters: [
        // Basic (12)
        {
          name: "Persönliche Voraussetzungen",
          description: "Fitness, Alkohol, Drogen",
        },
        {
          name: "Risikofaktoren",
          description: "Ablenkung, Müdigkeit, Risikobewertung",
        },
        {
          name: "Verkehrsrecht",
          description: "Gesetze, Haftung, Versicherung",
        },
        {
          name: "Verkehrszeichen",
          description: "Warn-, Vorschrift-, Hinweiszeichen",
        },
        { name: "Vorfahrtsregeln", description: "Kreuzungen, Vorfahrtstraßen" },
        {
          name: "Geschwindigkeit und Abstand",
          description: "Tempolimits, Sicherheitsabstand",
        },
        {
          name: "Andere Verkehrsteilnehmer",
          description: "Fußgänger, Radfahrer, Einsatzfahrzeuge",
        },
        {
          name: "Fahrtechniken",
          description: "Überholen, Abbiegen, Spurwechsel",
        },
        { name: "Fahrzeugtechnik", description: "Bremsen, Reifen, Lichter" },
        {
          name: "Umweltbewusstes Fahren",
          description: "Kraftstoffeffizienz, Emissionen",
        },
        {
          name: "Unfallverhalten",
          description: "Erste Hilfe, Unfallsicherung",
        },
        {
          name: "Besondere Situationen",
          description: "Nacht, Regen, Autobahn",
        },
        // L-Specific (2)
        { name: "Traktorbedienung", description: "Lenken, Bremsen" },
        {
          name: "Landwirtschaftsregeln",
          description: "Vorschriften für Traktoren",
        },
      ],
    },
    {
      name: "LADE",
      description: "Ladeeinrichtungen",
      category: "Qualifikation",
      is_active: false,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 10, mins_per_hour: 90 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 3, mins_per_hour: 45 },
      ],
      chapters: [
        { name: "Ladebedienung", description: "Grundlagen, Steuerung" },
        { name: "Sicherheitsvorschriften", description: "Arbeitsschutz" },
        { name: "Wartung", description: "Technische Inspektion" },
        { name: "Ladevorschriften", description: "Regeln für Ladung" },
      ],
    },
    {
      name: "LASI.",
      description: "Ladungssicherung",
      category: "Qualifikation",
      is_active: false,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 14, mins_per_hour: 90 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 2, mins_per_hour: 45 },
      ],
      chapters: [
        { name: "Ladungssicherung", description: "Techniken, Vorschriften" },
        { name: "Sicherheitsausrüstung", description: "Gurte, Netze" },
        { name: "Verpackungsvorschriften", description: "Ladeeinheiten" },
        {
          name: "Unfallmaßnahmen",
          description: "Verhalten bei Ladungsverlust",
        },
      ],
    },
    {
      name: "LRC",
      description: "Long Range Certificate",
      category: "Boot",
      is_active: false,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 10, mins_per_hour: 90 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 1, mins_per_hour: 45 },
      ],
      chapters: [
        { name: "Funkrecht", description: "Vorschriften für Funk" },
        { name: "Funktechnik", description: "Bedienung Funkgeräte" },
        { name: "Notfallkommunikation", description: "Notrufe, Prozeduren" },
        { name: "Navigation", description: "Funkunterstützte Navigation" },
      ],
    },
    {
      name: "MO",
      description: "Mofa-Führerschein",
      category: "Motorrad",
      is_active: true,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 12, mins_per_hour: 90 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 2, mins_per_hour: 45 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 0, mins_per_hour: 45 },
      ],
      chapters: [
        // Basic (12)
        {
          name: "Persönliche Voraussetzungen",
          description: "Fitness, Alkohol, Drogen",
        },
        {
          name: "Risikofaktoren",
          description: "Ablenkung, Müdigkeit, Risikobewertung",
        },
        {
          name: "Verkehrsrecht",
          description: "Gesetze, Haftung, Versicherung",
        },
        {
          name: "Verkehrszeichen",
          description: "Warn-, Vorschrift-, Hinweiszeichen",
        },
        { name: "Vorfahrtsregeln", description: "Kreuzungen, Vorfahrtstraßen" },
        {
          name: "Geschwindigkeit und Abstand",
          description: "Tempolimits, Sicherheitsabstand",
        },
        {
          name: "Andere Verkehrsteilnehmer",
          description: "Fußgänger, Radfahrer, Einsatzfahrzeuge",
        },
        {
          name: "Fahrtechniken",
          description: "Überholen, Abbiegen, Spurwechsel",
        },
        { name: "Fahrzeugtechnik", description: "Bremsen, Reifen, Lichter" },
        {
          name: "Umweltbewusstes Fahren",
          description: "Kraftstoffeffizienz, Emissionen",
        },
        {
          name: "Unfallverhalten",
          description: "Erste Hilfe, Unfallsicherung",
        },
        {
          name: "Besondere Situationen",
          description: "Nacht, Regen, Autobahn",
        },
        // MO-Specific (2)
        { name: "Mofabedienung", description: "Lenken, Bremsen" },
        {
          name: "Sicherheitsausrüstung MO",
          description: "Helm, Schutzkleidung",
        },
      ],
    },
    {
      name: "MPU",
      description: "Vorbereitung Medizinisch-Psychologische Untersuchung",
      category: "Seminar",
      is_active: true,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 10, mins_per_hour: 90 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 1, mins_per_hour: 45 },
      ],
      chapters: [
        { name: "Einführung MPU", description: "Ziele der Untersuchung" },
        { name: "Verkehrspsychologie", description: "Verhalten, Risiken" },
        { name: "Vorbereitung MPU", description: "Fragen, Tests" },
        { name: "Verkehrsrecht", description: "Relevante Gesetze" },
      ],
    },
    {
      name: "PERFI",
      description: "Perfektionierung",
      category: "Qualifikation",
      is_active: false,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 35, mins_per_hour: 90 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 5, mins_per_hour: 45 },
      ],
      chapters: [
        { name: "Fortgeschrittene Fahrtechniken", description: "Optimierung" },
        { name: "Sicherheitsvorschriften", description: "Erweiterte Regeln" },
        { name: "Fahrphysik", description: "Dynamik, Schwerpunkt" },
        {
          name: "Wirtschaftliches Fahren",
          description: "Kraftstoffeinsparung",
        },
      ],
    },
    {
      name: "S",
      description: "Sonstige Schulung",
      category: "Sonstiges",
      is_active: false,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 4, mins_per_hour: 90 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 1, mins_per_hour: 45 },
      ],
      chapters: [
        { name: "Grundlagen Sonstiges", description: "Allgemeine Schulung" },
        { name: "Sicherheitsregeln", description: "Grundlegende Vorschriften" },
      ],
    },
    {
      name: "SBF-B",
      description: "Sportbootführerschein Binnen",
      category: "Boot",
      is_active: false,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 10, mins_per_hour: 90 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 1, mins_per_hour: 90 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 0, mins_per_hour: 45 },
      ],
      chapters: [
        {
          name: "Schifffahrtsrecht Binnen",
          description: "Regeln für Binnengewässer",
        },
        { name: "Navigation Binnen", description: "Karten, Orientierung" },
        {
          name: "Sicherheitsausrüstung",
          description: "Rettungswesten, Ausrüstung",
        },
        { name: "Manövrieren", description: "Anlegen, Wenden" },
      ],
    },
    {
      name: "SBFS",
      description: "Sportbootführerschein See",
      category: "Boot",
      is_active: false,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 12, mins_per_hour: 90 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 2, mins_per_hour: 45 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 0, mins_per_hour: 45 },
      ],
      chapters: [
        { name: "Schifffahrtsrecht See", description: "Regeln für See" },
        { name: "Navigation See", description: "Karten, GPS" },
        {
          name: "Sicherheitsausrüstung",
          description: "Rettungswesten, Ausrüstung",
        },
        { name: "Manövrieren See", description: "Anlegen, Wenden" },
      ],
    },
    {
      name: "SON",
      description: "Sonstige Schulung",
      category: "Sonstiges",
      is_active: false,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 4, mins_per_hour: 90 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 1, mins_per_hour: 45 },
      ],
      chapters: [
        { name: "Grundlagen Sonstiges", description: "Allgemeine Schulung" },
        { name: "Sicherheitsregeln", description: "Grundlegende Vorschriften" },
      ],
    },
    {
      name: "SRC",
      description: "Short Range Certificate",
      category: "Qualifikation",
      is_active: false,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 8, mins_per_hour: 90 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 1, mins_per_hour: 45 },
      ],
      chapters: [
        { name: "Funkrecht", description: "Vorschriften für Funk" },
        { name: "Funktechnik", description: "Bedienung Funkgeräte" },
        { name: "Notfallkommunikation", description: "Notrufe, Prozeduren" },
      ],
    },
    {
      name: "STAP.",
      description: "Staplerschein",
      category: "Qualifikation",
      is_active: false,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 12, mins_per_hour: 90 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 4, mins_per_hour: 45 },
      ],
      chapters: [
        { name: "Staplerbedienung", description: "Grundlagen, Steuerung" },
        { name: "Sicherheitsvorschriften", description: "Arbeitsschutz" },
        { name: "Wartung", description: "Technische Inspektion" },
        { name: "Ladevorschriften", description: "Regeln für Paletten" },
      ],
    },
    {
      name: "T",
      description: "Traktorführerschein bis 60 km/h",
      category: "Traktor",
      is_active: true,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 14, mins_per_hour: 90 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 3, mins_per_hour: 45 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 1, mins_per_hour: 45 },
      ],
      chapters: [
        // Basic (12)
        {
          name: "Persönliche Voraussetzungen",
          description: "Fitness, Alkohol, Drogen",
        },
        {
          name: "Risikofaktoren",
          description: "Ablenkung, Müdigkeit, Risikobewertung",
        },
        {
          name: "Verkehrsrecht",
          description: "Gesetze, Haftung, Versicherung",
        },
        {
          name: "Verkehrszeichen",
          description: "Warn-, Vorschrift-, Hinweiszeichen",
        },
        { name: "Vorfahrtsregeln", description: "Kreuzungen, Vorfahrtstraßen" },
        {
          name: "Geschwindigkeit und Abstand",
          description: "Tempolimits, Sicherheitsabstand",
        },
        {
          name: "Andere Verkehrsteilnehmer",
          description: "Fußgänger, Radfahrer, Einsatzfahrzeuge",
        },
        {
          name: "Fahrtechniken",
          description: "Überholen, Abbiegen, Spurwechsel",
        },
        { name: "Fahrzeugtechnik", description: "Bremsen, Reifen, Lichter" },
        {
          name: "Umweltbewusstes Fahren",
          description: "Kraftstoffeffizienz, Emissionen",
        },
        {
          name: "Unfallverhalten",
          description: "Erste Hilfe, Unfallsicherung",
        },
        {
          name: "Besondere Situationen",
          description: "Nacht, Regen, Autobahn",
        },
        // T-Specific (2)
        { name: "Traktorbedienung T", description: "Lenken, Bremsen" },
        { name: "Anhänger Traktor", description: "Vorschriften für Anhänger" },
      ],
    },
    {
      name: "UBI",
      description: "UKW-Betriebsfunkzeugnis",
      category: "Boot",
      is_active: false,
      training_details: [
        { type: TrainingHoursType.THEORY, mandatory_hours: 8, mins_per_hour: 90 },
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 1, mins_per_hour: 45 },
      ],
      chapters: [
        { name: "Funkrecht", description: "Vorschriften für UKW-Funk" },
        { name: "Funktechnik", description: "Bedienung von Funkgeräten" },
        { name: "Notfallkommunikation", description: "Notrufe, Prozeduren" },
        { name: "Navigation", description: "Funkunterstützte Navigation" },
      ],
    },
  ];

  for (const classData of classes) {
    // First, upsert the class without chapters
    const upsertedClass = await prisma.class.upsert({
      where: { name: classData.name },
      update: {
        description: classData.description,
        category: classData.category,
        is_active: classData.is_active,
        // Disconnect all existing chapters from this class
        chapters: { set: [] },
      },
      create: {
        name: classData.name,
        description: classData.description,
        category: classData.category,
        is_active: classData.is_active,
        training_details: {
          create: classData.training_details.map(detail => ({
            type: detail.type,
            mandatory_hours: detail.mandatory_hours,
            mins_per_hour: detail.mins_per_hour,
          })),
        },
      },
    });

    // Now create or connect chapters for this class (many-to-many)
    for (const chapterData of classData.chapters) {
      // Check if chapter with same name exists
      const existingChapter = await prisma.chapter.findFirst({
        where: { name: chapterData.name, deleted_at: null },
      });

      if (existingChapter) {
        // Connect existing chapter to this class
        await prisma.chapter.update({
          where: { id: existingChapter.id },
          data: {
            description: chapterData.description,
            classes: { connect: { id: upsertedClass.id } },
          },
        });
      } else {
        // Create new chapter connected to this class
        await prisma.chapter.create({
          data: {
            name: chapterData.name,
            description: chapterData.description,
            classes: { connect: { id: upsertedClass.id } },
          },
        });
      }
    }
  }

  console.log("Classes, Training Details, and Chapters seeded.");
}

async function seedPaymentMethods() {
  const paymentMethods = [
    {
      name: "Banküberweisung",
      description:
        "Eine formelle Zahlungsaufforderung mit Angaben zu Dienstleistungen, Kosten, Steuern und Zahlungsbedingungen. Enthält Aussteller/Empfänger, Rechnungsnummer, Datum, Kostenaufstellung, Mehrwertsteuer (falls zutreffend) und Zahlungsfrist. Zahlung per Banküberweisung.",
      is_active: true,
    },
    {
      name: "Bargeld (Kasse)",
      description:
        "Ein Zahlungsmittel für direkte Transaktionen, bei dem Bargeld sofort gegen Dienstleistungen getauscht wird. Es erfordert keine Bankverbindung und wird häufig für kleinere Beträge genutzt.",
      is_active: true,
    },
    {
      name: "Karte (Kasse)",
      description:
        "Ein Zahlungsbeleg für Kartenzahlungen an der Kasse. Er enthält Informationen zum Händler, Datum, Uhrzeit, Betrag, Zahlungsart und ggf. eine Transaktionsnummer.",
      is_active: true,
    },
    {
      name: "Kreditkarte",
      description:
        "Ein Zahlungsmittel für direkte Transaktionen, bei dem Bargeld sofort gegen Dienstleistungen getauscht wird.",
      is_active: true,
    },
    {
      name: "Paypal",
      description:
        "PayPal ermöglicht das einfache Erstellen und Versenden von Rechnungen sowie sichere Online-Zahlungen.",
      is_active: false,
    },
    {
      name: "Rechnung",
      description:
        "Eine formelle Zahlungsaufforderung, in der Dienstleistungen, Kosten, Steuern und Zahlungsbedingungen aufgeführt sind. Sie enthält Angaben zum Aussteller/Empfänger, Rechnungsnummer, Datum, Kostenaufstellung, Mehrwertsteuer (falls zutreffend) und eine Zahlungsfrist.",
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
      postcode: "06556",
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
      chassis_no: null as string | null,
      transmission: "Automatik",
      status: VehicleStatus.ACTIVE,
      classNames: ["BE", "B96"],
    },
    {
      id: "86218",
      name: "Anhänger BE",
      license_plate: "EF BA 45",
      chassis_no: null as string | null,
      transmission: "Schaltung",
      status: VehicleStatus.ACTIVE,
      classNames: ["BE"],
    },
    {
      id: "46460",
      name: "Ford Focus (blau grau) 676",
      license_plate: "EF BA 676",
      chassis_no: null as string | null,
      transmission: "Schaltung",
      status: VehicleStatus.ACTIVE,
      classNames: ["B", "B197", "BF17"],
    },
    {
      id: "76780",
      name: "Ford Focus (blau-grau) 382",
      license_plate: "EF BA 382",
      chassis_no: "07",
      transmission: "Schaltung",
      status: VehicleStatus.ACTIVE,
      classNames: ["B", "B197", "BF17"],
    },
    {
      id: "35923",
      name: "Ford Focus (hellblau)",
      license_plate: "EF BA 646",
      chassis_no: null as string | null,
      transmission: "Automatik",
      status: VehicleStatus.IN_MAINTENANCE,
      classNames: ["B", "B197", "BF17"],
    },
    {
      id: "21544",
      name: "Ford Focus 1",
      license_plate: "EF BA 636",
      chassis_no: null as string | null,
      transmission: "Schaltung",
      status: VehicleStatus.ACTIVE,
      classNames: ["B", "B197", "BF17"],
    },
    {
      id: "70070",
      name: "Ford Focus 626",
      license_plate: "EF BA 626",
      chassis_no: null as string | null,
      transmission: "Schaltung",
      status: VehicleStatus.ACTIVE,
      classNames: ["B", "B197", "BF17"],
    },
    {
      id: "03480",
      name: "Ford Focus Schalter 161",
      license_plate: "EF BA 161",
      chassis_no: "15",
      transmission: "Schaltung",
      status: VehicleStatus.ACTIVE,
      classNames: ["B", "B197", "BF17"],
    },
    {
      id: "87126",
      name: "Ford Focus Weiß",
      license_plate: "EF BA 616",
      chassis_no: "13",
      transmission: "Automatik",
      status: VehicleStatus.ACTIVE,
      classNames: ["B", "B197", "BF17"],
    },
    {
      id: "79219",
      name: "Ford Kuga",
      license_plate: "EF BA 185",
      chassis_no: "03",
      transmission: "Automatik",
      status: VehicleStatus.ACTIVE,
      classNames: ["B", "B197", "BF17"],
    },
    {
      id: "42767",
      name: "Ford Kuga Hybrid",
      license_plate: "EF BA 242",
      chassis_no: null as string | null,
      transmission: "Automatik",
      status: VehicleStatus.ACTIVE,
      classNames: ["B", "B197", "BF17"],
    },
    {
      id: "43189",
      name: "Honda CBR 125",
      license_plate: "EF CU 47",
      chassis_no: null as string | null,
      transmission: "Schaltung",
      status: VehicleStatus.ACTIVE,
      classNames: ["A1", "AM"],
    },
    {
      id: "54963",
      name: "Honda CB 500F",
      license_plate: "EF CU 48",
      chassis_no: null as string | null,
      transmission: "Schaltung",
      status: VehicleStatus.IN_MAINTENANCE,
      classNames: ["A2", "A"],
    },
    {
      id: "19668",
      name: "IVECO, 1A3C",
      license_plate: "EF BA 923",
      chassis_no: "16",
      transmission: "Automatik",
      status: VehicleStatus.ACTIVE,
      classNames: ["C", "CE", "C1", "C1E"],
    },
  ];

  // Upsert vehicles and connect to classes
  for (const vehicle of vehiclesData) {
    // Find matching class records for this vehicle
    const classRecords = await prisma.class.findMany({
      where: { name: { in: vehicle.classNames }, deleted_at: null },
      select: { id: true },
    });

    await prisma.vehicle.upsert({
      where: { id: vehicle.id },
      update: {
        name: vehicle.name,
        license_plate: vehicle.license_plate,
        chassis_no: vehicle.chassis_no || "",
        transmission: vehicle.transmission,
        status: vehicle.status,
        classes: { set: classRecords.map(c => ({ id: c.id })) },
      },
      create: {
        id: vehicle.id,
        name: vehicle.name,
        license_plate: vehicle.license_plate,
        chassis_no: vehicle.chassis_no || "",
        transmission: vehicle.transmission,
        status: vehicle.status,
        classes: { connect: classRecords.map(c => ({ id: c.id })) },
      },
    });
  }
  console.log("Vehicles seeded successfully (with class linkages).");
}

// ============================================================================
// License Rules Seeding
// ============================================================================

/**
 * German License Classes with their minimum ages and prerequisites
 * Based on Fahrerlaubnisverordnung (FeV)
 */
const LICENSE_PREREQUISITES = [
  // MOTORCYCLE CLASSES
  {
    targetClass: "AM",
    requiredClass: null,
    minAge: 15,
    examMinAge: 15,
    minMonthsHeld: 0,
    allowsBf17: false,
    notes: "Moped bis 45 km/h",
  },
  {
    targetClass: "A1",
    requiredClass: null,
    minAge: 16,
    examMinAge: 16,
    minMonthsHeld: 0,
    allowsBf17: false,
    notes: "Leichtkrafträder bis 125 ccm",
  },
  {
    targetClass: "A2",
    requiredClass: null,
    minAge: 18,
    examMinAge: 18,
    minMonthsHeld: 0,
    allowsBf17: false,
    notes: "Motorräder bis 35 kW",
  },
  {
    targetClass: "A2",
    requiredClass: "A1",
    minAge: 18,
    examMinAge: 18,
    minMonthsHeld: 24,
    allowsBf17: false,
    notes: "Nach 2 Jahren A1",
  },
  {
    targetClass: "A",
    requiredClass: null,
    minAge: 24,
    examMinAge: 24,
    minMonthsHeld: 0,
    allowsBf17: false,
    notes: "Direkteinstieg",
  },
  {
    targetClass: "A",
    requiredClass: "A2",
    minAge: 20,
    examMinAge: 20,
    minMonthsHeld: 24,
    allowsBf17: false,
    notes: "Nach 2 Jahren A2",
  },
  // CAR CLASSES
  {
    targetClass: "B",
    requiredClass: null,
    minAge: 17,
    examMinAge: 17,
    minMonthsHeld: 0,
    allowsBf17: true,
    notes: "BF17",
  },
  {
    targetClass: "B197",
    requiredClass: null,
    minAge: 17,
    examMinAge: 17,
    minMonthsHeld: 0,
    allowsBf17: true,
    notes: "Automatik mit Schaltkompetenz",
  },
  {
    targetClass: "BE",
    requiredClass: "B",
    minAge: 17,
    examMinAge: 17,
    minMonthsHeld: 0,
    allowsBf17: true,
    notes: "Anhänger über 750 kg",
  },
  {
    targetClass: "B96",
    requiredClass: "B",
    minAge: 17,
    examMinAge: 17,
    minMonthsHeld: 0,
    allowsBf17: true,
    notes: "Nur Schulung",
  },
  // TRUCK CLASSES
  {
    targetClass: "C1",
    requiredClass: "B",
    minAge: 18,
    examMinAge: 18,
    minMonthsHeld: 0,
    allowsBf17: false,
    notes: "LKW 3.5-7.5 t",
  },
  {
    targetClass: "C1E",
    requiredClass: "C1",
    minAge: 18,
    examMinAge: 18,
    minMonthsHeld: 0,
    allowsBf17: false,
    notes: "C1 mit Anhänger",
  },
  {
    targetClass: "C",
    requiredClass: "B",
    minAge: 21,
    examMinAge: 21,
    minMonthsHeld: 0,
    allowsBf17: false,
    notes: "LKW über 7.5 t",
  },
  {
    targetClass: "CE",
    requiredClass: "C",
    minAge: 21,
    examMinAge: 21,
    minMonthsHeld: 0,
    allowsBf17: false,
    notes: "LKW mit Anhänger",
  },
  // BUS CLASSES
  {
    targetClass: "D1",
    requiredClass: "B",
    minAge: 21,
    examMinAge: 21,
    minMonthsHeld: 0,
    allowsBf17: false,
    notes: "Kleinbusse",
  },
  {
    targetClass: "D1E",
    requiredClass: "D1",
    minAge: 21,
    examMinAge: 21,
    minMonthsHeld: 0,
    allowsBf17: false,
    notes: "D1 mit Anhänger",
  },
  {
    targetClass: "D",
    requiredClass: "B",
    minAge: 24,
    examMinAge: 24,
    minMonthsHeld: 0,
    allowsBf17: false,
    notes: "Busse",
  },
  {
    targetClass: "DE",
    requiredClass: "D",
    minAge: 24,
    examMinAge: 24,
    minMonthsHeld: 0,
    allowsBf17: false,
    notes: "Bus mit Anhänger",
  },
  // SPECIAL CLASSES
  {
    targetClass: "L",
    requiredClass: null,
    minAge: 16,
    examMinAge: 16,
    minMonthsHeld: 0,
    allowsBf17: false,
    notes: "Land- und forstwirtschaftliche Zugmaschinen",
  },
  {
    targetClass: "T",
    requiredClass: null,
    minAge: 16,
    examMinAge: 16,
    minMonthsHeld: 0,
    allowsBf17: false,
    notes: "Zugmaschinen bis 60 km/h",
  },
];

const LICENSE_CREDIT_RULES = [
  // Motorcycle step-ups: A1→A2, A2→A
  {
    sourceClass: "A1",
    targetClass: "A2",
    trainingType: TrainingHoursType.THEORY,
    creditType: CreditRuleType.WAIVE,
    creditValue: 0,
    minMonthsHeld: 24,
    notes: "Keine Theorie nach 2 Jahren A1",
  },
  {
    sourceClass: "A1",
    targetClass: "A2",
    trainingType: TrainingHoursType.PRACTICAL,
    creditType: CreditRuleType.REDUCE_HOURS,
    creditValue: 6,
    minMonthsHeld: 24,
    notes: "Reduzierte Praxis",
  },
  {
    sourceClass: "A2",
    targetClass: "A",
    trainingType: TrainingHoursType.THEORY,
    creditType: CreditRuleType.WAIVE,
    creditValue: 0,
    minMonthsHeld: 24,
    notes: "Keine Theorie nach 2 Jahren A2",
  },
  {
    sourceClass: "A2",
    targetClass: "A",
    trainingType: TrainingHoursType.PRACTICAL,
    creditType: CreditRuleType.REDUCE_HOURS,
    creditValue: 6,
    minMonthsHeld: 24,
    notes: "Reduzierte Praxis",
  },
  // B→A: Cross-category credit
  {
    sourceClass: "B",
    targetClass: "A1",
    trainingType: TrainingHoursType.THEORY,
    creditType: CreditRuleType.REDUCE_HOURS,
    creditValue: 6,
    minMonthsHeld: null,
    notes: "Grundstoff entfällt",
  },
  {
    sourceClass: "B",
    targetClass: "A2",
    trainingType: TrainingHoursType.THEORY,
    creditType: CreditRuleType.REDUCE_HOURS,
    creditValue: 6,
    minMonthsHeld: null,
    notes: "Grundstoff entfällt",
  },
  {
    sourceClass: "B",
    targetClass: "A",
    trainingType: TrainingHoursType.THEORY,
    creditType: CreditRuleType.REDUCE_HOURS,
    creditValue: 6,
    minMonthsHeld: null,
    notes: "Grundstoff entfällt",
  },
  // B197→B: Only gear competency needed
  {
    sourceClass: "B197",
    targetClass: "B",
    trainingType: TrainingHoursType.PRACTICAL,
    creditType: CreditRuleType.REDUCE_HOURS,
    creditValue: 10,
    minMonthsHeld: null,
    notes: "Nur Schaltkompetenz",
  },
  {
    sourceClass: "B197",
    targetClass: "B",
    trainingType: TrainingHoursType.THEORY,
    creditType: CreditRuleType.WAIVE,
    creditValue: 0,
    minMonthsHeld: null,
    notes: "Keine Theorie",
  },
  // Truck upgrades
  {
    sourceClass: "C1",
    targetClass: "C",
    trainingType: TrainingHoursType.THEORY,
    creditType: CreditRuleType.REDUCE_HOURS,
    creditValue: 4,
    minMonthsHeld: null,
    notes: "Reduzierte Theorie",
  },
  {
    sourceClass: "C1",
    targetClass: "C",
    trainingType: TrainingHoursType.PRACTICAL,
    creditType: CreditRuleType.REDUCE_HOURS,
    creditValue: 6,
    minMonthsHeld: null,
    notes: "Reduzierte Praxis",
  },
  {
    sourceClass: "C",
    targetClass: "CE",
    trainingType: TrainingHoursType.THEORY,
    creditType: CreditRuleType.WAIVE,
    creditValue: 0,
    minMonthsHeld: null,
    notes: "Kombinierte Ausbildung",
  },
  // Bus upgrades
  {
    sourceClass: "D1",
    targetClass: "D",
    trainingType: TrainingHoursType.THEORY,
    creditType: CreditRuleType.REDUCE_HOURS,
    creditValue: 6,
    minMonthsHeld: null,
    notes: "Reduzierte Theorie",
  },
  {
    sourceClass: "D1",
    targetClass: "D",
    trainingType: TrainingHoursType.PRACTICAL,
    creditType: CreditRuleType.REDUCE_HOURS,
    creditValue: 8,
    minMonthsHeld: null,
    notes: "Reduzierte Praxis",
  },
  // Cross-category C↔D
  {
    sourceClass: "C",
    targetClass: "D",
    trainingType: TrainingHoursType.THEORY,
    creditType: CreditRuleType.REDUCE_HOURS,
    creditValue: 8,
    minMonthsHeld: null,
    notes: "Vorbesitz C",
  },
  {
    sourceClass: "C",
    targetClass: "D",
    trainingType: TrainingHoursType.PRACTICAL,
    creditType: CreditRuleType.REDUCE_HOURS,
    creditValue: 14,
    minMonthsHeld: null,
    notes: "Vorbesitz C",
  },
  {
    sourceClass: "D",
    targetClass: "C",
    trainingType: TrainingHoursType.THEORY,
    creditType: CreditRuleType.REDUCE_HOURS,
    creditValue: 8,
    minMonthsHeld: null,
    notes: "Vorbesitz D",
  },
  {
    sourceClass: "D",
    targetClass: "C",
    trainingType: TrainingHoursType.PRACTICAL,
    creditType: CreditRuleType.REDUCE_HOURS,
    creditValue: 14,
    minMonthsHeld: null,
    notes: "Vorbesitz D",
  },
];

async function seedLicensePrerequisites() {
  console.log("Seeding license prerequisites...");
  let created = 0;
  let skipped = 0;

  for (const prereq of LICENSE_PREREQUISITES) {
    const targetClass = await prisma.class.findFirst({
      where: { name: prereq.targetClass, deleted_at: null },
    });
    if (!targetClass) {
      console.log(`  ⚠️  Target class ${prereq.targetClass} not found`);
      skipped++;
      continue;
    }

    let requiredClassId: string | null = null;
    if (prereq.requiredClass) {
      const requiredClass = await prisma.class.findFirst({
        where: { name: prereq.requiredClass, deleted_at: null },
      });
      if (!requiredClass) {
        console.log(`  ⚠️  Required class ${prereq.requiredClass} not found`);
        skipped++;
        continue;
      }
      requiredClassId = requiredClass.id;
    }

    const existing = await prisma.licensePrerequisite.findFirst({
      where: {
        target_class_id: targetClass.id,
        required_class_id: requiredClassId,
        deleted_at: null,
      },
    });

    if (existing) {
      skipped++;
      continue;
    }

    await prisma.licensePrerequisite.create({
      data: {
        target_class_id: targetClass.id,
        required_class_id: requiredClassId,
        min_age: prereq.minAge,
        exam_min_age: prereq.examMinAge,
        min_months_held: prereq.minMonthsHeld > 0 ? prereq.minMonthsHeld : null,
        allows_bf17: prereq.allowsBf17,
        notes: prereq.notes,
      },
    });
    created++;
  }

  console.log(`License prerequisites: ${created} created, ${skipped} skipped.`);
}

async function seedLicenseCreditRules() {
  console.log("Seeding license credit rules...");
  let created = 0;
  let skipped = 0;

  for (const rule of LICENSE_CREDIT_RULES) {
    const sourceClass = await prisma.class.findFirst({
      where: { name: rule.sourceClass, deleted_at: null },
    });
    const targetClass = await prisma.class.findFirst({
      where: { name: rule.targetClass, deleted_at: null },
    });

    if (!sourceClass || !targetClass) {
      skipped++;
      continue;
    }

    const existing = await prisma.licenseCreditRule.findFirst({
      where: {
        source_class_id: sourceClass.id,
        target_class_id: targetClass.id,
        training_type: rule.trainingType,
        deleted_at: null,
      },
    });

    if (existing) {
      skipped++;
      continue;
    }

    await prisma.licenseCreditRule.create({
      data: {
        source_class_id: sourceClass.id,
        target_class_id: targetClass.id,
        training_type: rule.trainingType,
        credit_type: rule.creditType,
        credit_value: rule.creditValue,
        min_months_held: rule.minMonthsHeld,
        description: rule.notes,
      },
    });
    created++;
  }

  console.log(`License credit rules: ${created} created, ${skipped} skipped.`);
}

async function seedCompanySettings() {
  console.log("Seeding company settings...");

  // Check if company settings already exist
  const existingSettings = await prisma.companySettings.findFirst();

  if (existingSettings) {
    console.log("Company settings already exist, skipping.");
    return;
  }

  await prisma.companySettings.create({
    data: {
      // Basic Info
      company_name: "BA-Bildungsakademie GmbH",
      company_email: "service@ba-bildungsakademie.de",
      company_phone_1: "+49 361 123456",
      company_website: "https://www.ba-bildungsakademie.de",

      // Address
      address: "Mittelhäuser Str. 70",
      city: "Erfurt",
      postcode: "99089",
      country: "Deutschland",

      // Legal Info
      tax_id: "12/345/67890",
      vat_number: "DE123456789",
      registration_number: "HRB 12345",
      registration_court: "Amtsgericht Erfurt",
      managing_directors: "Max Mustermann",

      // Banking (for invoices)
      bank_name: "Sparkasse Erfurt",
      bank_iban: "DE89370400440532013000",
      bank_bic: "COBADEFFXXX",
      bank_account_holder: "BA-Bildungsakademie GmbH",

      // Credit Limits (use schema defaults)
      default_student_credit_limit: 500.0,
      default_benefactor_credit_limit: 2000.0,

      // Billing Configuration
      billing_timing: "ON_COMPLETION",

      // Opening Hours (weekdays 09:00-18:00, weekends closed - schema defaults)
      monday_is_open: true,
      monday_open_time: "09:00",
      monday_close_time: "18:00",
      tuesday_is_open: true,
      tuesday_open_time: "09:00",
      tuesday_close_time: "18:00",
      wednesday_is_open: true,
      wednesday_open_time: "09:00",
      wednesday_close_time: "18:00",
      thursday_is_open: true,
      thursday_open_time: "09:00",
      thursday_close_time: "18:00",
      friday_is_open: true,
      friday_open_time: "09:00",
      friday_close_time: "18:00",
      saturday_is_open: false,
      saturday_open_time: null,
      saturday_close_time: null,
      sunday_is_open: false,
      sunday_open_time: null,
      sunday_close_time: null,
    },
  });

  console.log("Company settings seeded successfully.");
}

// ============================================================================
// DATA RETENTION CONFIGURATION SEEDING
// ============================================================================

interface RetentionConfigSeed {
  entity_name: string;
  display_name: string;
  category: "user" | "financial" | "operational" | "audit";
  soft_delete_days: number;
  min_retention_days: number;
  allow_hard_delete: boolean;
  requires_anonymization: boolean;
  legal_basis?: string;
  delete_permission?: string;
}

const DATA_RETENTION_CONFIGS: RetentionConfigSeed[] = [
  // User-related entities
  {
    entity_name: "User",
    display_name: "Users",
    category: "user",
    soft_delete_days: 90,
    min_retention_days: 0,
    allow_hard_delete: true, // Hard delete if no mutations
    requires_anonymization: true,
    legal_basis: "GDPR Art. 17 - Right to erasure",
    delete_permission: "users:delete",
  },
  {
    entity_name: "Account",
    display_name: "Accounts",
    category: "user",
    soft_delete_days: 90,
    min_retention_days: 0,
    allow_hard_delete: false, // Always soft delete (has sessions, audit logs)
    requires_anonymization: false,
    delete_permission: "users:delete",
  },
  {
    entity_name: "Student",
    display_name: "Students",
    category: "user",
    soft_delete_days: 90,
    min_retention_days: 3650, // 10 years - German driving school law
    allow_hard_delete: false,
    requires_anonymization: true,
    legal_basis: "FahsechG § 48 - Fahrschülerausbildung Aufbewahrung (10 Jahre)",
    delete_permission: "students:delete",
  },
  {
    entity_name: "DrivingInstructor",
    display_name: "Driving Instructors",
    category: "user",
    soft_delete_days: 90,
    min_retention_days: 3650, // 10 years - Employment records
    allow_hard_delete: false,
    requires_anonymization: true,
    legal_basis: "German employment law - personnel records (10 Jahre)",
    delete_permission: "instructors:delete",
  },

  // Financial entities
  {
    entity_name: "TrainingInvoice",
    display_name: "Training Invoices",
    category: "financial",
    soft_delete_days: 90,
    min_retention_days: 3650, // 10 years - Tax law
    allow_hard_delete: false,
    requires_anonymization: false,
    legal_basis: "AO § 147 - Ordnungsvorschriften für Buchführung (10 Jahre)",
  },
  {
    entity_name: "CreditTransaction",
    display_name: "Credit Transactions",
    category: "financial",
    soft_delete_days: 90,
    min_retention_days: 3650, // 10 years - Financial records
    allow_hard_delete: false,
    requires_anonymization: false,
    legal_basis: "HGB § 257 - Aufbewahrung von Unterlagen (10 Jahre)",
  },
  {
    entity_name: "Payment",
    display_name: "Payments",
    category: "financial",
    soft_delete_days: 90,
    min_retention_days: 3650, // 10 years
    allow_hard_delete: false,
    requires_anonymization: false,
    legal_basis: "AO § 147 - Ordnungsvorschriften für Buchführung (10 Jahre)",
  },

  // Operational entities
  {
    entity_name: "TrainingAppointment",
    display_name: "Training Appointments",
    category: "operational",
    soft_delete_days: 60,
    min_retention_days: 365, // 1 year
    allow_hard_delete: false,
    requires_anonymization: false,
    delete_permission: "appointments:delete",
  },
  {
    entity_name: "Lesson",
    display_name: "Lessons",
    category: "operational",
    soft_delete_days: 60,
    min_retention_days: 3650, // 10 years - Part of training records
    allow_hard_delete: false,
    requires_anonymization: false,
    legal_basis: "FahsechG § 48 - Fahrschülerausbildung Aufbewahrung",
    delete_permission: "lessons:delete",
  },
  {
    entity_name: "BookingRequest",
    display_name: "Booking Requests",
    category: "operational",
    soft_delete_days: 60,
    min_retention_days: 365, // 1 year
    allow_hard_delete: false,
    requires_anonymization: false,
  },
  {
    entity_name: "LessonOffer",
    display_name: "Lesson Offers",
    category: "operational",
    soft_delete_days: 30,
    min_retention_days: 90,
    allow_hard_delete: true, // Ephemeral data
    requires_anonymization: false,
  },

  // Audit entities
  {
    entity_name: "AuditLog",
    display_name: "Audit Logs",
    category: "audit",
    soft_delete_days: 365,
    min_retention_days: 2555, // 7 years - Compliance audit
    allow_hard_delete: false,
    requires_anonymization: false,
    legal_basis: "GDPR Art. 30 - Records of processing activities",
  },
  {
    entity_name: "LoginLog",
    display_name: "Login Logs",
    category: "audit",
    soft_delete_days: 30,
    min_retention_days: 90,
    allow_hard_delete: true, // Security logs can be purged
    requires_anonymization: false,
  },
  {
    entity_name: "Session",
    display_name: "Sessions",
    category: "audit",
    soft_delete_days: 7,
    min_retention_days: 30,
    allow_hard_delete: true, // Ephemeral data
    requires_anonymization: false,
  },

  // Additional operational entities
  {
    entity_name: "Vehicle",
    display_name: "Vehicles",
    category: "operational",
    soft_delete_days: 90,
    min_retention_days: 365,
    allow_hard_delete: false,
    requires_anonymization: false,
    delete_permission: "vehicles:delete",
  },
  {
    entity_name: "Branch",
    display_name: "Branches",
    category: "operational",
    soft_delete_days: 90,
    min_retention_days: 365,
    allow_hard_delete: false,
    requires_anonymization: false,
  },
  {
    entity_name: "Role",
    display_name: "Roles",
    category: "user",
    soft_delete_days: 90,
    min_retention_days: 0,
    allow_hard_delete: false, // Always soft delete (may have historical assignments)
    requires_anonymization: false,
    delete_permission: "roles:delete",
  },
];

async function seedDataRetentionConfigs() {
  console.log("Seeding data retention configurations...");

  let created = 0;
  let updated = 0;

  for (const config of DATA_RETENTION_CONFIGS) {
    const existing = await prisma.dataRetentionConfig.findUnique({
      where: { entity_name: config.entity_name },
    });

    if (existing) {
      // Update existing config (preserve admin customizations for soft_delete_days)
      await prisma.dataRetentionConfig.update({
        where: { id: existing.id },
        data: {
          display_name: config.display_name,
          category: config.category,
          // Don't override soft_delete_days if admin customized it
          min_retention_days: config.min_retention_days,
          allow_hard_delete: config.allow_hard_delete,
          requires_anonymization: config.requires_anonymization,
          legal_basis: config.legal_basis,
          delete_permission: config.delete_permission,
        },
      });
      updated++;
    } else {
      // Create new config
      await prisma.dataRetentionConfig.create({
        data: {
          entity_name: config.entity_name,
          display_name: config.display_name,
          category: config.category,
          soft_delete_days: config.soft_delete_days,
          min_retention_days: config.min_retention_days,
          allow_hard_delete: config.allow_hard_delete,
          requires_anonymization: config.requires_anonymization,
          legal_basis: config.legal_basis,
          delete_permission: config.delete_permission,
        },
      });
      created++;
    }
  }

  console.log(`Data retention configs: ${created} created, ${updated} updated.`);
}

// ============================================================================
// PHASE 2: ADMIN ACCOUNT CREATION
// ============================================================================

async function seedAdminAccount() {
  console.log("\n=== Seeding Admin Account ===");

  const adminEmail = SEED_ADMIN_EMAIL;
  const adminPassword = SEED_ADMIN_PASSWORD;

  // Check if account already exists
  const existingAccount = await prisma.account.findUnique({
    where: { email: adminEmail },
  });

  if (existingAccount) {
    console.log(`Admin account ${adminEmail} already exists, skipping creation.`);
    // Still ensure SUPER_ADMIN role is assigned
    await assignSuperAdminToAccount(adminEmail);
    return;
  }

  // Create User record
  const user = await prisma.user.create({
    data: {
      first_name: "Admin",
      last_name: "User",
      email: adminEmail,
      email_verified: new Date(),
      status: "ACTIVE",
    },
  });

  // Hash password
  const hashedPassword = await bcrypt.hash(adminPassword, 12);

  // Create Account record linked to the User
  await prisma.account.create({
    data: {
      email: adminEmail,
      password: hashedPassword,
      is_active: true,
      email_verified: true,
      email_verified_at: new Date(),
      entity_type: EntityType.USER,
      entity_id: user.id,
      userId: user.id,
      provider: "local",
    },
  });

  console.log(`Admin account created: ${adminEmail}`);

  // Assign SUPER_ADMIN role
  await assignSuperAdminToAccount(adminEmail);
  console.log("=== Admin Account Seeding Complete ===\n");
}

// ============================================================================
// PHASE 3: DEMO ENTITIES (only in "demo" mode)
// ============================================================================

// Helper: generate a deterministic ID for demo entities
function demoId(prefix: string, num: number): string {
  return `${prefix}${String(num).padStart(5, "0")}`;
}

async function seedDemoInstructors() {
  console.log("\n=== Seeding Demo Instructors ===");

  const erfurtBranch = await prisma.branch.findFirst({ where: { name: "Erfurt Niederlassung" } });
  const somBranch = await prisma.branch.findFirst({ where: { name: "Sömmerda" } });

  if (!erfurtBranch || !somBranch) {
    console.log("Branches not found, skipping demo instructors.");
    return;
  }

  // Find classes for instructor assignment
  const classB = await prisma.class.findFirst({ where: { name: "B", deleted_at: null } });
  const classB197 = await prisma.class.findFirst({ where: { name: "B197", deleted_at: null } });
  const classBE = await prisma.class.findFirst({ where: { name: "BE", deleted_at: null } });
  const classA = await prisma.class.findFirst({ where: { name: "A", deleted_at: null } });
  const classA2 = await prisma.class.findFirst({ where: { name: "A2", deleted_at: null } });
  const classC = await prisma.class.findFirst({ where: { name: "C", deleted_at: null } });
  const classCE = await prisma.class.findFirst({ where: { name: "CE", deleted_at: null } });

  const instructors = [
    {
      id: demoId("DI", 1),
      first_name: "Thomas",
      last_name: "Müller",
      gender: "Herr",
      birthday: "15.03.1978",
      email: "thomas.mueller@ba-bildungsakademie.de",
      telephone: "+49 361 5551001",
      address: "Bahnhofstraße 12",
      city: "Erfurt",
      postcode: "99084",
      country: "Deutschland",
      salutation: "Herr",
      branch_Id: erfurtBranch.id,
      training_classes: ["B", "B197", "BE", "A", "A2"],
      classIds: [classB?.id, classB197?.id, classBE?.id, classA?.id, classA2?.id].filter(
        Boolean
      ) as string[],
      additional_info: "Erfahrener Fahrlehrer seit 2005. Spezialisiert auf PKW und Motorrad.",
    },
    {
      id: demoId("DI", 2),
      first_name: "Sabine",
      last_name: "Fischer",
      gender: "Frau",
      birthday: "22.07.1985",
      email: "sabine.fischer@ba-bildungsakademie.de",
      telephone: "+49 361 5551002",
      address: "Anger 45",
      city: "Erfurt",
      postcode: "99084",
      country: "Deutschland",
      salutation: "Frau",
      branch_Id: erfurtBranch.id,
      training_classes: ["B", "B197", "BF17"],
      classIds: [classB?.id, classB197?.id].filter(Boolean) as string[],
      additional_info: "Spezialisiert auf Fahranfänger und BF17.",
    },
    {
      id: demoId("DI", 3),
      first_name: "Klaus",
      last_name: "Weber",
      gender: "Herr",
      birthday: "08.11.1972",
      email: "klaus.weber@ba-bildungsakademie.de",
      telephone: "+49 3634 5551003",
      address: "Weißenseerstr. 10",
      city: "Sömmerda",
      postcode: "99610",
      country: "Deutschland",
      salutation: "Herr",
      branch_Id: somBranch.id,
      training_classes: ["B", "B197", "C", "CE"],
      classIds: [classB?.id, classB197?.id, classC?.id, classCE?.id].filter(Boolean) as string[],
      additional_info: "LKW-Fahrlehrer mit Erfahrung im Berufskraftfahrer-Bereich.",
    },
  ];

  for (const inst of instructors) {
    const existing = await prisma.drivingInstructor.findUnique({ where: { id: inst.id } });
    if (existing) {
      console.log(`  Instructor ${inst.first_name} ${inst.last_name} already exists, skipping.`);
      continue;
    }

    // Create User for the instructor
    const user = await prisma.user.create({
      data: {
        first_name: inst.first_name,
        last_name: inst.last_name,
        email: inst.email,
        email_verified: new Date(),
        phone: inst.telephone,
        address: inst.address,
        city: inst.city,
        postcode: inst.postcode,
        country: inst.country,
        salutation: inst.salutation,
        status: "ACTIVE",
      },
    });

    // Create DrivingInstructor
    await prisma.drivingInstructor.create({
      data: {
        id: inst.id,
        first_name: inst.first_name,
        last_name: inst.last_name,
        gender: inst.gender,
        birthday: inst.birthday,
        email: inst.email,
        telephone: inst.telephone,
        address: inst.address,
        city: inst.city,
        postcode: inst.postcode,
        country: inst.country,
        salutation: inst.salutation,
        branch_Id: inst.branch_Id,
        training_classes: inst.training_classes,
        additional_info: inst.additional_info,
        user_id: user.id,
        status: InstructorStatus.ACTIVE,
        classes: { connect: inst.classIds.map(id => ({ id })) },
      },
    });

    // Create Account for the instructor
    const hashedPassword = await bcrypt.hash(SEED_ADMIN_PASSWORD, 12);
    await prisma.account.create({
      data: {
        email: inst.email,
        password: hashedPassword,
        is_active: true,
        email_verified: true,
        email_verified_at: new Date(),
        entity_type: EntityType.INSTRUCTOR,
        entity_id: inst.id,
        userId: user.id,
        provider: "local",
      },
    });

    // Assign INSTRUCTOR role
    const instructorRole = await prisma.role.findUnique({ where: { name: "INSTRUCTOR" } });
    if (instructorRole) {
      const account = await prisma.account.findUnique({ where: { email: inst.email } });
      if (account) {
        await prisma.accountRole.create({
          data: { account_id: account.id, role_id: instructorRole.id },
        });
      }
    }

    // Create booking settings
    await prisma.instructorBookingSettings.create({
      data: {
        instructor_id: inst.id,
        auto_approve: false,
        request_expiry_hours: 48,
        booking_window_days: 14,
        min_notice_hours: 2,
      },
    });

    // Create mobile settings
    await prisma.instructorMobileSettings.create({
      data: {
        instructor_id: inst.id,
        mobile_access_enabled: true,
        push_notifications_enabled: true,
        availability_self_edit: true,
        student_contact_visible: true,
        lesson_management_mode: "FULL",
        document_access_enabled: true,
        offline_caching_enabled: true,
      },
    });

    console.log(`  Created instructor: ${inst.first_name} ${inst.last_name} (${inst.email})`);
  }

  console.log("=== Demo Instructors Seeded ===\n");
}

async function seedDemoAvailability() {
  console.log("Seeding demo instructor availability...");

  const instructors = await prisma.drivingInstructor.findMany({
    where: { id: { in: [demoId("DI", 1), demoId("DI", 2), demoId("DI", 3)] }, deleted_at: null },
  });

  const weekdays: Day[] = [Day.MONDAY, Day.TUESDAY, Day.WEDNESDAY, Day.THURSDAY, Day.FRIDAY];

  for (const inst of instructors) {
    // Check if availability already exists
    const existingCount = await prisma.availability.count({
      where: { instructor_id: inst.id, deleted_at: null },
    });
    if (existingCount > 0) {
      console.log(
        `  Availability for ${inst.first_name} ${inst.last_name} already exists, skipping.`
      );
      continue;
    }

    for (const day of weekdays) {
      // Morning block: 08:00-12:00
      await prisma.availability.create({
        data: {
          day,
          from_time: "08:00",
          till_time: "12:00",
          instructor_id: inst.id,
          is_available: true,
        },
      });
      // Afternoon block: 13:00-17:00 (Mon-Thu), 13:00-15:00 (Fri)
      await prisma.availability.create({
        data: {
          day,
          from_time: "13:00",
          till_time: day === Day.FRIDAY ? "15:00" : "17:00",
          instructor_id: inst.id,
          is_available: true,
        },
      });
    }

    // Saturday morning for instructor 1 only (motorcycle lessons)
    if (inst.id === demoId("DI", 1)) {
      await prisma.availability.create({
        data: {
          day: Day.SATURDAY,
          from_time: "09:00",
          till_time: "13:00",
          instructor_id: inst.id,
          is_available: true,
        },
      });
    }

    console.log(`  Created availability for ${inst.first_name} ${inst.last_name}`);
  }

  console.log("Demo availability seeded.");
}

async function seedDemoPriceLists() {
  console.log("\n=== Seeding Demo Price Lists ===");

  // Check if a standard price list already exists
  const existingPriceList = await prisma.priceList.findFirst({
    where: { is_standard: true, deleted_at: null },
  });
  if (existingPriceList) {
    console.log("Standard price list already exists, skipping.");
    return;
  }

  // Find class B and its entry types
  const classB = await prisma.class.findFirst({ where: { name: "B", deleted_at: null } });
  const classA = await prisma.class.findFirst({ where: { name: "A", deleted_at: null } });
  const classA2 = await prisma.class.findFirst({ where: { name: "A2", deleted_at: null } });
  const classBE = await prisma.class.findFirst({ where: { name: "BE", deleted_at: null } });

  if (!classB) {
    console.log("Class B not found, skipping price lists.");
    return;
  }

  // Find tax rates
  const taxFree = await prisma.taxRate.findFirst({
    where: { rate: 0, description: { contains: "§ 4" } },
  });
  const tax19 = await prisma.taxRate.findFirst({ where: { rate: 19 } });

  if (!taxFree || !tax19) {
    console.log("Tax rates not found, skipping price lists.");
    return;
  }

  // Find entry types
  const entryTypes = await prisma.priceListEntryType.findMany();
  const typeMap = new Map(entryTypes.map(et => [et.name, et.id]));

  // Create standard price list
  const priceList = await prisma.priceList.create({
    data: {
      name: "Standard 2025",
      is_standard: true,
    },
  });

  // Realistic German driving school prices for Class B
  const classBItems = [
    { entryType: "Grundbetrag", mainPrice: 420.0, taxId: taxFree.id, desc: "Grundbetrag Klasse B" },
    {
      entryType: "Grundbetrag Erweiterung",
      mainPrice: 280.0,
      taxId: taxFree.id,
      desc: "Grundbetrag Erweiterung",
    },
    {
      entryType: "Lehrmaterial",
      mainPrice: 89.0,
      taxId: tax19.id,
      desc: "Lehrmaterial (App + Buch)",
    },
    {
      entryType: "PRACTICAL",
      mainPrice: 62.0,
      taxId: taxFree.id,
      desc: "Übungsfahrstunde (45 Min.)",
    },
    {
      entryType: "SPECIAL_RURAL",
      mainPrice: 72.0,
      taxId: taxFree.id,
      desc: "Überlandfahrt (45 Min.)",
    },
    {
      entryType: "SPECIAL_HIGHWAY",
      mainPrice: 72.0,
      taxId: taxFree.id,
      desc: "Autobahnfahrt (45 Min.)",
    },
    {
      entryType: "Nachtfahrt/Beleuchtungsfahrt",
      mainPrice: 72.0,
      taxId: taxFree.id,
      desc: "Beleuchtungsfahrt (45 Min.)",
    },
    {
      entryType: "Prüfungsfahrt",
      mainPrice: 72.0,
      taxId: taxFree.id,
      desc: "Vorstellung zur praktischen Prüfung",
    },
    {
      entryType: "Theoretische Prüfung",
      mainPrice: 22.49,
      taxId: tax19.id,
      desc: "TÜV-Gebühr Theorieprüfung",
    },
    {
      entryType: "Praktische Prüfung",
      mainPrice: 116.93,
      taxId: tax19.id,
      desc: "TÜV-Gebühr praktische Prüfung",
    },
    {
      entryType: "Sonstige/Fehlstunde",
      mainPrice: 42.0,
      taxId: taxFree.id,
      desc: "Fehlstunde / verspäte Absage",
    },
    { entryType: "Schaltstunde", mainPrice: 62.0, taxId: taxFree.id, desc: "Schaltstunde" },
  ];

  for (const item of classBItems) {
    const entryTypeId = typeMap.get(item.entryType);
    if (!entryTypeId) continue;

    await prisma.priceListItem.create({
      data: {
        description: item.desc,
        main_class_price: item.mainPrice,
        additional_class_price: 0,
        upgrade_price: 0,
        price_list_id: priceList.id,
        tax_rate_id: item.taxId,
        entry_type_id: entryTypeId,
        class_id: classB.id,
        auto_book_on_registration:
          item.entryType === "Grundbetrag" || item.entryType === "Lehrmaterial",
      },
    });
  }

  // Class A2 prices (subset)
  if (classA2) {
    const classA2Items = [
      {
        entryType: "Grundbetrag",
        mainPrice: 450.0,
        taxId: taxFree.id,
        desc: "Grundbetrag Klasse A2",
      },
      {
        entryType: "PRACTICAL",
        mainPrice: 68.0,
        taxId: taxFree.id,
        desc: "Übungsfahrstunde A2 (45 Min.)",
      },
      {
        entryType: "SPECIAL_RURAL",
        mainPrice: 78.0,
        taxId: taxFree.id,
        desc: "Überlandfahrt A2 (45 Min.)",
      },
      {
        entryType: "SPECIAL_HIGHWAY",
        mainPrice: 78.0,
        taxId: taxFree.id,
        desc: "Autobahnfahrt A2 (45 Min.)",
      },
      {
        entryType: "Nachtfahrt/Beleuchtungsfahrt",
        mainPrice: 78.0,
        taxId: taxFree.id,
        desc: "Beleuchtungsfahrt A2 (45 Min.)",
      },
    ];

    for (const item of classA2Items) {
      const entryTypeId = typeMap.get(item.entryType);
      if (!entryTypeId) continue;

      await prisma.priceListItem.create({
        data: {
          description: item.desc,
          main_class_price: item.mainPrice,
          additional_class_price: 0,
          upgrade_price: 0,
          price_list_id: priceList.id,
          tax_rate_id: item.taxId,
          entry_type_id: entryTypeId,
          class_id: classA2.id,
        },
      });
    }
  }

  // Class BE prices (subset)
  if (classBE) {
    const classBEItems = [
      {
        entryType: "Grundbetrag",
        mainPrice: 320.0,
        taxId: taxFree.id,
        desc: "Grundbetrag Klasse BE",
      },
      {
        entryType: "PRACTICAL",
        mainPrice: 72.0,
        taxId: taxFree.id,
        desc: "Übungsfahrstunde BE (45 Min.)",
      },
      {
        entryType: "SPECIAL_RURAL",
        mainPrice: 82.0,
        taxId: taxFree.id,
        desc: "Überlandfahrt BE (45 Min.)",
      },
      {
        entryType: "SPECIAL_HIGHWAY",
        mainPrice: 82.0,
        taxId: taxFree.id,
        desc: "Autobahnfahrt BE (45 Min.)",
      },
      {
        entryType: "Nachtfahrt/Beleuchtungsfahrt",
        mainPrice: 82.0,
        taxId: taxFree.id,
        desc: "Beleuchtungsfahrt BE (45 Min.)",
      },
    ];

    for (const item of classBEItems) {
      const entryTypeId = typeMap.get(item.entryType);
      if (!entryTypeId) continue;

      await prisma.priceListItem.create({
        data: {
          description: item.desc,
          main_class_price: item.mainPrice,
          additional_class_price: 0,
          upgrade_price: 0,
          price_list_id: priceList.id,
          tax_rate_id: item.taxId,
          entry_type_id: entryTypeId,
          class_id: classBE.id,
        },
      });
    }
  }

  console.log(`Standard price list created with items for B, A2, BE.`);
  console.log("=== Demo Price Lists Seeded ===\n");
}

async function seedDemoStudents() {
  console.log("\n=== Seeding Demo Students ===");

  const erfurtBranch = await prisma.branch.findFirst({ where: { name: "Erfurt Niederlassung" } });
  const somBranch = await prisma.branch.findFirst({ where: { name: "Sömmerda" } });
  const priceList = await prisma.priceList.findFirst({
    where: { is_standard: true, deleted_at: null },
  });

  if (!erfurtBranch) {
    console.log("Erfurt branch not found, skipping demo students.");
    return;
  }

  // Find payment method "Banküberweisung"
  const bankPayment = await prisma.studentPaymentMethod.findFirst({
    where: { name: "Banküberweisung" },
  });

  const students = [
    {
      id: demoId("ST", 1),
      first_name: "Lena",
      last_name: "Schmidt",
      gender: "weiblich",
      birthday: "12.05.2007",
      email: "lena.schmidt@example.de",
      telephone: "+49 176 12345001",
      address: "Juri-Gagarin-Ring 88",
      city: "Erfurt",
      postcode: "99084",
      country: "Deutschland",
      branch_id: erfurtBranch.id,
      status: StudentStatus.ACTIVE,
      classNames: ["B", "BF17"],
      instructorId: demoId("DI", 2), // Sabine Fischer - BF17 specialist
      guardian_name: "Michael Schmidt",
      guardian_phone: "+49 176 99887001",
      guardian_email: "michael.schmidt@example.de",
      guardian_relationship: "Vater",
    },
    {
      id: demoId("ST", 2),
      first_name: "Max",
      last_name: "Braun",
      gender: "männlich",
      birthday: "03.09.2005",
      email: "max.braun@example.de",
      telephone: "+49 176 12345002",
      address: "Krämpferstraße 22",
      city: "Erfurt",
      postcode: "99084",
      country: "Deutschland",
      branch_id: erfurtBranch.id,
      status: StudentStatus.ACTIVE,
      classNames: ["B"],
      instructorId: demoId("DI", 1), // Thomas Müller
    },
    {
      id: demoId("ST", 3),
      first_name: "Sophie",
      last_name: "Hoffmann",
      gender: "weiblich",
      birthday: "28.02.2003",
      email: "sophie.hoffmann@example.de",
      telephone: "+49 176 12345003",
      address: "Marktstraße 5",
      city: "Erfurt",
      postcode: "99084",
      country: "Deutschland",
      branch_id: erfurtBranch.id,
      status: StudentStatus.ACTIVE,
      classNames: ["A2"],
      instructorId: demoId("DI", 1), // Thomas Müller - motorcycle
    },
    {
      id: demoId("ST", 4),
      first_name: "Jonas",
      last_name: "Becker",
      gender: "männlich",
      birthday: "14.08.2004",
      email: "jonas.becker@example.de",
      telephone: "+49 176 12345004",
      address: "Hauptstraße 33",
      city: "Sömmerda",
      postcode: "99610",
      country: "Deutschland",
      branch_id: somBranch?.id || erfurtBranch.id,
      status: StudentStatus.ACTIVE,
      classNames: ["B", "B197"],
      instructorId: demoId("DI", 3), // Klaus Weber - Sömmerda
    },
    {
      id: demoId("ST", 5),
      first_name: "Anna",
      last_name: "Klein",
      gender: "weiblich",
      birthday: "19.01.1998",
      email: "anna.klein@example.de",
      telephone: "+49 176 12345005",
      address: "Löberstraße 18",
      city: "Erfurt",
      postcode: "99096",
      country: "Deutschland",
      branch_id: erfurtBranch.id,
      status: StudentStatus.COMPLETED,
      classNames: ["B"],
      instructorId: demoId("DI", 2), // Sabine Fischer - completed student
    },
  ];

  for (const st of students) {
    const existing = await prisma.student.findUnique({ where: { id: st.id } });
    if (existing) {
      console.log(`  Student ${st.first_name} ${st.last_name} already exists, skipping.`);
      continue;
    }

    // Find class records
    const classRecords = await prisma.class.findMany({
      where: { name: { in: st.classNames }, deleted_at: null },
      select: { id: true },
    });

    // Create User for student
    const user = await prisma.user.create({
      data: {
        first_name: st.first_name,
        last_name: st.last_name,
        email: st.email,
        email_verified: new Date(),
        phone: st.telephone,
        address: st.address,
        city: st.city,
        postcode: st.postcode,
        country: st.country,
        status: "ACTIVE",
      },
    });

    // Create Student
    await prisma.student.create({
      data: {
        id: st.id,
        first_name: st.first_name,
        last_name: st.last_name,
        gender: st.gender,
        birthday: st.birthday,
        email: st.email,
        telephone: st.telephone,
        address: st.address,
        city: st.city,
        postcode: st.postcode,
        country: st.country,
        branch_id: st.branch_id,
        status: st.status,
        price_list_id: priceList?.id,
        userId: user.id,
        guardian_name: st.guardian_name || null,
        guardian_phone: st.guardian_phone || null,
        guardian_email: st.guardian_email || null,
        guardian_relationship: st.guardian_relationship || null,
        classes: { connect: classRecords.map(c => ({ id: c.id })) },
        driving_instructors: { connect: [{ id: st.instructorId }] },
        payment_methods: bankPayment ? { connect: [{ id: bankPayment.id }] } : undefined,
      },
    });

    // Create Account for student
    const hashedPassword = await bcrypt.hash(SEED_ADMIN_PASSWORD, 12);
    await prisma.account.create({
      data: {
        email: st.email,
        password: hashedPassword,
        is_active: true,
        email_verified: true,
        email_verified_at: new Date(),
        entity_type: EntityType.STUDENT,
        entity_id: st.id,
        userId: user.id,
        provider: "local",
      },
    });

    // Assign STUDENT role
    const studentRole = await prisma.role.findUnique({ where: { name: "STUDENT" } });
    if (studentRole) {
      const account = await prisma.account.findUnique({ where: { email: st.email } });
      if (account) {
        await prisma.accountRole.create({
          data: { account_id: account.id, role_id: studentRole.id },
        });
      }
    }

    console.log(`  Created student: ${st.first_name} ${st.last_name} (${st.email})`);
  }

  console.log("=== Demo Students Seeded ===\n");
}

async function seedDemoBenefactor() {
  console.log("\n=== Seeding Demo Benefactor ===");

  const erfurtBranch = await prisma.branch.findFirst({ where: { name: "Erfurt Niederlassung" } });
  const bankPayment = await prisma.studentPaymentMethod.findFirst({ where: { name: "Rechnung" } });

  if (!erfurtBranch || !bankPayment) {
    console.log("Branch or payment method not found, skipping demo benefactor.");
    return;
  }

  const benefactorId = "demo-benefactor-001";
  const existing = await prisma.benefactor.findUnique({ where: { id: benefactorId } });
  if (existing) {
    console.log("Demo benefactor already exists, skipping.");
    return;
  }

  // Find student Jonas Becker to link as sponsored student
  const student = await prisma.student.findUnique({ where: { id: demoId("ST", 4) } });

  await prisma.benefactor.create({
    data: {
      id: benefactorId,
      name: "Becker Transporte GmbH",
      contact_person: "Peter Becker",
      email: "buchhaltung@becker-transporte.de",
      telephone: "+49 3634 7788001",
      telephone_office: "+49 3634 7788000",
      address: "Industriestr. 15",
      city: "Sömmerda",
      postcode: "99610",
      branch_id: erfurtBranch.id,
      payment_method_id: bankPayment.id,
      status: "Aktiv",
      company_registration: "HRB 54321",
      vat_number: "DE987654321",
      send_monthly_statements: true,
      statement_email: "buchhaltung@becker-transporte.de",
      students: student ? { connect: [{ id: student.id }] } : undefined,
    },
  });

  console.log("  Created benefactor: Becker Transporte GmbH");
  console.log("=== Demo Benefactor Seeded ===\n");
}

// ============================================================================
// PHASE 4: DEMO OPERATIONAL DATA (only in "demo" mode)
// ============================================================================

// Helper to create a date relative to today
function relativeDate(daysOffset: number, hours = 9, minutes = 0): Date {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  d.setHours(hours, minutes, 0, 0);
  return d;
}

async function seedDemoTrainingCourses() {
  console.log("\n=== Seeding Demo Training Courses ===");

  const erfurtBranch = await prisma.branch.findFirst({ where: { name: "Erfurt Niederlassung" } });
  if (!erfurtBranch) {
    console.log("Erfurt branch not found, skipping training courses.");
    return;
  }

  const classB = await prisma.class.findFirst({ where: { name: "B", deleted_at: null } });
  if (!classB) {
    console.log("Class B not found, skipping training courses.");
    return;
  }

  // Check if demo courses already exist
  const existingCourse = await prisma.trainingCourse.findFirst({
    where: { name: "Theoriekurs B - März 2025", deleted_at: null },
  });
  if (existingCourse) {
    console.log("Demo training courses already exist, skipping.");
    return;
  }

  // Find demo students for enrollment
  const activeStudents = await prisma.student.findMany({
    where: {
      id: { in: [demoId("ST", 1), demoId("ST", 2), demoId("ST", 3), demoId("ST", 4)] },
      deleted_at: null,
    },
    select: { id: true, first_name: true, last_name: true },
  });

  const instructor1 = await prisma.drivingInstructor.findUnique({ where: { id: demoId("DI", 1) } });
  const instructor2 = await prisma.drivingInstructor.findUnique({ where: { id: demoId("DI", 2) } });

  if (!instructor1 || !instructor2) {
    console.log("Demo instructors not found, skipping training courses.");
    return;
  }

  // Course 1: Ongoing theory course (started 2 weeks ago, ends in 4 weeks)
  const course1 = await prisma.trainingCourse.create({
    data: {
      name: "Theoriekurs B - März 2025",
      description:
        "Theoretischer Unterricht für Klasse B. 14 Doppelstunden Grundstoff + 2 klassenspezifisch.",
      start_date: relativeDate(-14),
      end_date: relativeDate(28),
      max_participants: 20,
      bookable_online: true,
      branch_id: erfurtBranch.id,
      status: TrainingCourseStatus.IN_PROGRESS,
      classes: { connect: [{ id: classB.id }] },
      students: {
        connect: activeStudents
          .filter(s => s.id !== demoId("ST", 3)) // Sophie does A2, not this B course
          .map(s => ({ id: s.id })),
      },
    },
  });

  // Create 4 past lessons (already completed) for the course
  const pastLessonDates = [-14, -12, -10, -7]; // days ago
  const theoryChapters = await prisma.chapter.findMany({
    where: { classes: { some: { name: "B" } }, deleted_at: null },
    take: 4,
    select: { id: true, name: true },
  });

  for (let i = 0; i < pastLessonDates.length; i++) {
    const lesson = await prisma.lesson.create({
      data: {
        training_course_id: course1.id,
        description: theoryChapters[i]?.name || `Theoriestunde ${i + 1}`,
        start: relativeDate(pastLessonDates[i], 18, 0), // 18:00
        end: relativeDate(pastLessonDates[i], 19, 30), // 19:30 (90 min)
        instructor_id: instructor2.id, // Sabine teaches theory
        status: LessonStatus.COMPLETED,
        progress_counted: true,
        students: {
          connect: activeStudents.filter(s => s.id !== demoId("ST", 3)).map(s => ({ id: s.id })),
        },
        chapters: theoryChapters[i] ? { connect: [{ id: theoryChapters[i].id }] } : undefined,
      },
    });

    // Create attendance records
    for (const student of activeStudents.filter(s => s.id !== demoId("ST", 3))) {
      await prisma.lessonAttendance.create({
        data: {
          lesson_id: lesson.id,
          student_id: student.id,
          status: AttendanceStatus.PRESENT,
        },
      });
    }
  }

  // Create 2 upcoming lessons for the course
  const futureLessonDates = [3, 5]; // days from now
  for (let i = 0; i < futureLessonDates.length; i++) {
    await prisma.lesson.create({
      data: {
        training_course_id: course1.id,
        description:
          theoryChapters[pastLessonDates.length + i]?.name ||
          `Theoriestunde ${pastLessonDates.length + i + 1}`,
        start: relativeDate(futureLessonDates[i], 18, 0),
        end: relativeDate(futureLessonDates[i], 19, 30),
        instructor_id: instructor2.id,
        status: LessonStatus.SCHEDULED,
        students: {
          connect: activeStudents.filter(s => s.id !== demoId("ST", 3)).map(s => ({ id: s.id })),
        },
      },
    });
  }

  console.log(
    `  Created theory course with ${pastLessonDates.length} completed + ${futureLessonDates.length} upcoming lessons`
  );
  console.log("=== Demo Training Courses Seeded ===\n");
}

async function seedDemoAppointments() {
  console.log("\n=== Seeding Demo Training Appointments ===");

  const classB = await prisma.class.findFirst({ where: { name: "B", deleted_at: null } });
  const classA2 = await prisma.class.findFirst({ where: { name: "A2", deleted_at: null } });
  if (!classB) {
    console.log("Class B not found, skipping appointments.");
    return;
  }

  // Check if demo appointments already exist
  const existingAppt = await prisma.trainingAppointment.findFirst({
    where: { student_id: demoId("ST", 2), deleted_at: null },
  });
  if (existingAppt) {
    console.log("Demo appointments already exist, skipping.");
    return;
  }

  // Find entry types
  const practicalType = await prisma.priceListEntryType.findFirst({ where: { name: "PRACTICAL" } });
  const ruralType = await prisma.priceListEntryType.findFirst({ where: { name: "SPECIAL_RURAL" } });
  const highwayType = await prisma.priceListEntryType.findFirst({
    where: { name: "SPECIAL_HIGHWAY" },
  });

  // Find a vehicle for Class B
  const vehicleB = await prisma.vehicle.findFirst({
    where: { id: "46460", deleted_at: null },
  });

  // === Student Max Braun (ST00002) - Has some completed and upcoming practical lessons ===
  const maxAppointments = [
    // 3 completed practice drives
    {
      type: "PRACTICAL",
      start: relativeDate(-10, 10, 0),
      end: relativeDate(-10, 10, 45),
      status: TrainingAppointmentStatus.COMPLETED,
      price: 62.0,
      product_id: practicalType?.id,
      completed_at: relativeDate(-10, 10, 45),
    },
    {
      type: "PRACTICAL",
      start: relativeDate(-7, 14, 0),
      end: relativeDate(-7, 14, 45),
      status: TrainingAppointmentStatus.COMPLETED,
      price: 62.0,
      product_id: practicalType?.id,
      completed_at: relativeDate(-7, 14, 45),
    },
    {
      type: "PRACTICAL",
      start: relativeDate(-3, 10, 0),
      end: relativeDate(-3, 10, 45),
      status: TrainingAppointmentStatus.COMPLETED,
      price: 62.0,
      product_id: practicalType?.id,
      completed_at: relativeDate(-3, 10, 45),
    },
    // 1 upcoming practice drive
    {
      type: "PRACTICAL",
      start: relativeDate(2, 10, 0),
      end: relativeDate(2, 10, 45),
      status: TrainingAppointmentStatus.PLANNED,
      price: 62.0,
      product_id: practicalType?.id,
    },
    // 1 upcoming special drive (Überland)
    {
      type: "SPECIAL_RURAL",
      start: relativeDate(5, 9, 0),
      end: relativeDate(5, 9, 45),
      status: TrainingAppointmentStatus.PLANNED,
      price: 72.0,
      product_id: ruralType?.id,
    },
  ];

  for (const appt of maxAppointments) {
    await prisma.trainingAppointment.create({
      data: {
        type: appt.type,
        start: appt.start,
        end: appt.end,
        status: appt.status,
        price: appt.price,
        student_id: demoId("ST", 2),
        instructor_id: demoId("DI", 1),
        class_id: classB.id,
        vehicle_id: vehicleB?.id,
        product_id: appt.product_id,
        completed_at: appt.completed_at || null,
        is_charged: appt.status === TrainingAppointmentStatus.COMPLETED,
        progress_counted: appt.status === TrainingAppointmentStatus.COMPLETED,
      },
    });
  }

  console.log("  Created 5 appointments for Max Braun (3 completed, 2 upcoming)");

  // === Student Lena Schmidt (ST00001) - BF17, just started ===
  const lenaAppointments = [
    {
      type: "PRACTICAL",
      start: relativeDate(-2, 15, 0),
      end: relativeDate(-2, 15, 45),
      status: TrainingAppointmentStatus.COMPLETED,
      price: 62.0,
      product_id: practicalType?.id,
      completed_at: relativeDate(-2, 15, 45),
    },
    {
      type: "PRACTICAL",
      start: relativeDate(4, 15, 0),
      end: relativeDate(4, 15, 45),
      status: TrainingAppointmentStatus.PLANNED,
      price: 62.0,
      product_id: practicalType?.id,
    },
  ];

  for (const appt of lenaAppointments) {
    await prisma.trainingAppointment.create({
      data: {
        type: appt.type,
        start: appt.start,
        end: appt.end,
        status: appt.status,
        price: appt.price,
        student_id: demoId("ST", 1),
        instructor_id: demoId("DI", 2),
        class_id: classB.id,
        vehicle_id: vehicleB?.id,
        product_id: appt.product_id,
        completed_at: appt.completed_at || null,
        is_charged: appt.status === TrainingAppointmentStatus.COMPLETED,
        progress_counted: appt.status === TrainingAppointmentStatus.COMPLETED,
      },
    });
  }

  console.log("  Created 2 appointments for Lena Schmidt (1 completed, 1 upcoming)");

  // === Student Sophie Hoffmann (ST00003) - A2 motorcycle ===
  if (classA2) {
    const motorcycleVehicle = await prisma.vehicle.findFirst({
      where: { id: "54963", deleted_at: null },
    });

    await prisma.trainingAppointment.create({
      data: {
        type: "PRACTICAL",
        start: relativeDate(3, 10, 0),
        end: relativeDate(3, 10, 45),
        status: TrainingAppointmentStatus.PLANNED,
        price: 68.0,
        student_id: demoId("ST", 3),
        instructor_id: demoId("DI", 1),
        class_id: classA2.id,
        vehicle_id: motorcycleVehicle?.id,
        product_id: practicalType?.id,
      },
    });

    console.log("  Created 1 upcoming motorcycle appointment for Sophie Hoffmann");
  }

  // === Student Jonas Becker (ST00004) - Sömmerda, sponsored by benefactor ===
  const benefactor = await prisma.benefactor.findUnique({ where: { id: "demo-benefactor-001" } });

  const jonasAppointments = [
    {
      type: "PRACTICAL",
      start: relativeDate(-5, 9, 0),
      end: relativeDate(-5, 9, 45),
      status: TrainingAppointmentStatus.COMPLETED,
      price: 62.0,
      product_id: practicalType?.id,
      completed_at: relativeDate(-5, 9, 45),
    },
    {
      type: "SPECIAL_HIGHWAY",
      start: relativeDate(6, 9, 0),
      end: relativeDate(6, 9, 45),
      status: TrainingAppointmentStatus.PLANNED,
      price: 72.0,
      product_id: highwayType?.id,
    },
  ];

  for (const appt of jonasAppointments) {
    await prisma.trainingAppointment.create({
      data: {
        type: appt.type,
        start: appt.start,
        end: appt.end,
        status: appt.status,
        price: appt.price,
        student_id: demoId("ST", 4),
        instructor_id: demoId("DI", 3),
        class_id: classB.id,
        vehicle_id: vehicleB?.id,
        product_id: appt.product_id,
        payer_benefactor_id: benefactor?.id,
        completed_at: appt.completed_at || null,
        is_charged: appt.status === TrainingAppointmentStatus.COMPLETED,
        progress_counted: appt.status === TrainingAppointmentStatus.COMPLETED,
      },
    });
  }

  console.log(
    "  Created 2 appointments for Jonas Becker (1 completed, 1 upcoming, benefactor-paid)"
  );
  console.log("=== Demo Training Appointments Seeded ===\n");
}

async function seedDemoTrainingProgress() {
  console.log("Seeding demo training progress...");

  const classB = await prisma.class.findFirst({ where: { name: "B", deleted_at: null } });
  const classA2 = await prisma.class.findFirst({ where: { name: "A2", deleted_at: null } });

  if (!classB) return;

  // Check if progress already exists
  const existingProgress = await prisma.trainingProgress.findFirst({
    where: { student_id: demoId("ST", 2), class_id: classB.id },
  });
  if (existingProgress) {
    console.log("  Demo training progress already exists, skipping.");
    return;
  }

  // TrainingProgress is one record per (student, class, type)
  // Each record tracks mandatory_hours vs completed_hours for that type
  interface ProgressEntry {
    student_id: string;
    class_id: string;
    type: TrainingHoursType;
    mandatory_hours: number;
    completed_hours: number;
    status: TrainingProgressStatus;
  }

  // Class B requirements: 14 theory (90 min), 12 practical, 5 Überland, 4 Autobahn, 3 Nacht
  const classBProgressTemplate = [
    { type: TrainingHoursType.THEORY, mandatory: 14 },
    { type: TrainingHoursType.PRACTICAL, mandatory: 12 },
    { type: TrainingHoursType.SPECIAL_RURAL, mandatory: 5 },
    { type: TrainingHoursType.SPECIAL_HIGHWAY, mandatory: 4 },
    { type: TrainingHoursType.SPECIAL_NIGHT, mandatory: 3 },
  ];

  const classA2ProgressTemplate = [
    { type: TrainingHoursType.THEORY, mandatory: 16 },
    { type: TrainingHoursType.PRACTICAL, mandatory: 12 },
    { type: TrainingHoursType.SPECIAL_RURAL, mandatory: 5 },
    { type: TrainingHoursType.SPECIAL_HIGHWAY, mandatory: 4 },
    { type: TrainingHoursType.SPECIAL_NIGHT, mandatory: 3 },
  ];

  // Student progress data: [studentId, classId, template, completedHours per type, overallStatus]
  const studentsProgress: {
    studentId: string;
    classId: string;
    template: { type: TrainingHoursType; mandatory: number }[];
    completed: number[];
    overallStatus: TrainingProgressStatus;
  }[] = [
    // Max Braun - B - In Progress
    {
      studentId: demoId("ST", 2),
      classId: classB.id,
      template: classBProgressTemplate,
      completed: [4, 3, 0, 0, 0],
      overallStatus: TrainingProgressStatus.IN_PROGRESS,
    },
    // Lena Schmidt - B - Just Started
    {
      studentId: demoId("ST", 1),
      classId: classB.id,
      template: classBProgressTemplate,
      completed: [4, 1, 0, 0, 0],
      overallStatus: TrainingProgressStatus.IN_PROGRESS,
    },
    // Jonas Becker - B - In Progress
    {
      studentId: demoId("ST", 4),
      classId: classB.id,
      template: classBProgressTemplate,
      completed: [4, 1, 0, 0, 0],
      overallStatus: TrainingProgressStatus.IN_PROGRESS,
    },
    // Anna Klein - B - Completed
    {
      studentId: demoId("ST", 5),
      classId: classB.id,
      template: classBProgressTemplate,
      completed: [14, 18, 5, 4, 3],
      overallStatus: TrainingProgressStatus.COMPLETED,
    },
  ];

  // Add Sophie if A2 exists
  if (classA2) {
    studentsProgress.push({
      studentId: demoId("ST", 3),
      classId: classA2.id,
      template: classA2ProgressTemplate,
      completed: [0, 0, 0, 0, 0],
      overallStatus: TrainingProgressStatus.NOT_STARTED,
    });
  }

  let totalCreated = 0;
  for (const sp of studentsProgress) {
    for (let i = 0; i < sp.template.length; i++) {
      await prisma.trainingProgress.create({
        data: {
          student_id: sp.studentId,
          class_id: sp.classId,
          type: sp.template[i].type,
          mandatory_hours: sp.template[i].mandatory,
          completed_hours: sp.completed[i],
          status: sp.overallStatus,
        },
      });
      totalCreated++;
    }
  }

  console.log(
    `  Created ${totalCreated} training progress entries for ${studentsProgress.length} students.`
  );
}

async function seedDemoInvoices() {
  console.log("\n=== Seeding Demo Invoices ===");

  const classB = await prisma.class.findFirst({ where: { name: "B", deleted_at: null } });
  if (!classB) {
    console.log("Class B not found, skipping invoices.");
    return;
  }

  // Check if demo invoices already exist
  const existingInvoice = await prisma.trainingInvoice.findFirst({
    where: { student_id: demoId("ST", 2), deleted_at: null },
  });
  if (existingInvoice) {
    console.log("Demo invoices already exist, skipping.");
    return;
  }

  const now = new Date();
  const currentYear = now.getFullYear();

  // Invoice 1: Max Braun - Registration invoice (PAID)
  await prisma.trainingInvoice.create({
    data: {
      issue_date: relativeDate(-14),
      due_date: relativeDate(-7),
      delivery_date: relativeDate(-14),
      student_id: demoId("ST", 2),
      status: InvoiceStatus.PAID,
      payment_type: PaymentType.STANDARD,
      invoice_type: InvoiceType.REGISTRATION,
      invoice_prefix: "RE",
      invoice_year: currentYear,
      invoice_sequence: 1,
      invoice_number_formatted: `RE-${currentYear}-0001`,
      subtotal: 509.0,
      tax_amount: 16.91,
      total_amount: 525.91,
      amount_paid: 525.91,
      balance_due: 0,
      paid_at: relativeDate(-5),
      sent_at: relativeDate(-14),
      note: "Anmeldegebühr + Lehrmaterial",
    },
  });

  // Invoice 2: Max Braun - Practice lessons invoice (SENT, unpaid)
  await prisma.trainingInvoice.create({
    data: {
      issue_date: relativeDate(-3),
      due_date: relativeDate(11),
      delivery_date: relativeDate(-3),
      student_id: demoId("ST", 2),
      status: InvoiceStatus.SENT,
      payment_type: PaymentType.STANDARD,
      invoice_type: InvoiceType.SERVICE,
      invoice_prefix: "RE",
      invoice_year: currentYear,
      invoice_sequence: 2,
      invoice_number_formatted: `RE-${currentYear}-0002`,
      subtotal: 186.0,
      tax_amount: 0,
      total_amount: 186.0,
      amount_paid: 0,
      balance_due: 186.0,
      sent_at: relativeDate(-3),
      note: "3x Übungsfahrstunde à 62,00€",
    },
  });

  // Invoice 3: Lena Schmidt - Registration (PAID)
  await prisma.trainingInvoice.create({
    data: {
      issue_date: relativeDate(-5),
      due_date: relativeDate(2),
      delivery_date: relativeDate(-5),
      student_id: demoId("ST", 1),
      status: InvoiceStatus.PAID,
      payment_type: PaymentType.STANDARD,
      invoice_type: InvoiceType.REGISTRATION,
      invoice_prefix: "RE",
      invoice_year: currentYear,
      invoice_sequence: 3,
      invoice_number_formatted: `RE-${currentYear}-0003`,
      subtotal: 509.0,
      tax_amount: 16.91,
      total_amount: 525.91,
      amount_paid: 525.91,
      balance_due: 0,
      paid_at: relativeDate(-3),
      sent_at: relativeDate(-5),
    },
  });

  // Invoice 4: Jonas Becker - Billed to benefactor (SENT)
  const benefactor = await prisma.benefactor.findUnique({ where: { id: "demo-benefactor-001" } });
  await prisma.trainingInvoice.create({
    data: {
      issue_date: relativeDate(-5),
      due_date: relativeDate(25),
      delivery_date: relativeDate(-5),
      student_id: demoId("ST", 4),
      benefactor_id: benefactor?.id,
      status: InvoiceStatus.SENT,
      payment_type: PaymentType.STANDARD,
      invoice_type: InvoiceType.SERVICE,
      invoice_prefix: "RE",
      invoice_year: currentYear,
      invoice_sequence: 4,
      invoice_number_formatted: `RE-${currentYear}-0004`,
      subtotal: 62.0,
      tax_amount: 0,
      total_amount: 62.0,
      amount_paid: 0,
      balance_due: 62.0,
      sent_at: relativeDate(-5),
      note: "1x Übungsfahrstunde - Kostenträger: Becker Transporte GmbH",
    },
  });

  console.log("  Created 4 demo invoices (2 paid, 2 sent).");
  console.log("=== Demo Invoices Seeded ===\n");
}

// ============================================================================
// MAIN EXECUTION
// ============================================================================

async function main() {
  console.log(`\n🌱 Running seed in "${SEED_MODE}" mode...\n`);

  // ── BASE SEEDS (always run, safe for production) ──
  console.log("━━━ BASE SEEDS (production-safe) ━━━");

  // RBAC must be seeded first (other seeds depend on roles)
  await seedRBAC();

  // Admin account (always needed - uses configurable email/password)
  await seedAdminAccount();

  // Lookup/configuration data
  await taxRates();
  await PriceListTypes();
  await seedClasses();
  await seedPaymentMethods();
  await seedBranches();
  await seedVehicles();
  await seedLicensePrerequisites();
  await seedLicenseCreditRules();
  await seedCompanySettings();
  await seedDataRetentionConfigs();

  console.log("\n✅ Base seeds completed.\n");

  // ── DEMO SEEDS (only for dev/staging) ──
  if (SEED_MODE === "demo") {
    console.log("━━━ DEMO SEEDS (dev/staging only) ━━━");

    // Phase 3: Demo entities (order matters due to relations)
    await seedDemoInstructors(); // Creates instructors + accounts + settings
    await seedDemoAvailability(); // Depends on instructors
    await seedDemoPriceLists(); // Depends on classes, tax rates, entry types
    await seedDemoStudents(); // Depends on instructors, branches, price lists
    await seedDemoBenefactor(); // Depends on branches, payment methods, students

    // Phase 4: Operational data (depends on all entities above)
    await seedDemoTrainingCourses(); // Depends on students, instructors, classes
    await seedDemoAppointments(); // Depends on students, instructors, vehicles, classes
    await seedDemoTrainingProgress(); // Depends on students, classes
    await seedDemoInvoices(); // Depends on students, benefactors

    console.log("\n✅ Demo seeds completed.\n");
  } else {
    console.log(
      "ℹ️  Skipping demo seeds (SEED_MODE=base). Set SEED_MODE=demo for dev/staging data.\n"
    );
  }
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
