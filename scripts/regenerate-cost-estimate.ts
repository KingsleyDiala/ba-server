import prisma from "../src/prismaClient.js";
import { generateStudentDocument } from "../src/services/document-service.js";

async function main() {
  // Find Thomas Müller
  const student = await prisma.student.findFirst({
    where: { first_name: "Thomas", last_name: "Müller" },
    include: { branch: true, price_list: true },
  });

  if (!student) {
    console.log("Student not found");
    return;
  }

  console.log("Student:", student.id, student.first_name, student.last_name);
  console.log("Branch:", student.branch?.name);
  console.log("License Class:", student.license_class);

  // Find the COST_ESTIMATE template
  const template = await prisma.documentTemplate.findFirst({
    where: {
      document_type: "COST_ESTIMATE",
      status: "ACTIVE",
      deleted_at: null,
    },
  });

  if (!template) {
    console.log("COST_ESTIMATE template not found");
    return;
  }

  console.log("Template:", template.id, template.name);

  // Get the student's assigned price list or find a standard one
  let priceListId = student.price_list_id;

  if (!priceListId) {
    // Find a standard price list
    const priceList = await prisma.priceList.findFirst({
      where: {
        deleted_at: null,
        is_standard: true,
      },
    });

    if (!priceList) {
      // Just get any price list
      const anyPriceList = await prisma.priceList.findFirst({
        where: { deleted_at: null },
      });

      if (!anyPriceList) {
        console.log("No price list found");
        return;
      }
      priceListId = anyPriceList.id;
      console.log("Using price list:", anyPriceList.name);
    } else {
      priceListId = priceList.id;
      console.log("Using standard price list:", priceList.name);
    }
  } else {
    console.log("Using student's assigned price list:", student.price_list?.name);
  }

  // Generate the cost estimate
  console.log("\nGenerating cost estimate...");

  const doc = await generateStudentDocument({
    student_id: student.id,
    template_id: template.id,
    variables_data: {
      price_list_id: priceListId,
    },
  });

  console.log("\n✅ Cost estimate generated successfully!");
  console.log("Document ID:", doc.id);
  console.log("Title:", doc.title);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
