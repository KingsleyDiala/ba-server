import prisma from "../src/prismaClient.js";

async function checkDocument() {
  // Check template in database
  const template = await prisma.documentTemplate.findFirst({
    where: {
      document_type: "COST_ESTIMATE",
    },
    select: {
      id: true,
      name: true,
      template_content: true,
      status: true,
      template_versions: {
        where: { is_active: true },
        select: {
          id: true,
          version: true,
          is_active: true,
          template_content: true,
        },
      },
    },
  });

  if (!template) {
    console.log("Template not found");
    return;
  }

  console.log("=== TEMPLATE INFO ===");
  console.log("Template ID:", template.id);
  console.log("Template name:", template.name);
  console.log("Template status:", template.status);
  console.log("Has template_content:", !!template.template_content);
  console.log("Content length:", template.template_content?.length || 0);
  console.log(
    "Active versions:",
    template.template_versions.map(v => ({
      id: v.id,
      version: v.version,
      is_active: v.is_active,
      content_length: v.template_content?.length || 0,
    }))
  );

  // Find Thomas Müller's latest COST_ESTIMATE document
  const student = await prisma.student.findFirst({
    where: {
      first_name: "Thomas",
      last_name: "Müller",
    },
  });

  if (!student) {
    console.log("\nStudent not found");
    return;
  }

  console.log("\n=== STUDENT INFO ===");
  console.log("Student ID:", student.id);
  console.log("Student Name:", student.first_name, student.last_name);
  console.log("License Class:", student.license_class);

  const doc = await prisma.studentDocument.findFirst({
    where: {
      student_id: student.id,
      document_type: "COST_ESTIMATE",
    },
    include: {
      pdf_file: true,
    },
    orderBy: { created_at: "desc" },
  });

  if (!doc) {
    console.log("\nNo COST_ESTIMATE document found");
    return;
  }

  console.log("\n=== DOCUMENT INFO ===");
  console.log("Document ID:", doc.id);
  console.log("Document name:", doc.document_name);
  console.log("Status:", doc.status);
  console.log("Generated at:", doc.generated_at);
  console.log("pdf_file_id:", doc.pdf_file_id);
  console.log("Has pdf_file record:", !!doc.pdf_file);

  if (doc.pdf_file) {
    console.log("\n=== PDF FILE INFO ===");
    console.log("File ID:", doc.pdf_file.id);
    console.log("File name:", doc.pdf_file.name);
    console.log("File URL:", doc.pdf_file.url);
    console.log("File size:", doc.pdf_file.size);
    console.log("Mime type:", doc.pdf_file.mime_type);
  }

  if (doc.variables_data) {
    const vars = JSON.stringify(doc.variables_data, null, 2);
    console.log("\nTemplate variables (first 3000 chars):");
    console.log(vars.substring(0, 3000));
  } else {
    console.log("\nNo template variables saved!");
  }
}

checkDocument()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
