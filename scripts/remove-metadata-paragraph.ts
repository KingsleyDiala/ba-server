import prisma from "../src/prismaClient.js";

async function main() {
  // Find the consent form template
  const template = await prisma.documentTemplate.findFirst({
    where: {
      document_type: "CONSENT_FORM",
      archived_at: null,
    },
    include: {
      template_versions: {
        where: { is_active: true },
        take: 1,
        orderBy: { created_at: "desc" },
      },
    },
  });

  if (!template) {
    console.log("No consent form template found");
    await prisma.$disconnect();
    return;
  }

  if (template.template_versions.length === 0) {
    console.log("No active version found");
    await prisma.$disconnect();
    return;
  }

  const activeVersion = template.template_versions[0];
  const templateContent = activeVersion.template_content as any;

  // Find and remove the metadata paragraph
  if (templateContent.content && Array.isArray(templateContent.content)) {
    const metadataIndex = templateContent.content.findIndex((node: any) => {
      const nodeStr = JSON.stringify(node);
      return nodeStr.includes("Dokument-ID");
    });

    if (metadataIndex !== -1) {
      console.log(`Found metadata paragraph at index ${metadataIndex}`);
      console.log("Removing paragraph...");

      // Create a new content array without the metadata paragraph
      const newContent = [
        ...templateContent.content.slice(0, metadataIndex),
        ...templateContent.content.slice(metadataIndex + 1),
      ];

      const updatedTemplateContent = {
        ...templateContent,
        content: newContent,
      };

      // Update the template version
      await prisma.documentTemplateVersion.update({
        where: { id: activeVersion.id },
        data: {
          template_content: updatedTemplateContent,
        },
      });

      console.log("✅ Metadata paragraph removed from template content");

      // Also update template_variables to remove the unused sample data
      const currentVariables = (template.template_variables as any) || {};
      if (currentVariables.document) {
        delete currentVariables.document.id;
        // Keep generated_date as it's used elsewhere (Stand: {{document.generated_date}})
      }
      if (currentVariables.consent) {
        delete currentVariables.consent.valid_until;
      }

      await prisma.documentTemplate.update({
        where: { id: template.id },
        data: {
          template_variables: currentVariables,
        },
      });

      console.log("✅ Removed unused sample data from template_variables");
    } else {
      console.log("Metadata paragraph not found - may have already been removed");
    }
  }

  await prisma.$disconnect();
}

main();
