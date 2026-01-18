import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import prisma from "../src/prismaClient.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const TEMPLATE_DIR = path.join(__dirname, "../src/templates/documents");

/**
 * Excuse Letter template configuration
 */
const excuseLetterTemplate = {
  name: "Entschuldigungsschreiben",
  description: "Entschuldigungsschreiben für Fahrschüler bei Terminen (Schule, Arbeitgeber)",
  document_type: "EXCUSE_LETTER" as const,
  template_file: "entschuldigungsschreiben.html",
  version: "1.0",
  is_required: false,
  legal_basis: "",
  retention_period_days: 365, // 1 year
  auto_generate: false,
  requires_signature: true,
  priority: "LOW" as const,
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
};

/**
 * Load template content from file
 */
async function loadTemplateContent(templateFile: string): Promise<string> {
  const filePath = path.join(TEMPLATE_DIR, templateFile);
  try {
    return await fs.promises.readFile(filePath, "utf-8");
  } catch (error) {
    console.error(`Error: Template file ${templateFile} not found at ${filePath}`);
    throw error;
  }
}

/**
 * Seed the EXCUSE_LETTER template
 * This script will create the template if it doesn't exist,
 * or update it if it already exists
 */
async function seedExcuseLetterTemplate() {
  console.log("🌱 Seeding EXCUSE_LETTER template...\n");

  try {
    // Check if template already exists
    const existingTemplate = await prisma.documentTemplate.findFirst({
      where: {
        document_type: "EXCUSE_LETTER",
        deleted_at: null,
      },
    });

    const templateContent = await loadTemplateContent(excuseLetterTemplate.template_file);

    if (existingTemplate) {
      console.log(`📝 EXCUSE_LETTER template already exists (ID: ${existingTemplate.id})`);
      console.log("   Updating template content...");

      // Update the existing template
      await prisma.documentTemplate.update({
        where: { id: existingTemplate.id },
        data: {
          name: excuseLetterTemplate.name,
          description: excuseLetterTemplate.description,
          template_content: templateContent,
          template_variables: excuseLetterTemplate.template_variables,
          updated_at: new Date(),
        },
      });

      // Update the active version
      await prisma.documentTemplateVersion.updateMany({
        where: {
          template_id: existingTemplate.id,
          is_active: true,
        },
        data: {
          template_content: templateContent,
          template_variables: excuseLetterTemplate.template_variables,
        },
      });

      console.log("✅ Template updated successfully!\n");
    } else {
      console.log("📄 Creating new EXCUSE_LETTER template...");

      const createdTemplate = await prisma.documentTemplate.create({
        data: {
          name: excuseLetterTemplate.name,
          description: excuseLetterTemplate.description,
          document_type: excuseLetterTemplate.document_type,
          template_content: templateContent,
          template_variables: excuseLetterTemplate.template_variables,
          version: excuseLetterTemplate.version,
          status: "ACTIVE",
          is_required: excuseLetterTemplate.is_required,
          legal_basis: excuseLetterTemplate.legal_basis || null,
          retention_period_days: excuseLetterTemplate.retention_period_days,
          auto_generate: excuseLetterTemplate.auto_generate,
          requires_signature: excuseLetterTemplate.requires_signature,
          priority: excuseLetterTemplate.priority,
          applicable_classes: [],
        },
      });

      // Create initial version
      await prisma.documentTemplateVersion.create({
        data: {
          template_id: createdTemplate.id,
          version: excuseLetterTemplate.version,
          template_content: templateContent,
          template_variables: excuseLetterTemplate.template_variables,
          change_notes: "Initial template version",
          is_active: true,
        },
      });

      console.log(`✅ Template created successfully! (ID: ${createdTemplate.id})\n`);
    }

    // Print summary
    const template = await prisma.documentTemplate.findFirst({
      where: { document_type: "EXCUSE_LETTER", deleted_at: null },
      include: {
        template_versions: { where: { is_active: true } },
      },
    });

    if (template) {
      console.log("📊 Template Summary:");
      console.log(`   ID: ${template.id}`);
      console.log(`   Name: ${template.name}`);
      console.log(`   Status: ${template.status}`);
      console.log(`   Version: ${template.version}`);
      console.log(`   Requires Signature: ${template.requires_signature}`);
      console.log(`   Active Version: ${template.template_versions[0]?.version || "N/A"}`);
    }
  } catch (error) {
    console.error("❌ Error seeding EXCUSE_LETTER template:", error);
    throw error;
  }
}

/**
 * Main function
 */
async function main() {
  try {
    await seedExcuseLetterTemplate();
    console.log("\n🎉 Done!");
  } catch (error) {
    console.error("Failed to seed:", error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

// Run if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}

export { seedExcuseLetterTemplate };
