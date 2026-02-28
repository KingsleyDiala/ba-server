import { PrismaClient, DocumentType } from "@prisma/client";
import * as fs from "fs";
import * as path from "path";
import { fileURLToPath } from "url";

const prisma = new PrismaClient();

// ES Module equivalent of __dirname
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Template definition for seeding
 */
interface TemplateDefinition {
  type: DocumentType;
  name: string;
  description: string;
  htmlFile: string;
  isRequired: boolean;
  requiresSignature: boolean;
  legalBasis?: string;
}

/**
 * Document templates to seed
 * Maps HTML files to DocumentType enum values with metadata
 */
const DOCUMENT_TEMPLATES: TemplateDefinition[] = [
  {
    type: "TRAINING_CONTRACT",
    name: "Ausbildungsvertrag",
    description: "Ausbildungsvertrag zwischen Fahrschule und Fahrschüler",
    htmlFile: "ausbildungsvertrag.html",
    isRequired: true,
    requiresSignature: true,
    legalBasis: "§ 3 FahrschAusbO - Ausbildungsvertrag",
  },
  {
    type: "TERMS_AND_CONDITIONS",
    name: "Allgemeine Geschäftsbedingungen",
    description: "AGB der Fahrschule",
    htmlFile: "agb.html",
    isRequired: true,
    requiresSignature: true,
    legalBasis: "§ 305 BGB - Einbeziehung Allgemeiner Geschäftsbedingungen",
  },
  {
    type: "DATA_PROTECTION",
    name: "Datenschutzerklärung",
    description: "Datenschutz- und Einwilligungserklärung gemäß DSGVO",
    htmlFile: "datenschutz.html",
    isRequired: true,
    requiresSignature: true,
    legalBasis: "Art. 6, 7, 13, 14 DSGVO - Datenschutz-Grundverordnung",
  },
  {
    type: "CONSENT_FORM",
    name: "Einverständniserklärung",
    description: "Einverständniserklärung für die Fahrausbildung",
    htmlFile: "einverstaendniserklaerung.html",
    isRequired: true,
    requiresSignature: true,
    legalBasis: "§ 2 FahrschAusbO - Einwilligung",
  },
  {
    type: "TRAINING_CERTIFICATE",
    name: "Ausbildungsnachweis",
    description: "Nachweis über die durchgeführte Fahrausbildung",
    htmlFile: "ausbildungsnachweis.html",
    isRequired: false,
    requiresSignature: false,
    legalBasis: "§ 6 FahrschAusbO - Ausbildungsnachweis",
  },
  {
    type: "EXAM_APPLICATION",
    name: "Prüfungsantrag",
    description: "Antrag auf Zulassung zur Fahrerlaubnisprüfung",
    htmlFile: "pruefungsantrag.html",
    isRequired: false,
    requiresSignature: true,
    legalBasis: "§ 22 FeV - Antrag auf Erteilung einer Fahrerlaubnis",
  },
  {
    type: "COST_ESTIMATE",
    name: "Kostenvoranschlag",
    description: "Kostenvoranschlag für die Fahrausbildung",
    htmlFile: "kostenvoranschlag.html",
    isRequired: false,
    requiresSignature: false,
  },
  {
    type: "CERTIFICATE",
    name: "Bescheinigung",
    description: "Allgemeine Bescheinigung",
    htmlFile: "bescheinigung.html",
    isRequired: false,
    requiresSignature: false,
  },
];

/**
 * Convert HTML content to TipTap JSON format
 * This wraps the HTML in a TipTap document structure
 */
function htmlToTipTapJson(htmlContent: string): object {
  return {
    type: "doc",
    content: [
      {
        type: "htmlBlock",
        attrs: {
          html: htmlContent,
        },
      },
    ],
  };
}

/**
 * Seeds document templates into the database
 * Idempotent: skips templates that already exist
 */
export async function seedDocumentTemplates() {
  try {
    console.log("🔄 Seeding document templates...");

    const templatesDir = path.resolve(__dirname, "../../src/templates/documents");
    let created = 0;
    let skipped = 0;

    for (const template of DOCUMENT_TEMPLATES) {
      const htmlPath = path.join(templatesDir, template.htmlFile);

      // Check if template file exists
      if (!fs.existsSync(htmlPath)) {
        console.warn(`⚠️  Template file not found: ${template.htmlFile}, skipping...`);
        skipped++;
        continue;
      }

      // Check if template already exists in database
      const existing = await prisma.documentTemplate.findFirst({
        where: {
          document_type: template.type,
          deleted_at: null,
        },
        orderBy: {
          version: "desc",
        },
      });

      if (existing) {
        // Backfill: ensure existing templates have at least one version
        const versionCount = await prisma.documentTemplateVersion.count({
          where: { template_id: existing.id },
        });

        if (versionCount === 0 && existing.template_content) {
          await prisma.documentTemplateVersion.create({
            data: {
              template_id: existing.id,
              version: existing.version || "1.0",
              template_content: existing.template_content,
              template_variables: {},
              change_notes: "Backfilled initial version from template content",
              is_active: true,
            },
          });
          console.log(`  🔧 Backfilled version for: ${template.name}`);
        } else {
          console.log(`  ✓ Template exists: ${template.name} (v${existing.version})`);
        }

        skipped++;
        continue;
      }

      // Read HTML file content
      const htmlContent = fs.readFileSync(htmlPath, "utf-8");

      // Convert to TipTap JSON format
      const tiptapContent = htmlToTipTapJson(htmlContent);

      // Create template in database with initial active version
      const createdTemplate = await prisma.documentTemplate.create({
        data: {
          document_type: template.type,
          name: template.name,
          description: template.description,
          template_content: tiptapContent,
          version: "1.0",
          status: "ACTIVE",
          is_required: template.isRequired,
          requires_signature: template.requiresSignature,
          legal_basis: template.legalBasis,
          priority: template.isRequired ? "HIGH" : "MEDIUM",
          applicable_classes: [], // Applies to all classes by default
          template_versions: {
            create: {
              version: "1.0",
              template_content: tiptapContent,
              template_variables: {},
              change_notes: "Initial template version",
              is_active: true,
            },
          },
        },
      });

      console.log(`  ✓ Created template: ${template.name} (v${createdTemplate.version})`);
      created++;
    }

    console.log(`✅ Document templates seeded: ${created} created, ${skipped} skipped`);
  } catch (error) {
    console.error("❌ Error seeding document templates:", error);
    throw error;
  }
}

// Run directly if this file is executed
if (import.meta.url.endsWith(process.argv[1])) {
  seedDocumentTemplates()
    .catch(console.error)
    .finally(() => prisma.$disconnect());
}
