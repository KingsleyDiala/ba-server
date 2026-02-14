import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import prisma from "../src/prismaClient.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const TEMPLATE_DIR = path.join(__dirname, "../src/templates/documents");

/**
 * Document template data with German driving school specific templates
 */
const documentTemplates = [
  {
    name: "Ausbildungsvertrag Standard",
    description: "Standardvertrag für die Fahrschulausbildung nach FahrlG",
    document_type: "TRAINING_CONTRACT",
    template_file: "ausbildungsvertrag.html",
    version: "1.0",
    is_required: true,
    legal_basis: "§ 6 Fahrlehrergesetz (FahrlG), Fahrschüler-Ausbildungsordnung (FahrschAusbO)",
    retention_period_days: 3650, // 10 years
    auto_generate: true,
    requires_signature: true,
    priority: "HIGH",
    template_variables: {
      contract: {
        license_class: "B",
        id: "auto-generated",
      },
      training: {
        theory_basic_hours: 12,
        theory_additional_hours: 2,
        special_drives_hours: 12,
        overland_hours: 5,
        highway_hours: 4,
        night_hours: 3,
      },
      pricing: {
        basic_fee: 450.0,
        driving_lesson_price: 65.0,
        theory_lesson_price: 25.0,
        theory_exam_fee: 80.0,
        practical_exam_fee: 200.0,
      },
      payment: {
        terms: "nach Vereinbarung",
      },
    },
  },
  {
    name: "Allgemeine Geschäftsbedingungen",
    description: "AGB für Fahrschuldienstleistungen gemäß BGB",
    document_type: "TERMS_AND_CONDITIONS",
    template_file: "agb.html",
    version: "2.0",
    is_required: true,
    legal_basis: "§§ 305 ff. BGB (Allgemeine Geschäftsbedingungen)",
    retention_period_days: 1095, // 3 years
    auto_generate: true,
    requires_signature: true, // Now requires signature (student + guardians for minors)
    priority: "HIGH",
    template_variables: {},
  },
  {
    name: "Ausbildungsnachweis Klasse B",
    description: "Nachweis über den Ausbildungsverlauf für Führerscheinklasse B",
    document_type: "TRAINING_CERTIFICATE",
    template_file: "ausbildungsnachweis.html",
    version: "1.0",
    is_required: true,
    legal_basis: "§ 6 Fahrschüler-Ausbildungsordnung (FahrschAusbO)",
    retention_period_days: 1825, // 5 years
    auto_generate: false,
    requires_signature: true,
    priority: "MEDIUM",
    template_variables: {
      progress: {
        theory_basic_required: 12,
        theory_additional_required: 2,
        overland_required: 5,
        highway_required: 4,
        night_required: 3,
      },
    },
  },
  {
    name: "Datenschutzerklärung DSGVO",
    description: "Datenschutzerklärung gemäß EU-DSGVO für Fahrschüler",
    document_type: "DATA_PROTECTION",
    template_file: "datenschutz.html",
    version: "1.0",
    is_required: true,
    legal_basis: "Art. 13, 14 EU-Datenschutz-Grundverordnung (DSGVO)",
    retention_period_days: 1095, // 3 years
    auto_generate: true,
    requires_signature: false,
    priority: "HIGH",
    template_variables: {},
  },
  {
    name: "Einverständniserklärung Minderjährige",
    description: "Einverständniserklärung der Erziehungsberechtigten für minderjährige Fahrschüler",
    document_type: "CONSENT_FORM",
    template_file: "einverstaendniserklaerung.html",
    version: "1.0",
    is_required: false,
    legal_basis: "§§ 106 ff. BGB (Geschäftsfähigkeit Minderjähriger)",
    retention_period_days: 2555, // 7 years (until majority + 5 years)
    auto_generate: false,
    requires_signature: true,
    priority: "HIGH",
    template_variables: {},
  },
  {
    name: "Prüfungsantrag TÜV/DEKRA",
    description: "Antrag zur Anmeldung zur theoretischen und praktischen Fahrprüfung",
    document_type: "EXAM_APPLICATION",
    template_file: "pruefungsantrag.html",
    version: "1.0",
    is_required: false,
    legal_basis: "§ 18 Fahrerlaubnis-Verordnung (FeV)",
    retention_period_days: 1095, // 3 years
    auto_generate: false,
    requires_signature: true,
    priority: "MEDIUM",
    template_variables: {},
  },
  {
    name: "Kostenvoranschlag",
    description: "Kostenvoranschlag für die komplette Fahrschulausbildung - Dynamisch aus Preisliste",
    document_type: "COST_ESTIMATE",
    template_file: "kostenvoranschlag.html",
    version: "1.0",
    is_required: false,
    legal_basis: "§ 650 BGB (Kostenvoranschlag bei Werkverträgen)",
    retention_period_days: 1095, // 3 years
    auto_generate: false,
    requires_signature: false,
    priority: "LOW",
    template_variables: {},
  },
  {
    name: "Bescheinigung Ausbildung",
    description: "Bescheinigung über die erfolgreiche Teilnahme an der Fahrschulausbildung",
    document_type: "CERTIFICATE",
    template_file: "bescheinigung.html",
    version: "1.0",
    is_required: false,
    legal_basis: "Fahrschüler-Ausbildungsordnung (FahrschAusbO)",
    retention_period_days: 1825, // 5 years
    auto_generate: false,
    requires_signature: true,
    priority: "MEDIUM",
    template_variables: {},
  },
  {
    name: "Entschuldigungsschreiben",
    description: "Entschuldigungsschreiben für Fahrschüler bei Terminen (Schule, Arbeitgeber)",
    document_type: "EXCUSE_LETTER",
    template_file: "entschuldigungsschreiben.html",
    version: "1.0",
    is_required: false,
    legal_basis: "",
    retention_period_days: 365, // 1 year
    auto_generate: false,
    requires_signature: true,
    priority: "LOW",
    template_variables: {
      branch: {
        name: "Muster Fahrschule",
        address: "Musterstraße 1",
        postcode: "12345",
        city: "Musterstadt",
        phone: "0123 456789",
        email: "info@muster-fahrschule.de",
        owner_name: "Max Mustermann",
      },
      student: {
        first_name: "Max",
        last_name: "Mustermann",
        birth_date: "01.01.2000",
        address: "Schülerweg 5",
        postcode: "12345",
        city: "Musterstadt",
      },
      appointment: {
        type: "Fahrstunde",
        date: "01.01.2026",
        start_time: "10:00",
        end_time: "11:30",
        duration: "1 Stunde 30 Minuten",
        is_future: true,
      },
      recipient: "Musterschule",
      document: {
        generated_date: "01.01.2026",
      },
    },
  },
];

