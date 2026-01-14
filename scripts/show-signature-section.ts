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

  if (!template || !template.template_versions[0]) {
    console.log("❌ No template found");
    await prisma.$disconnect();
    return;
  }

  const templateContent = template.template_versions[0].template_content as any;

  // Find nodes related to signature
  console.log("🔍 Looking for signature-related content in TipTap JSON...\n");

  function findSignatureNodes(content: any[], path: string = "root"): void {
    content.forEach((node, index) => {
      const nodeStr = JSON.stringify(node);

      // Check if node contains signature-related text
      if (
        nodeStr.includes("Fahrschule") ||
        nodeStr.includes("signature") ||
        nodeStr.includes("Unterschrift") ||
        nodeStr.includes("owner_name") ||
        nodeStr.includes("branch.owner")
      ) {
        console.log(`\n📌 Found at ${path}[${index}]:`);
        console.log(JSON.stringify(node, null, 2).slice(0, 2000));
      }

      // Recursively check nested content
      if (node.content && Array.isArray(node.content)) {
        findSignatureNodes(node.content, `${path}[${index}].content`);
      }
    });
  }

  if (templateContent.content && Array.isArray(templateContent.content)) {
    findSignatureNodes(templateContent.content);
  }

  // Also show the last 5 nodes (usually signature section is at the end)
  console.log("\n\n📋 Last 5 nodes in template:");
  const lastNodes = templateContent.content.slice(-5);
  lastNodes.forEach((node: any, i: number) => {
    const index = templateContent.content.length - 5 + i;
    console.log(`\n--- Node ${index} ---`);
    console.log(JSON.stringify(node, null, 2).slice(0, 1000));
  });

  await prisma.$disconnect();
}

main().catch(console.error);
