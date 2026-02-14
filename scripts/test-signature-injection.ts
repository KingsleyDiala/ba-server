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

  // Generate variables
  const variables = getConsentDeclarationVariables(student as any, "test-doc-id");

  // Process the template
  const templateContent = template.template_versions[0].template_content;
  let renderedContent = processTipTapTemplate(templateContent, variables);

  // Get layout config
  const layoutConfig = await getDocumentLayoutConfigService();

  if (!layoutConfig?.signature_file_id || !layoutConfig?.signature_file?.url) {
    console.log("❌ Signature not configured");
    await prisma.$disconnect();
    return;
  }

  console.log("✅ Signature URL:", layoutConfig.signature_file.url.slice(0, 80) + "...");

  // Count original placeholders
  const originalMatches = renderedContent.match(/data-type="drivingSchool"/g);
  console.log("\n📌 Original drivingSchool placeholders:", originalMatches?.length || 0);

  // Apply the same substitution logic as document-service.ts
  const placeholderRegex =
    /<div[^>]*class="signature-placeholder"[^>]*data-type="drivingSchool"[^>]*>.*?<div class="signature-label"[^>]*>.*?<\/div>\s*<\/div>/gis;

  let replacementCount = 0;
  renderedContent = renderedContent.replace(placeholderRegex, match => {
    replacementCount++;
    console.log(`\n🔄 Replacing match #${replacementCount}...`);

    // Extract dimensions from the placeholder
    const widthMatch = match.match(/data-width="(\d+)"/);
    const heightMatch = match.match(/data-height="(\d+)"/);
    const width = widthMatch ? widthMatch[1] : "150";
    const height = heightMatch ? heightMatch[1] : "75";

    console.log(`   Width: ${width}, Height: ${height}`);

    // Extract the label if present
    const labelMatch = match.match(/<div class="signature-label"[^>]*>(.*?)<\/div>/s);
    const label = labelMatch ? labelMatch[1].trim() : "";

    console.log(`   Label: "${label}"`);

    // Replace with signature image
    const replacement = `
      <div style="width: ${width}px; margin: 20px 0; text-align: center; page-break-inside: avoid;">
        ${label ? `<div style="font-weight: bold; color: #1e40af; margin-bottom: 10px;">${label}</div>` : ""}
        <img src="${layoutConfig.signature_file!.url}" alt="School Signature" style="width: ${width}px; height: auto; max-height: ${height}px; display: block; margin: 0 auto; line-height: 0;" />
        <div style="color: #94a3b8; font-family: monospace; font-size: 18px; letter-spacing: 2px; margin: -5px 0 0 0; padding: 0; line-height: 1;">________________________</div>
      </div>
    `.trim();

    return replacement;
  });

  console.log(`\n✅ Total replacements made: ${replacementCount}`);

  // Verify no more placeholders
  const remainingMatches = renderedContent.match(/data-type="drivingSchool"/g);
  console.log("📌 Remaining drivingSchool placeholders:", remainingMatches?.length || 0);

  // Check if img tag with signature URL exists
  const hasSignatureImg = renderedContent.includes(layoutConfig.signature_file.url);
  console.log("\n📌 Contains signature image URL:", hasSignatureImg);

  // Show a snippet around the signature
  const imgIndex = renderedContent.indexOf("School Signature");
  if (imgIndex !== -1) {
    console.log("\n📌 Signature image context:");
    const start = Math.max(0, imgIndex - 100);
    const end = Math.min(renderedContent.length, imgIndex + 200);
    console.log(renderedContent.slice(start, end));
  }

  await prisma.$disconnect();
}

main().catch(console.error);
