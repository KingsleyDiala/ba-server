import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import prisma from "../src/prismaClient.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const TEMPLATE_DIR = path.join(__dirname, "../src/templates/documents");

/**
 * Update the AGB template in the database with the latest HTML content
 * This script updates the existing template without deleting other templates
 */
async function updateAGBTemplate() {
  console.log("🔄 Updating AGB template in database...");

  try {
    // Load the new template content from file
    const templateFile = "agb.html";
    const filePath = path.join(TEMPLATE_DIR, templateFile);
    const templateContent = await fs.promises.readFile(filePath, "utf-8");

    // Find the existing AGB template
    const existingTemplate = await prisma.documentTemplate.findFirst({
      where: {
        document_type: "TERMS_AND_CONDITIONS",
        deleted_at: null,
      },
    });

    if (!existingTemplate) {
      console.log("❌ AGB template not found in database. Run the full seed script instead.");
      return;
    }

    console.log(
      `📄 Found existing AGB template: ${existingTemplate.name} (ID: ${existingTemplate.id})`
    );
    console.log(`   Current version: ${existingTemplate.version}`);

    // Generate new version number
    const currentVersion = existingTemplate.version;
    const versionParts = currentVersion.split(".");
    const majorVersion = parseInt(versionParts[0]) || 1;
    const minorVersion = parseInt(versionParts[1]) || 0;
    const newVersion = `${majorVersion}.${minorVersion + 1}`;

    // Update the template
    const updatedTemplate = await prisma.documentTemplate.update({
      where: { id: existingTemplate.id },
      data: {
        template_content: templateContent,
        version: newVersion,
        requires_signature: true, // AGB now requires signatures
        updated_at: new Date(),
      },
    });

    // Create a new version record
    await prisma.documentTemplateVersion.create({
      data: {
        template_id: existingTemplate.id,
        version: newVersion,
        template_content: templateContent,
        template_variables: existingTemplate.template_variables || {},
        change_notes: "Updated with student info section, minor handling, and signature sections",
        is_active: true,
      },
    });

    // Deactivate old version
    await prisma.documentTemplateVersion.updateMany({
      where: {
        template_id: existingTemplate.id,
        version: { not: newVersion },
      },
      data: {
        is_active: false,
      },
    });

    console.log(`✅ AGB template updated successfully!`);
    console.log(`   New version: ${newVersion}`);
    console.log(`   requires_signature: true`);
    console.log(`\n📝 Changes included:`);
    console.log(`   - Student information section added`);
    console.log(`   - Minor notice section (conditional)`);
    console.log(`   - Signature sections with minor handling`);
    console.log(`   - Guardian signature support for minors`);
    console.log(`   - Driving school signature`);
  } catch (error) {
    console.error("❌ Error updating AGB template:", error);
    throw error;
  }
}

/**
 * Main function
 */
async function main() {
  try {
    await updateAGBTemplate();
  } catch (error) {
    console.error("Failed to update template:", error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

// Run if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}

export { updateAGBTemplate };
