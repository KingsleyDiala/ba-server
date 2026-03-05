import prisma from "../src/prismaClient.js";

/**
 * Fix the consent form template's driving school signature section.
 *
 * Issues:
 * 1. The driving school header (city/date/owner_name) is inside the {{else}} branch
 * 2. There's a duplicate "Fahrschule:" label outside the conditional
 * 3. The {{/if}} is placed incorrectly
 *
 * Fix:
 * - Move the {{/if}} to close properly after the adult student signature
 * - Restructure the driving school section to be outside the conditional
 * - Remove the duplicate "Fahrschule:" label
 */

async function main() {
  console.log("🔧 Fixing consent form template signature section...\n");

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
    console.log("❌ No consent form template found");
    await prisma.$disconnect();
    return;
  }

  const version = template.template_versions[0];
  const content = version.template_content as any;

  console.log(`📄 Found template: ${template.name} (version ${version.version})`);
  console.log(`   Total nodes: ${content.content.length}`);

  // Find the problematic nodes
  // Node 24 should have the {{/if}} at the end (after adult student name)
  // Nodes 25-26 should be the driving school section (outside conditional)
  // Node 27 (duplicate "Fahrschule:") should be removed
  // Node 28 should be the signature placeholder

  // Let's rebuild the signature section correctly
  const newContent = [...content.content];

  // Find the node with {{else}} and the adult signature section
  let elseNodeIndex = -1;
  let closingIfNodeIndex = -1;
  let duplicateFahrschuleIndex = -1;

  for (let i = 0; i < newContent.length; i++) {
    const node = newContent[i];
    const nodeStr = JSON.stringify(node);

    if (nodeStr.includes("{{else}}")) {
      elseNodeIndex = i;
    }
    if (nodeStr.includes("{{/if}}") && nodeStr.includes("branch.owner_name")) {
      closingIfNodeIndex = i;
    }
    if (
      node.type === "paragraph" &&
      node.content?.length === 1 &&
      node.content[0]?.text === "Fahrschule:"
    ) {
      duplicateFahrschuleIndex = i;
    }
  }

  console.log(`\n📍 Found positions:`);
  console.log(`   {{else}} node: ${elseNodeIndex}`);
  console.log(`   Closing {{/if}} node: ${closingIfNodeIndex}`);
  console.log(`   Duplicate "Fahrschule:" node: ${duplicateFahrschuleIndex}`);

  if (closingIfNodeIndex === -1) {
    console.log("\n❌ Could not find the closing {{/if}} node with branch.owner_name");
    await prisma.$disconnect();
    return;
  }

  // Step 1: Fix Node 24 - Add {{/if}} after the adult student name
  // Find the node after the adult student signature placeholder
  // This should be around index 24 based on earlier analysis

  // Step 2: Fix Node 26 - Remove the {{/if}} from this node
  // The node currently has: {{branch.owner_name}} {{/if}}
  // It should just have: {{branch.owner_name}}

  // Step 3: Remove Node 27 (duplicate "Fahrschule:")

  // Let's first find the adult student name paragraph
  let adultStudentNameIndex = -1;
  for (let i = 0; i < newContent.length; i++) {
    const node = newContent[i];
    const nodeStr = JSON.stringify(node);
    // Look for node with {{student.first_name}} and {{student.last_name}} that comes after {{else}}
    if (
      i > elseNodeIndex &&
      nodeStr.includes("student.first_name") &&
      nodeStr.includes("student.last_name") &&
      !nodeStr.includes("{{#if")
    ) {
      adultStudentNameIndex = i;
      break;
    }
  }

  console.log(`   Adult student name node: ${adultStudentNameIndex}`);

  // Now let's make the fixes
  // Fix 1: Modify node at closingIfNodeIndex to remove {{/if}}
  if (closingIfNodeIndex !== -1) {
    const node26 = newContent[closingIfNodeIndex];
    if (node26.content) {
      // Remove the {{/if}} text element
      node26.content = node26.content.filter((item: any) => {
        return !(item.text === "{{/if}}" || item.marks?.some((m: any) => m.attrs?.name === "/if"));
      });
      // Also remove trailing space if any
      if (node26.content.length > 0) {
        const lastItem = node26.content[node26.content.length - 1];
        if (lastItem.text === " ") {
          node26.content.pop();
        }
      }
      console.log("\n✅ Removed {{/if}} from owner_name node");
    }
  }

  // Fix 2: Add {{/if}} after the adult student name
  // We need to add it as a new paragraph after the adult section
  if (adultStudentNameIndex !== -1) {
    // Check if there's already a {{/if}} closing the is_minor conditional after adult student
    const nodeAfterAdult = newContent[adultStudentNameIndex + 1];
    const afterAdultStr = JSON.stringify(nodeAfterAdult);

    // If the next node is the driving school header, we need to insert {{/if}} before it
    if (afterAdultStr.includes("Unterschrift Fahrschule")) {
      // Insert {{/if}} paragraph
      const closingIfParagraph = {
        type: "paragraph",
        content: [
          {
            text: "{{/if}}",
            type: "text",
            marks: [
              {
                type: "placeholder",
                attrs: {
                  name: "/if",
                },
              },
            ],
          },
        ],
      };

      // Insert after adult student name
      newContent.splice(adultStudentNameIndex + 1, 0, closingIfParagraph);
      console.log("✅ Added {{/if}} after adult student name section");

      // Update indexes since we inserted a node
      if (duplicateFahrschuleIndex > adultStudentNameIndex) {
        duplicateFahrschuleIndex++;
      }
      if (closingIfNodeIndex > adultStudentNameIndex) {
        closingIfNodeIndex++;
      }
    }
  }

  // Fix 3: Remove duplicate "Fahrschule:" node
  if (duplicateFahrschuleIndex !== -1) {
    newContent.splice(duplicateFahrschuleIndex, 1);
    console.log("✅ Removed duplicate 'Fahrschule:' node");
  }

  // Update the template content
  content.content = newContent;

  // Create a new version with the fixed content
  const newVersion = await prisma.documentTemplateVersion.create({
    data: {
      template_id: template.id,
      version: incrementVersion(version.version),
      template_content: content,
      sample_variables: version.sample_variables,
      is_active: true,
      created_by_id: version.created_by_id,
    },
  });

  // Deactivate the old version
  await prisma.documentTemplateVersion.update({
    where: { id: version.id },
    data: { is_active: false },
  });

  console.log(`\n✅ Created new version: ${newVersion.version}`);
  console.log("✅ Deactivated old version");

  console.log("\n🎉 Fix complete! Please test the preview to verify the changes.");

  await prisma.$disconnect();
}

function incrementVersion(version: string): string {
  const parts = version.split(".");
  const minor = parseInt(parts[1] || "0") + 1;
  return `${parts[0]}.${minor}`;
}

main().catch(console.error);
