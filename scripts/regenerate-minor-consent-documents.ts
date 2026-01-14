/**
 * Script to regenerate consent documents (Einverständniserklärung) for all minor students.
 * This script:
 * 1. Updates all branches with owner_name if not set
 * 2. Finds all minor students (under 18) with consent documents
 * 3. Deletes existing signed documents and signatures
 * 4. Regenerates fresh consent documents
 *
 * Run this script with:
 * pnpm tsx scripts/regenerate-minor-consent-documents.ts
 */

import prisma from "../src/prismaClient.js";
import {
  DocumentType,
  StudentDocumentStatus,
  DocumentTemplateStatus,
} from "@prisma/client";
import { deleteFileService } from "../src/services/db/fahrschule/files-service.js";
import { generateStudentDocument } from "../src/services/document-service.js";

// Default owner name for all branches (German driving school standard)
const DEFAULT_OWNER_NAME = "BA Fahrschule";

/**
 * Calculate if a student is a minor (under 18) based on birthday
 */
function calculateIsMinor(birthday: Date | null): boolean {
  if (!birthday) return false;

  const today = new Date();
  const birthDate = new Date(birthday);

  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();
  const dayDiff = today.getDate() - birthDate.getDate();

  // If birthday hasn't occurred yet this year, subtract 1
  if (monthDiff < 0 || (monthDiff === 0 && dayDiff < 0)) {
    age -= 1;
  }

  return age < 18;
}

interface RegenerationResults {
  total: number;
  success: number;
  failed: number;
  errors: Array<{ studentId: string; studentName: string; error: string }>;
}

async function updateBranchOwnerNames(): Promise<number> {
  console.log("\n📝 Updating branch owner names...");

  // Find branches without owner_name set
  const branchesWithoutOwner = await prisma.branch.findMany({
    where: {
      OR: [{ owner_name: null }, { owner_name: "" }],
      deleted_at: null,
    },
  });

  if (branchesWithoutOwner.length === 0) {
    console.log("   ✅ All branches already have owner_name set");
    return 0;
  }

  // Update branches with default owner name
  const result = await prisma.branch.updateMany({
    where: {
      id: { in: branchesWithoutOwner.map((b) => b.id) },
    },
    data: {
      owner_name: DEFAULT_OWNER_NAME,
    },
  });

  console.log(`   ✅ Updated ${result.count} branches with owner_name: "${DEFAULT_OWNER_NAME}"`);
  return result.count;
}

async function findMinorStudentsWithConsentDocs(): Promise<
  Array<{
    studentId: string;
    studentName: string;
    documentId: string;
    status: StudentDocumentStatus;
    pdfFileId: string | null;
    signatureFileId: string | null;
  }>
> {
  console.log("\n🔍 Finding minor students with consent documents...");

  // Get all students with consent documents
  const studentsWithDocs = await prisma.student.findMany({
    where: {
      deleted_at: null,
      documents: {
        some: {
          document_type: DocumentType.CONSENT_FORM,
          deleted_at: null,
        },
      },
    },
    include: {
      documents: {
        where: {
          document_type: DocumentType.CONSENT_FORM,
          deleted_at: null,
        },
        select: {
          id: true,
          status: true,
          pdf_file_id: true,
          signature_file_id: true,
        },
      },
    },
  });

  // Filter to only minor students
  const minorStudents: Array<{
    studentId: string;
    studentName: string;
    documentId: string;
    status: StudentDocumentStatus;
    pdfFileId: string | null;
    signatureFileId: string | null;
  }> = [];

  for (const student of studentsWithDocs) {
    if (calculateIsMinor(student.birthday)) {
      for (const doc of student.documents) {
        minorStudents.push({
          studentId: student.id,
          studentName: `${student.first_name} ${student.last_name}`,
          documentId: doc.id,
          status: doc.status,
          pdfFileId: doc.pdf_file_id,
          signatureFileId: doc.signature_file_id,
        });
      }
    }
  }

  console.log(`   Found ${minorStudents.length} consent documents for minor students`);
  return minorStudents;
}

