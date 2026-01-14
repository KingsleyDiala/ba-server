import { PrismaClient } from "@prisma/client";
import Handlebars from "handlebars";

const prisma = new PrismaClient();

// Simplified TipTap to HTML conversion for the signature section
function nodeToHTML(node: any): string {
  if (!node) return "";

  switch (node.type) {
    case "signaturePlaceholder":
      const attrs = node.attrs || {};
      return `<div class="signature-placeholder" data-type="${attrs.type || "student"}" style="border: 2px dashed blue; padding: 20px; margin: 10px 0; text-align: center;">SIGNATURE PLACEHOLDER: ${attrs.type}</div>`;

    case "paragraph":
      const content = (node.content || []).map(nodeToHTML).join("");
      return `<p>${content}</p>`;

    case "text":
      return node.text || "";

    case "hardBreak":
      return "<br>";

    default:
      if (node.content) {
        return (node.content || []).map(nodeToHTML).join("");
      }
      return "";
  }
}

async function main() {
  const template = await prisma.documentTemplate.findFirst({
    where: { document_type: "CONSENT_FORM" },
    include: {
      template_versions: {
        where: { is_active: true },
        take: 1,
      },
    },
  });

  if (!template?.template_versions[0]) {
    console.log("No template found");
    return;
  }

  const content = template.template_versions[0].template_content as any;

  // Get just the signature section (nodes 14-28)
  const signatureSection = content.content.slice(14, 29);
  const html = signatureSection.map(nodeToHTML).join("\n");

  console.log("=== RAW HTML (before Handlebars) ===");
  console.log(html);

  console.log("\n\n=== AFTER HANDLEBARS (is_minor=true) ===");
  const compiled = Handlebars.compile(html);
  const resultMinor = compiled({
    student: {
      is_minor: true,
      has_second_guardian: false,
      city: "Berlin",
      first_name: "Test",
      last_name: "Student",
      guardian_name: "Parent Name",
    },
    branch: { city: "Munich", owner_name: "Owner Name" },
    document: { generated_date: "01.01.2025" },
  });
  console.log(resultMinor);

  console.log("\n\n=== AFTER HANDLEBARS (is_minor=false) ===");
  const resultAdult = compiled({
    student: {
      is_minor: false,
      has_second_guardian: false,
      city: "Berlin",
      first_name: "Test",
      last_name: "Student",
    },
    branch: { city: "Munich", owner_name: "Owner Name" },
    document: { generated_date: "01.01.2025" },
  });
  console.log(resultAdult);

  // Check if drivingSchool placeholder is in the result
  console.log("\n\n=== ANALYSIS ===");
  console.log(
    'Minor result contains drivingSchool:',
    resultMinor.includes('data-type="drivingSchool"')
  );
  console.log(
    'Adult result contains drivingSchool:',
    resultAdult.includes('data-type="drivingSchool"')
  );

  await prisma.$disconnect();
}

main().catch(console.error);
