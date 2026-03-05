import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import prisma from "../src/prismaClient.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const TIPTAP_CONTENT_DIR = path.join(__dirname, "../src/templates/documents/tiptap-content");

/**
 * Document template seed data — mirrors current Render DB state.
 * TipTap JSON content is loaded from tiptap-content/*.json files.
 */
const documentTemplates = [
  {
    name: "Ausbildungsvertrag",
    description:
      "Below are two artifacts: one for the formatted text of the Ausbildungsvertrag document, designed to be copied directly into the TipTap rich text editor's visual interface, and another for a random JSON variables object to serve as a preview for dynamic substitution.",
    document_type: "TRAINING_CONTRACT",
    content_file: "training-contract.json",
    version: "1.0-updated",
    is_required: true,
    legal_basis: "",
    retention_period_days: 3650,
    auto_generate: true,
    requires_signature: true,
    priority: "HIGH",
    template_variables: {
      branch: {
        city: "Stuttgart",
        name: "BA Fahrschule GmbH",
        email: "info@ba-fahrschule.de",
        phone: "+49 711 123456",
        address: "Musterstraße 12",
        country: "Deutschland",
        postcode: "70173",
        owner_name: "Max Mustermann",
      },
      payment: {
        terms: "innerhalb von 14 Tagen nach Rechnungstellung",
      },
      pricing: {
        basic_fee: 350,
        theory_exam_fee: 120,
        practical_exam_fee: 180,
        theory_lesson_price: 30,
        driving_lesson_price: 65,
      },
      student: {
        city: "Stuttgart",
        email: "anna.schmidt@email.de",
        phone: "+49 176 98765432",
        address: "Berliner Straße 45",
        is_minor: false,
        postcode: "70178",
        last_name: "Schmidt",
        birth_date: "15.03.2000",
        first_name: "Anna",
        salutation: "Frau",
        birth_place: "München",
        guardian_name: "",
        guardian_email: "",
        guardian_phone: "",
        has_second_guardian: false,
        second_guardian_name: "",
        guardian_relationship: "",
        second_guardian_phone: "",
        second_guardian_relationship: "",
      },
      contract: {
        id: "AV-2026-PREVIEW",
        license_class: "B",
      },
      document: {
        generated_date: "05.03.2026",
        generated_time: "14:30",
      },
      training: {
        night_hours: 3,
        highway_hours: 4,
        overland_hours: 5,
        theory_basic_hours: 12,
        special_drives_hours: 5,
        theory_additional_hours: 2,
      },
    },
  },
  {
    name: "AGB",
    description:
      "Below are two artifacts: one for the formatted text of the Allgemeine Geschäftsbedingungen (AGB) document, designed to be copied directly into the TipTap rich text editor's visual interface, and another for a random JSON variables object to serve as a preview for dynamic substitution.",
    document_type: "TERMS_AND_CONDITIONS",
    content_file: "terms-and-conditions.json",
    version: "1.5-updated",
    is_required: true,
    legal_basis: "",
    retention_period_days: 3650,
    auto_generate: true,
    requires_signature: true,
    priority: "HIGH",
    template_variables: {
      branch: {
        city: "Stuttgart",
        name: "BA Fahrschule GmbH",
        email: "info@ba-fahrschule.de",
        phone: "+49 711 123456",
        address: "Musterstraße 12",
        postcode: "70173",
        owner_name: "Max Mustermann",
      },
      student: {
        city: "Stuttgart",
        email: "anna.schmidt@email.de",
        phone: "+49 176 98765432",
        address: "Berliner Straße 45",
        is_minor: false,
        postcode: "70178",
        last_name: "Schmidt",
        birth_date: "15.03.2000",
        first_name: "Anna",
        guardian_name: "",
        guardian_email: "",
        guardian_phone: "",
        has_second_guardian: false,
        second_guardian_name: "",
        guardian_relationship: "",
        second_guardian_phone: "",
        second_guardian_relationship: "",
      },
      document: {
        id: "AGB-2026-PREVIEW",
        generated_date: "05.03.2026",
      },
    },
  },
  {
    name: "Ausbildungsnachweis",
    description:
      "Below are two artifacts: one for the formatted text of the Ausbildungsnachweis document, designed to be copied directly into the TipTap rich text editor's visual interface, and another for a random JSON variables object to serve as a preview for dynamic substitution.",
    document_type: "TRAINING_CERTIFICATE",
    content_file: "training-certificate.json",
    version: "2.0",
    is_required: false,
    legal_basis: "",
    retention_period_days: 3650,
    auto_generate: false,
    requires_signature: true,
    priority: "MEDIUM",
    template_variables: {
      exams: [
        {
          date: "2025-03-10",
          type: "Theorieprüfung",
          notes: "Keine Fehler",
          result: "Bestanden",
          examiner: "Herr Schulz",
          result_status: "completed",
        },
        {
          date: "2025-04-01",
          type: "Praktische Prüfung",
          notes: "Probleme beim Einparken",
          result: "Nicht bestanden",
          examiner: "Frau Wagner",
          result_status: "not-started",
        },
      ],
      notes: {
        general:
          "Fahrschüler zeigt gute Fortschritte, aber mehr Übung bei Nachtfahrten erforderlich.",
      },
      branch: {
        city: "Berlin",
        name: "Fahrschule Müller",
        address: "Hauptstraße 123",
        postcode: "10115",
      },
      student: {
        birthday: "2000-03-15",
        last_name: "Schmidt",
        first_name: "Anna",
        license_class: "B",
        registration_date: "2025-01-10",
      },
      document: {
        id: "AUS-98765-ABC",
        generated_date: "2025-10-05",
        generated_time: "18:57",
      },
      progress: {
        night_status: "not-started",
        highway_status: "in-progress",
        night_required: 3,
        night_completed: 0,
        night_remaining: 3,
        overland_status: "in-progress",
        highway_required: 4,
        highway_completed: 2,
        highway_remaining: 2,
        night_status_text: "Nicht begonnen",
        overland_required: 5,
        overland_completed: 3,
        overland_remaining: 2,
        highway_status_text: "In Bearbeitung",
        theory_basic_status: "in-progress",
        basic_driving_status: "in-progress",
        overland_status_text: "In Bearbeitung",
        theory_basic_required: 12,
        theory_basic_completed: 10,
        theory_basic_remaining: 2,
        basic_driving_completed: 15,
        theory_additional_status: "completed",
        theory_basic_status_text: "In Bearbeitung",
        basic_driving_status_text: "In Bearbeitung",
        theory_additional_required: 2,
        theory_additional_completed: 2,
        theory_additional_remaining: 0,
        theory_additional_status_text: "Abgeschlossen",
      },
      theory_lessons: [
        {
          date: "2025-01-15",
          notes: "Gute Teilnahme",
          topic: "Verkehrszeichen",
          duration: 90,
          instructor: "Herr Braun",
          lesson_number: "1",
        },
        {
          date: "2025-01-22",
          notes: "Fragen zu Kreisverkehr geklärt",
          topic: "Vorfahrtsregeln",
          duration: 90,
          instructor: "Frau Meier",
          lesson_number: "2",
        },
      ],
      practical_lessons: [
        {
          date: "2025-02-01",
          type: "Grundausbildung",
          route: "Übungsplatz",
          duration: 45,
          signature: "Braun",
          instructor: "Herr Braun",
          objectives: "Anfahren und Bremsen",
        },
        {
          date: "2025-02-05",
          type: "Überlandfahrt",
          route: "Landstraße 123",
          duration: 60,
          signature: "Meier",
          instructor: "Frau Meier",
          objectives: "Spurhalten auf Landstraße",
        },
      ],
    },
  },
  {
    name: "Prüfungsantrag",
    description:
      "Below are two artifacts: one for the formatted text of the Antrag auf Zulassung zur Führerscheinprüfung document, designed to be copied directly into the TipTap rich text editor's visual interface, and another for a random JSON variables object to serve as a preview for dynamic substitution.",
    document_type: "EXAM_APPLICATION",
    content_file: "exam-application.json",
    version: "2.0",
    is_required: false,
    legal_basis: "",
    retention_period_days: 1825,
    auto_generate: false,
    requires_signature: true,
    priority: "LOW",
    template_variables: {},
  },
  {
    name: "Datenschutz",
    description:
      "Below are two artifacts: one for the formatted text of the Datenschutzerklärung document, designed to be copied directly into the TipTap rich text editor's visual interface, and another for a random JSON variables object to serve as a preview for dynamic substitution. The text artifact uses markdown-inspired syntax (e.g., #, ##, *, **) to ensure TipTap interprets the formatting correctly (headings, lists, bold text, etc.), mimicking the professional structure and hierarchy of the original HTML.",
    document_type: "DATA_PROTECTION",
    content_file: "data-protection.json",
    version: "1.0-updated",
    is_required: true,
    legal_basis: "",
    retention_period_days: 3650,
    auto_generate: true,
    requires_signature: true,
    priority: "LOW",
    template_variables: {
      branch: {
        city: "Stuttgart",
        name: "BA Fahrschule GmbH",
        email: "info@ba-fahrschule.de",
        phone: "+49 711 123456",
        address: "Musterstraße 12",
        postcode: "70173",
        owner_name: "Max Mustermann",
        privacy_email: "datenschutz@ba-fahrschule.de",
        data_protection_officer: "Max Mustermann",
      },
      company: {
        city: "Stuttgart",
        name: "BA Fahrschule GmbH",
        email: "info@ba-fahrschule.de",
        phone: "+49 711 123456",
        address: "Musterstraße 12",
        country: "Deutschland",
        postcode: "70173",
        is_active: true,
      },
      privacy: {
        authority_city: "Stuttgart",
        authority_address: "Lautenschlagerstraße 20",
        authority_website: "https://www.baden-wuerttemberg.datenschutz.de",
        authority_postcode: "70173",
        supervisory_authority:
          "Landesbeauftragte für Datenschutz und Informationsfreiheit Stuttgart",
      },
      student: {
        city: "Stuttgart",
        email: "anna.schmidt@email.de",
        phone: "+49 176 98765432",
        address: "Berliner Straße 45",
        is_minor: false,
        postcode: "70178",
        last_name: "Schmidt",
        birth_date: "15.03.2000",
        first_name: "Anna",
        birth_place: "München",
        guardian_name: "",
        guardian_email: "",
        guardian_phone: "",
        has_second_guardian: false,
        second_guardian_name: "",
        guardian_relationship: "",
        second_guardian_phone: "",
        second_guardian_relationship: "",
      },
      document: {
        id: "DP-2026-PREVIEW",
        valid_until: "05.03.2027",
        generated_date: "05.03.2026",
      },
    },
  },
  {
    name: "Einverständniserklärung",
    description:
      "Below are two artifacts: one for the formatted text of the Einverständniserklärung document, designed to be copied directly into the TipTap rich text editor's visual interface, and another for a random JSON variables object to serve as a preview for dynamic substitution.",
    document_type: "CONSENT_FORM",
    content_file: "consent-form.json",
    version: "1.1",
    is_required: true,
    legal_basis: "",
    retention_period_days: 1825,
    auto_generate: true,
    requires_signature: true,
    priority: "HIGH",
    template_variables: {
      branch: {
        city: "Stuttgart",
        name: "BA Fahrschule GmbH",
        email: "info@ba-fahrschule.de",
        phone: "+49 711 123456",
        address: "Musterstraße 12",
        postcode: "70173",
        owner_name: "Max Mustermann",
      },
      consent: {
        newsletter: false,
        valid_until: "05.03.2027",
        medical_disclosure: true,
        special_agreements: "Keine besonderen Vereinbarungen.",
        medication_disclosure: true,
      },
      student: {
        city: "Stuttgart",
        email: "anna.schmidt@email.de",
        phone: "+49 176 98765432",
        address: "Berliner Straße 45",
        is_minor: false,
        postcode: "70178",
        last_name: "Schmidt",
        birth_date: "15.03.2000",
        first_name: "Anna",
        birth_place: "München",
        guardian_name: "",
        guardian_email: "",
        guardian_phone: "",
        has_second_guardian: false,
        second_guardian_name: "",
        guardian_relationship: "",
        second_guardian_phone: "",
        second_guardian_relationship: "",
      },
      document: {
        id: "CF-2026-PREVIEW",
        generated_date: "05.03.2026",
      },
      emergency: {
        contact_name: "Maria Schmidt",
        relationship: "Mutter",
        contact_phone: "+49 176 11223344",
      },
    },
  },
  {
    name: "Kostenvoranschlag",
    description:
      "Kostenvoranschlag für die komplette Fahrschulausbildung - Dynamisch aus Preisliste",
    document_type: "COST_ESTIMATE",
    content_file: "cost-estimate.json",
    version: "2.0",
    is_required: false,
    legal_basis: "",
    retention_period_days: 1825,
    auto_generate: false,
    requires_signature: false,
    priority: "LOW",
    template_variables: {},
  },
  {
    name: "Entschuldigungsschreiben",
    description: "Entschuldigungsschreiben für Fahrschüler bei Terminen (Schule, Arbeitgeber)",
    document_type: "EXCUSE_LETTER",
    content_file: "excuse-letter.json",
    version: "2.1-updated",
    is_required: false,
    legal_basis: "",
    retention_period_days: 365,
    auto_generate: false,
    requires_signature: true,
    priority: "LOW",
    template_variables: {},
  },
];