async function deleteDocumentAndFiles(
  documentId: string,
  pdfFileId: string | null,
  signatureFileId: string | null
): Promise<void> {
  // Delete signature file if exists
  if (signatureFileId) {
    try {
      await deleteFileService(signatureFileId);
    } catch (error) {
      console.warn(`   ⚠️ Could not delete signature file ${signatureFileId}: ${error}`);
    }
  }

  // Delete PDF file if exists
  if (pdfFileId) {
    try {
      await deleteFileService(pdfFileId);
    } catch (error) {
      console.warn(`   ⚠️ Could not delete PDF file ${pdfFileId}: ${error}`);
    }
  }

  // Delete the document record
  await prisma.studentDocument.delete({
    where: { id: documentId },
  });
}

async function regenerateConsentDocument(
  studentId: string,
  templateId: string
): Promise<void> {
  await generateStudentDocument({
    student_id: studentId,
    template_id: templateId,
    variables_data: {},
    language: "de",
  });
}

async function main() {
  console.log("🚀 Starting consent document regeneration for minors...");
  console.log("=".repeat(60));

  const results: RegenerationResults = {
    total: 0,
    success: 0,
    failed: 0,
    errors: [],
  };

  try {
    // Step 1: Update branch owner names
    await updateBranchOwnerNames();

    // Step 2: Find the active consent form template
    const consentTemplate = await prisma.documentTemplate.findFirst({
      where: {
        document_type: DocumentType.CONSENT_FORM,
        status: DocumentTemplateStatus.ACTIVE,
        deleted_at: null,
      },
    });

    if (!consentTemplate) {
      console.error("❌ No active consent form template found!");
      process.exit(1);
    }

    console.log(`\n📋 Using template: "${consentTemplate.name}" (ID: ${consentTemplate.id})`);

    // Step 3: Find all minor students with consent documents
    const minorDocs = await findMinorStudentsWithConsentDocs();
    results.total = minorDocs.length;

    if (minorDocs.length === 0) {
      console.log("\n✅ No consent documents found for minor students. Nothing to regenerate.");
      process.exit(0);
    }

    // Step 4: Process each document
    console.log("\n🔄 Regenerating documents...");
    console.log("-".repeat(60));

    for (const doc of minorDocs) {
      try {
        console.log(`\n   Processing: ${doc.studentName} (${doc.studentId})`);
        console.log(`   - Document ID: ${doc.documentId}`);
        console.log(`   - Current Status: ${doc.status}`);

        // Delete existing document and files
        console.log(`   - Deleting existing document and files...`);
        await deleteDocumentAndFiles(doc.documentId, doc.pdfFileId, doc.signatureFileId);

        // Generate new document
        console.log(`   - Generating new consent document...`);
        await regenerateConsentDocument(doc.studentId, consentTemplate.id);

        console.log(`   ✅ Successfully regenerated document for ${doc.studentName}`);
        results.success++;
      } catch (error: any) {
        console.error(`   ❌ Failed for ${doc.studentName}: ${error.message}`);
        results.failed++;
        results.errors.push({
          studentId: doc.studentId,
          studentName: doc.studentName,
          error: error.message,
        });
      }
    }

    // Summary
    console.log("\n" + "=".repeat(60));
    console.log("✨ REGENERATION SUMMARY");
    console.log("=".repeat(60));
    console.log(`\n📊 Results:`);
    console.log(`   Total documents: ${results.total}`);
    console.log(`   ✅ Successfully regenerated: ${results.success}`);
    console.log(`   ❌ Failed: ${results.failed}`);

    if (results.errors.length > 0) {
      console.log("\n⚠️ Errors:");
      results.errors.forEach(({ studentName, studentId, error }) => {
        console.log(`   - ${studentName} (${studentId}): ${error}`);
      });
    }

    process.exit(results.failed > 0 ? 1 : 0);
  } catch (error) {
    console.error("❌ Fatal error:", error);
    process.exit(1);
  }
}

main();
