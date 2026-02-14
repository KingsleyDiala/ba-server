/**
 * Script to HARD DELETE all existing consent form documents and their signatures
 * Then regenerate fresh consent forms for all students with proper PDFs
 *
 * Run with: npx tsx prisma/clean-consent-docs.ts
 *
 * IMPORTANT: This script imports the document service directly and generates
 * proper PDFs with all templates rendered, just like when a new student is registered.
 */

import { PrismaClient, DocumentType, DocumentTemplateStatus } from "@prisma/client";
import { generateStudentDocument } from "../src/services/document-service.js";

const prisma = new PrismaClient();

async function cleanAndRegenerateConsentDocs() {
  console.log("🧹 Starting consent document cleanup and regeneration...\n");

  try {
    // Step 1: Find all consent form documents (including soft-deleted ones)
    const consentDocs = await prisma.studentDocument.findMany({
      where: {
        document_type: DocumentType.CONSENT_FORM,
      },
      select: {
        id: true,
        student_id: true,
        pdf_file_id: true,
        signature_file_id: true,
        student_signature_file_id: true,
        guardian1_signature_file_id: true,
        guardian2_signature_file_id: true,
      },
    });

    console.log(`📄 Found ${consentDocs.length} consent form documents to delete\n`);

    // Collect all file IDs to delete
    const fileIdsToDelete: string[] = [];
    for (const doc of consentDocs) {
      if (doc.pdf_file_id) fileIdsToDelete.push(doc.pdf_file_id);
      if (doc.signature_file_id) fileIdsToDelete.push(doc.signature_file_id);
      if (doc.student_signature_file_id) fileIdsToDelete.push(doc.student_signature_file_id);
      if (doc.guardian1_signature_file_id) fileIdsToDelete.push(doc.guardian1_signature_file_id);
      if (doc.guardian2_signature_file_id) fileIdsToDelete.push(doc.guardian2_signature_file_id);
    }

    console.log(`🗑️  Collected ${fileIdsToDelete.length} files to delete\n`);

    // Step 2: Hard delete the student documents first (to avoid FK constraints)
    const deleteDocsResult = await prisma.studentDocument.deleteMany({
      where: {
        document_type: DocumentType.CONSENT_FORM,
      },
    });

    console.log(`✅ Hard deleted ${deleteDocsResult.count} consent form documents\n`);

    // Step 3: Hard delete associated files
    if (fileIdsToDelete.length > 0) {
      const deleteFilesResult = await prisma.file.deleteMany({
        where: {
          id: { in: fileIdsToDelete },
        },
      });
      console.log(`✅ Hard deleted ${deleteFilesResult.count} associated files\n`);
    }

    console.log("🎉 Cleanup complete!\n");
    console.log("📝 Now regenerating consent forms for all active students with proper PDFs...\n");

    // Step 4: Find all active students (status can be "ACTIVE" or "Aktiv" depending on locale)
    const students = await prisma.student.findMany({
      where: {
        deleted_at: null,
        status: { in: ["ACTIVE", "Aktiv"] },
      },
      select: {
        id: true,
        first_name: true,
        last_name: true,
      },
    });

    console.log(`👥 Found ${students.length} active students\n`);

    // Step 5: Find the active consent form template
    const consentTemplate = await prisma.documentTemplate.findFirst({
      where: {
        document_type: DocumentType.CONSENT_FORM,
        status: DocumentTemplateStatus.ACTIVE,
        deleted_at: null,
      },
      select: {
        id: true,
        name: true,
        version: true,
      },
    });

    if (!consentTemplate) {
      console.log("⚠️  No active consent form template found. Skipping regeneration.\n");
      console.log("Please create an active consent form template first.\n");
      return;
    }

    console.log(`📋 Using template: ${consentTemplate.name} (v${consentTemplate.version})\n`);

    // Step 6: Regenerate consent forms for each student using the document service
    // This will generate proper PDFs with all variables populated
    let successCount = 0;
    let errorCount = 0;
    let skippedCount = 0;

    console.log("\n📄 Generating documents with PDFs...\n");

    for (const student of students) {
      try {
        // Check if student already has a consent form (shouldn't happen after cleanup, but safety check)
        const existingDoc = await prisma.studentDocument.findFirst({
          where: {
            student_id: student.id,
            template_id: consentTemplate.id,
            document_type: DocumentType.CONSENT_FORM,
          },
        });

        if (existingDoc) {
          console.log(`⏭️  Skipping ${student.first_name} ${student.last_name} - already has consent form`);
          skippedCount++;
          continue;
        }

        // Generate consent form using the document service
        // This creates the PDF properly, just like when a student is registered
        const generatedDoc = await generateStudentDocument({
          student_id: student.id,
          template_id: consentTemplate.id,
          variables_data: {},
          language: "de",
        });

        successCount++;
        console.log(
          `✅ Generated consent form for ${student.first_name} ${student.last_name} (status: ${generatedDoc.status})`
        );
      } catch (error: any) {
        errorCount++;
        console.error(
          `❌ Failed to generate consent form for ${student.first_name} ${student.last_name}:`,
          error.message || error
        );
      }
    }

    console.log(`\n📊 Regeneration Summary:`);
    console.log(`   ✅ Success: ${successCount}`);
    console.log(`   ⏭️  Skipped: ${skippedCount}`);
    console.log(`   ❌ Errors: ${errorCount}`);
    console.log(`\n🎉 Done! Consent forms have been regenerated with PDFs for all students.\n`);
  } catch (error) {
    console.error("❌ Error during cleanup:", error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

// Run the cleanup and regeneration
cleanAndRegenerateConsentDocs()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
