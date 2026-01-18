import prisma from "../src/prismaClient.js";

async function check() {
  const template = await prisma.documentTemplate.findFirst({
    where: {
      document_type: "EXCUSE_LETTER",
      status: "ACTIVE",
      deleted_at: null,
    },
    include: {
      template_versions: {
        where: { is_active: true },
        take: 1,
      },
    },
  });

  if (template) {
    console.log("✅ Template found in database:");
    console.log("   ID:", template.id);
    console.log("   Name:", template.name);
    console.log("   Status:", template.status);
    console.log("   Version:", template.version);

    const content = template.template_versions[0]?.template_content;
    const contentType = typeof content;
    console.log("\n📄 Template content analysis:");
    console.log("   Content type:", contentType);

    if (contentType === "string") {
      const trimmed = (content as string).trim();
      const isHtml =
        trimmed.startsWith("<!doctype") ||
        trimmed.startsWith("<!DOCTYPE") ||
        trimmed.startsWith("<html") ||
        trimmed.startsWith("<HTML");
      console.log("   Is HTML format:", isHtml);
      console.log("   First 150 chars:", trimmed.substring(0, 150) + "...");
    } else if (content && typeof content === "object") {
      const obj = content as Record<string, unknown>;
      console.log("   Is TipTap JSON:", obj.type === "doc");
      console.log("   Has content array:", Array.isArray(obj.content));
    }
  } else {
    console.log("❌ No EXCUSE_LETTER template found in database!");
  }

  await prisma.$disconnect();
}

check().catch(console.error);
