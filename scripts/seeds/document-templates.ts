import { PrismaClient, DocumentType, DocumentPriority } from "@prisma/client";
import * as fs from "fs";
import * as path from "path";
import { fileURLToPath } from "url";

const prisma = new PrismaClient();

// ES Module equivalent of __dirname
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Template data structure from exported production content
 */
interface TemplateData {
  document_type: string;
  name: string;
  description: string;
  version: string;
  is_required: boolean;
  requires_signature: boolean;
  legal_basis: string;
  priority: string;
  template_content: any;
  template_variables: any;
}

/**
 * Loads template content exported from the production (Render) database.
 * This JSON file contains the correct, curated template content.
 */
function loadTemplateContent(): TemplateData[] {
  const contentPath = path.resolve(__dirname, "template-content.json");
  if (!fs.existsSync(contentPath)) {
    throw new Error(
      `Template content file not found at ${contentPath}. ` +
        `Run the export script to generate it from the production database.`
    );
  }
  return JSON.parse(fs.readFileSync(contentPath, "utf-8"));
}

/**
 * Seeds document templates into the database
 * Uses production-exported content from template-content.json
 * Idempotent: updates existing templates, creates missing ones
 * Skips update if template content has not changed
 */
export async function seedDocumentTemplates() {
  try {
    console.log("🔄 Seeding document templates...");

    const templates = loadTemplateContent();
    let created = 0;
    let updated = 0;
    let skipped = 0;

    for (const template of templates) {
      // Check if template already exists in database
      const existing = await prisma.documentTemplate.findFirst({
        where: {
          document_type: template.document_type as DocumentType,
          deleted_at: null,
        },
        include: {
          template_versions: {
            orderBy: { created_at: "desc" },
            take: 1,
          },
        },
      });

      if (existing) {
        // Skip if content has not changed (avoids unbounded version growth)
        const latestVersion = existing.template_versions[0];
        const contentChanged =
          JSON.stringify(latestVersion?.template_content) !==
          JSON.stringify(template.template_content);

        if (!contentChanged && existing.version === template.version) {
          console.log(`  ⏭ Skipped template (unchanged): ${template.name}`);
          skipped++;
          continue;
        }

        // Atomic update: template + deactivate old versions + create new version
        await prisma.$transaction(async (tx) => {
          await tx.documentTemplate.update({
            where: { id: existing.id },
            data: {
              name: template.name,
              description: template.description,
              template_content: template.template_content,
              version: template.version,
              is_required: template.is_required,
              requires_signature: template.requires_signature,
              legal_basis: template.legal_basis || undefined,
              priority: template.priority as DocumentPriority,
            },
          });

          await tx.documentTemplateVersion.updateMany({
            where: { template_id: existing.id },
            data: { is_active: false },
          });

          await tx.documentTemplateVersion.create({
            data: {
              template_id: existing.id,
              version: template.version,
              template_content: template.template_content,
              template_variables: template.template_variables || {},
              change_notes: "Seeded from production content",
              is_active: true,
            },
          });
        });

        console.log(`  🔄 Updated template: ${template.name} (v${template.version})`);
        updated++;
        continue;
      }

      // Create new template with initial active version
      const createdTemplate = await prisma.documentTemplate.create({
        data: {
          document_type: template.document_type as DocumentType,
          name: template.name,
          description: template.description,
          template_content: template.template_content,
          version: template.version,
          status: "ACTIVE",
          is_required: template.is_required,
          requires_signature: template.requires_signature,
          legal_basis: template.legal_basis || undefined,
          priority: (template.priority as DocumentPriority) || "MEDIUM",
          applicable_classes: [],
          template_versions: {
            create: {
              version: template.version,
              template_content: template.template_content,
              template_variables: template.template_variables || {},
              change_notes: "Initial template version",
              is_active: true,
            },
          },
        },
      });

      console.log(`  ✓ Created template: ${template.name} (v${createdTemplate.version})`);
      created++;
    }

    console.log(
      `✅ Document templates seeded: ${created} created, ${updated} updated, ${skipped} skipped`
    );
  } catch (error) {
    console.error("❌ Error seeding document templates:", error);
    throw error;
  }
}

// Run directly if this file is executed
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  seedDocumentTemplates()
    .catch(console.error)
    .finally(() => prisma.$disconnect());
}