/**
 * Load template content from file
 */
async function loadTemplateContent(templateFile: string): Promise<string> {
  const filePath = path.join(TEMPLATE_DIR, templateFile);
  try {
    return await fs.promises.readFile(filePath, "utf-8");
  } catch (error) {
    console.warn(`Warning: Template file ${templateFile} not found. Using placeholder content.`);
    return `<html><body><h1>{{document.name}} Template</h1><p>Template content will be added here.</p><p>Student: {{student.first_name}} {{student.last_name}}</p><p>Branch: {{branch.name}}</p></body></html>`;
  }
}

/**
 * Seed document templates
 */
async function seedDocumentTemplates() {
  console.log("🌱 Starting document template seeding...");

  try {
    // Check if document templates table exists
    const tableExists = await prisma.$queryRaw<[{ exists: boolean }]>`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_name = 'DocumentTemplate'
      );
    `;

    if (!tableExists[0]?.exists) {
      console.log("❌ DocumentTemplate table does not exist. Please run migrations first.");
      return;
    }

    // Clear existing templates (for development)
    console.log("🧹 Clearing existing document templates...");
    await prisma.documentTemplate.deleteMany({});
    await prisma.documentTemplateVersion.deleteMany({});

    // Create templates
    for (const template of documentTemplates) {
      console.log(`📄 Creating template: ${template.name}`);

      const templateContent = await loadTemplateContent(template.template_file);

      const createdTemplate = await prisma.documentTemplate.create({
        data: {
          name: template.name,
          description: template.description,
          document_type: template.document_type as any,
          template_content: templateContent,
          template_variables: template.template_variables,
          version: template.version,
          status: "ACTIVE",
          is_required: template.is_required,
          legal_basis: template.legal_basis,
          retention_period_days: template.retention_period_days,
          auto_generate: template.auto_generate,
          requires_signature: template.requires_signature,
          priority: template.priority as any,
          applicable_classes: [], // Will be filled based on requirements
        },
      });

      // Create initial version
      await prisma.documentTemplateVersion.create({
        data: {
          template_id: createdTemplate.id,
          version: template.version,
          template_content: templateContent,
          template_variables: template.template_variables,
          change_notes: "Initial template version",
          is_active: true,
        },
      });

      console.log(`✅ Created template: ${template.name} (ID: ${createdTemplate.id})`);
    }

    console.log(`🎉 Successfully seeded ${documentTemplates.length} document templates!`);

    // Print summary
    const templateCount = await prisma.documentTemplate.count();
    const versionCount = await prisma.documentTemplateVersion.count();

    console.log("\n📊 Summary:");
    console.log(`   Templates created: ${templateCount}`);
    console.log(`   Template versions: ${versionCount}`);
    console.log(
      `   Auto-generate templates: ${documentTemplates.filter(t => t.auto_generate).length}`
    );
    console.log(`   Required templates: ${documentTemplates.filter(t => t.is_required).length}`);
  } catch (error) {
    console.error("❌ Error seeding document templates:", error);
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
