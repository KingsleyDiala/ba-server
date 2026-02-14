import prisma from "../src/prismaClient.js";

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

  if (!template) {
    console.log("❌ No CONSENT_FORM template found");
    await prisma.$disconnect();
    return;
  }

  console.log("✅ Found template:", template.name);
  console.log("📋 Template ID:", template.id);

  const activeVersion = template.template_versions[0];
  if (!activeVersion) {
    console.log("❌ No active version found");
    await prisma.$disconnect();
    return;
  }

  console.log("📋 Active version ID:", activeVersion.id);

  const templateContent = activeVersion.template_content as any;
  const contentString = JSON.stringify(templateContent);

  // Check for signature placeholder patterns
  console.log("\n🔍 Checking for signature placeholder patterns...\n");

  // Check for drivingSchool signature placeholder
  const hasDrivingSchoolPlaceholder = contentString.includes('data-type=\\"drivingSchool\\"') ||
                                       contentString.includes("data-type=\"drivingSchool\"") ||
                                       contentString.includes('data-type="drivingSchool"');
  console.log("Has drivingSchool placeholder:", hasDrivingSchoolPlaceholder);

  // Check for signature-placeholder class
  const hasSignaturePlaceholderClass = contentString.includes("signature-placeholder");
  console.log("Has signature-placeholder class:", hasSignaturePlaceholderClass);

  // Check for signature-box class
  const hasSignatureBoxClass = contentString.includes("signature-box");
  console.log("Has signature-box class:", hasSignatureBoxClass);

  // Check for signature-label class
  const hasSignatureLabelClass = contentString.includes("signature-label");
  console.log("Has signature-label class:", hasSignatureLabelClass);

  // Check for _________________________________
  const hasUnderlinePlaceholder = contentString.includes("_________________________________");
  console.log("Has underline placeholder:", hasUnderlinePlaceholder);

  // Also check layout configuration for signature file
  console.log("\n🔍 Checking layout configuration...\n");

  const layoutConfig = await prisma.documentLayoutConfiguration.findFirst({
    where: { deleted_at: null },
    include: {
      signature_file: true,
    },
  });

  if (layoutConfig) {
    console.log("Layout config ID:", layoutConfig.id);
    console.log("Signature file ID:", layoutConfig.signature_file_id || "NOT SET");
    if (layoutConfig.signature_file) {
      console.log("Signature file name:", layoutConfig.signature_file.file_name);
      console.log("Signature file bucket:", layoutConfig.signature_file.bucket);
    }
  } else {
    console.log("❌ No layout configuration found");
  }

  await prisma.$disconnect();
}

main().catch(console.error);