/**
 * Load TipTap JSON content from file
 */
function loadTiptapContent(contentFile: string): object {
  const filePath = path.join(TIPTAP_CONTENT_DIR, contentFile);
  try {
    const raw = fs.readFileSync(filePath, "utf-8");
    return JSON.parse(raw);
  } catch (error) {
    console.warn(`Warning: Content file ${contentFile} not found or invalid. Using placeholder.`);
    return {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "Template content placeholder" }],
        },
      ],
    };
  }
}

/**
 * Seed document templates
 */
async function seedDocumentTemplates() {
  console.log("Starting document template seeding...");

  try {
    const tableExists = await prisma.$queryRaw<[{ exists: boolean }]>`
      SELECT EXISTS (
        SELECT FROM information_schema.tables
        WHERE table_schema = 'public'
        AND table_name = 'DocumentTemplate'
      );
    `;

    if (!tableExists[0]?.exists) {
      console.log("DocumentTemplate table does not exist. Please run migrations first.");
      return;
    }

    console.log("Clearing existing document templates...");
    await prisma.documentTemplateVersion.deleteMany({});
    await prisma.documentTemplate.deleteMany({});

    for (const template of documentTemplates) {
      console.log(`Creating template: ${template.name}`);

      const templateContent = loadTiptapContent(template.content_file);

      const createdTemplate = await prisma.documentTemplate.create({
        data: {
          name: template.name,
          description: template.description,
          document_type: template.document_type as any,
          template_content: templateContent as any,
          template_variables: template.template_variables as any,
          version: template.version,
          status: "ACTIVE",
          is_required: template.is_required,
          legal_basis: template.legal_basis,
          retention_period_days: template.retention_period_days,
          auto_generate: template.auto_generate,
          requires_signature: template.requires_signature,
          priority: template.priority as any,
          applicable_classes: [],
        },
      });

      await prisma.documentTemplateVersion.create({
        data: {
          template_id: createdTemplate.id,
          version: template.version,
          template_content: templateContent as any,
          template_variables: template.template_variables as any,
          change_notes: "Initial template version",
          is_active: true,
        },
      });

      console.log(`Created template: ${template.name} (ID: ${createdTemplate.id})`);
    }

    console.log(`Successfully seeded ${documentTemplates.length} document templates!`);

    const templateCount = await prisma.documentTemplate.count();
    const versionCount = await prisma.documentTemplateVersion.count();

    console.log("\nSummary:");
    console.log(`   Templates created: ${templateCount}`);
    console.log(`   Template versions: ${versionCount}`);
    console.log(
      `   Auto-generate templates: ${documentTemplates.filter(t => t.auto_generate).length}`
    );
    console.log(`   Required templates: ${documentTemplates.filter(t => t.is_required).length}`);
  } catch (error) {
    console.error("Error seeding document templates:", error);
    throw error;
  }
}

/**
 * Main seeding function
 */
async function main() {
  try {
    await seedDocumentTemplates();
  } catch (error) {
    console.error("Failed to seed database:", error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

// Run seeding if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}

export { seedDocumentTemplates };
