import prisma from "../src/prismaClient.js";

async function deleteKostenvoranschlag() {
  // Find Thomas Müller's student record
  const student = await prisma.student.findFirst({
    where: {
      first_name: "Thomas",
      last_name: "Müller",
    },
  });

  if (!student) {
    console.log("Student Thomas Müller not found");
    return;
  }

  console.log("Found student:", student.id, student.first_name, student.last_name);

  // First, list all documents for this student to see what's in the database
  const allDocs = await prisma.studentDocument.findMany({
    where: {
      student_id: student.id,
    },
    select: {
      id: true,
      document_type: true,
      document_name: true,
    },
  });

  console.log("\nAll documents for this student:");
  allDocs.forEach(d => {
    console.log(`  - ${d.document_type}: ${d.document_name} (ID: ${d.id})`);
  });
  console.log("");

  // Find and delete the COST_ESTIMATE document
  // Try both COST_ESTIMATE and KOSTENVORANSCHLAG since the template type may have been stored differently
  let doc = await prisma.studentDocument.findFirst({
    where: {
      student_id: student.id,
      document_type: "COST_ESTIMATE",
    },
  });

  // Fallback to KOSTENVORANSCHLAG if not found
  if (!doc) {
    doc = await prisma.studentDocument.findFirst({
      where: {
        student_id: student.id,
        document_name: { contains: "Kostenvoranschlag" },
      },
    });
  }

  if (!doc) {
    console.log("No COST_ESTIMATE document found");
    return;
  }

  console.log("Found document:", doc.id, doc.document_name);

  // Delete the document
  await prisma.studentDocument.delete({
    where: { id: doc.id },
  });

  console.log("✅ Deleted COST_ESTIMATE document successfully");
}

deleteKostenvoranschlag()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
