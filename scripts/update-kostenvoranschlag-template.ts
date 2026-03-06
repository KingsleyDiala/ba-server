import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import prisma from "../src/prismaClient.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const TEMPLATE_DIR = path.join(__dirname, "../src/templates/documents");

/**
 * Update the Kostenvoranschlag template with the new dynamic HTML content
 * This script updates both the template and its active version
 */
async function updateKostenvoranschlagTemplate() {
  console.log("🔄 Updating Kostenvoranschlag template...");

  try {
    // Load the new template content from file
    const templateFilePath = path.join(TEMPLATE_DIR, "kostenvoranschlag.html");
    const newTemplateContent = await fs.promises.readFile(templateFilePath, "utf-8");

    console.log(`📄 Loaded template content from: ${templateFilePath}`);
    console.log(`   Content length: ${newTemplateContent.length} characters`);

    // Find the existing Kostenvoranschlag template
    // Try both COST_ESTIMATE (Prisma enum) and KOSTENVORANSCHLAG (legacy/seed value)
    let existingTemplate = await prisma.documentTemplate.findFirst({
      where: {
        document_type: "COST_ESTIMATE",
      },
      include: {
        template_versions: {
          where: { is_active: true },
        },
      },
    });

    // Fallback to KOSTENVORANSCHLAG if not found (for legacy data)
    if (!existingTemplate) {
      existingTemplate = await prisma.documentTemplate.findFirst({
        where: {
          document_type: "KOSTENVORANSCHLAG" as any,
        },
        include: {
          template_versions: {
            where: { is_active: true },
          },
        },
      });
    }

    if (!existingTemplate) {
      console.log("❌ Kostenvoranschlag template not found in database.");
      console.log("   Please run the seed script first: pnpm run seed:document-templates");
      return;
    }

    console.log(
      `✅ Found existing template: ${existingTemplate.name} (ID: ${existingTemplate.id})`
    );

    // Update the main template content
    await prisma.documentTemplate.update({
      where: { id: existingTemplate.id },
      data: {
        template_content: newTemplateContent,
        description:
          "Kostenvoranschlag für die komplette Fahrschulausbildung - Dynamisch aus Preisliste",
      },
    });

    console.log("✅ Updated DocumentTemplate.template_content");

    // Update the active version if it exists
    if (existingTemplate.template_versions.length > 0) {
      const activeVersion = existingTemplate.template_versions[0];

      // Increment version number
      const currentVersion = activeVersion.version;
      const versionParts = currentVersion.split(".");
      const newVersion = `${versionParts[0]}.${parseInt(versionParts[1] || "0") + 1}`;

      await prisma.documentTemplateVersion.update({
        where: { id: activeVersion.id },
        data: {
          template_content: newTemplateContent,
          version: newVersion,
          change_notes: "Updated to dynamic pricing from PriceList system",
        },
      });

      console.log(`✅ Updated active version: ${currentVersion} -> ${newVersion}`);
    } else {
      // Create a new version if none exists
      await prisma.documentTemplateVersion.create({
        data: {
          template_id: existingTemplate.id,
          version: "2.0",
          template_content: newTemplateContent,
          template_variables: {},
          change_notes: "Updated to dynamic pricing from PriceList system",
          is_active: true,
        },
      });

      console.log("✅ Created new active version: 2.0");
    }

    console.log("\n🎉 Kostenvoranschlag template updated successfully!");
    console.log("\nThe template now supports:");
    console.log("   - Dynamic pricing from PriceList");
    console.log("   - Training hours from TrainingHours configuration");
    console.log("   - Categories: Fees, Theory, Practice, Special Trips, Exams, Materials");
    console.log("   - Automatic VAT calculation");
  } catch (error) {
    console.error("❌ Error updating Kostenvoranschlag template:", error);
    throw error;
  }
}

/**
 * Main function
 */
async function main() {
  try {
    await updateKostenvoranschlagTemplate();
  } catch (error) {
    console.error("Failed to update template:", error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

// Run if executed directly
main();
