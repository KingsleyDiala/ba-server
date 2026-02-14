import prisma from "../src/prismaClient.js";
import { processTipTapTemplate } from "../src/utils/tiptap-utils.js";
import { getConsentDeclarationVariables } from "../src/utils/document-variables.js";
import { getDocumentLayoutConfigService } from "../src/services/db/fahrschule/document-layout-service.js";

async function main() {
  // Get the consent form template
  const template = await prisma.documentTemplate.findFirst({
    where: {
      document_type: "CONSENT_FORM",
      archived_at: null,
    },
    include: {
      template_versions: {
        where: { is_active: true },
        take: 1,
      },
    },
  });

  if (!template || !template.template_versions[0]) {
    console.log("❌ No template found");
    await prisma.$disconnect();
    return;
  }

  // Get a test student
  const student = await prisma.student.findFirst({
    include: { branch: true },
  });

  if (!student) {
    console.log("❌ No student found");
    await prisma.$disconnect();
    return;
  }

  console.log("✅ Found template and student");

  // Generate variables
  const variables = getConsentDeclarationVariables(student as any, "test-doc-id");

  // Process the template
  const templateContent = template.template_versions[0].template_content;
  const renderedContent = processTipTapTemplate(templateContent, variables);

  // Check for drivingSchool placeholder
  console.log("\n🔍 Checking for drivingSchool placeholder in rendered HTML...\n");

  const hasDrivingSchoolType = renderedContent.includes('data-type="drivingSchool"');
  console.log("Contains data-type=\"drivingSchool\":", hasDrivingSchoolType);

  const hasSignaturePlaceholderClass = renderedContent.includes('class="signature-placeholder"');
  console.log("Contains class=\"signature-placeholder\":", hasSignaturePlaceholderClass);

  // Test the regex
  const placeholderRegex =
    /<div[^>]*class="signature-placeholder"[^>]*data-type="drivingSchool"[^>]*>.*?<div class="signature-label"[^>]*>.*?<\/div>\s*<\/div>/gis;

  const matches = renderedContent.match(placeholderRegex);
  console.log("\n📌 Regex matches:", matches ? matches.length : 0);

  if (matches) {
    console.log("\nFirst match preview:");
    console.log(matches[0].slice(0, 500));
  } else {
    // Let's try to find the signature placeholder section manually
    console.log("\n🔍 Trying to find the signature placeholder section manually...");

    // Find the index of data-type="drivingSchool"
    const index = renderedContent.indexOf('data-type="drivingSchool"');
    if (index !== -1) {
      console.log("\nFound at index:", index);
      console.log("\nContext (200 chars before and after):");
      const start = Math.max(0, index - 200);
      const end = Math.min(renderedContent.length, index + 200);
      console.log(renderedContent.slice(start, end));
    }
  }

  // Get layout config to check signature URL
  console.log("\n🔍 Checking layout configuration...\n");
  const layoutConfig = await getDocumentLayoutConfigService();

  if (layoutConfig) {
    console.log("Signature file ID:", layoutConfig.signature_file_id || "NOT SET");
    console.log("Signature file URL:", layoutConfig.signature_file?.url ? "PRESENT" : "MISSING");
    if (layoutConfig.signature_file?.url) {
      console.log("URL starts with:", layoutConfig.signature_file.url.slice(0, 50) + "...");
    }
  }

  await prisma.$disconnect();
}

main().catch(console.error);
