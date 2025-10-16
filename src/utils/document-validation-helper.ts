import { BadRequestError } from "@/middleware/appError.js";
import { createServiceMessages } from "@/utils/service-translation-helper.js";
import { canStudentBookAppointments } from "@/services/document-service.js";
import prisma from "@/prismaClient.js";

/**
 * Translate document types using the proper translation system
 */
export function translateDocumentTypes(
  missingDocuments: Array<{ document_type: string }>,
  serviceMessages: ReturnType<typeof createServiceMessages>
): string {
  return missingDocuments
    .map(doc => {
      switch (doc.document_type) {
        case "AUSBILDUNGSVERTRAG":
          return serviceMessages.custom("appointment.training_contract_required");
        case "DATENSCHUTZ":
          return serviceMessages.custom("appointment.data_protection_required");
        case "AGB":
          return serviceMessages.custom("appointment.terms_conditions_required");
        default:
          return doc.document_type;
      }
    })
    .join(", ");
}

/**
 * Comprehensive document validation for student activities
 * Validates that a student has all required documents signed before participating in activities
 */
export async function validateStudentDocumentsForActivity(
  studentId: string,
  activityType: "appointment" | "test_appointment" | "lesson",
  options?: {
    includeStudentName?: boolean;
    customErrorSuffix?: string;
  }
): Promise<void> {
  const { canBook, missingDocuments } = await canStudentBookAppointments(studentId);

  if (!canBook) {
    // Fetch student's language preference and name if needed
    const student = await prisma.student.findUnique({
      where: { id: studentId },
      select: {
        language: true,
        first_name: options?.includeStudentName ? true : false,
        last_name: options?.includeStudentName ? true : false,
      },
    });

    // Use student's language preference, default to German if not set
    const language = student?.language || "de";
    const sm = createServiceMessages(language);

    // Translate document types
    const docTypes = translateDocumentTypes(missingDocuments, sm);

    // Select appropriate error message based on activity type
    let errorKey: string;
    switch (activityType) {
      case "appointment":
        errorKey = "appointment.documents_must_be_signed";
        break;
      case "test_appointment":
        errorKey = "appointment.test_documents_must_be_signed";
        break;
      case "lesson":
        errorKey = "appointment.lesson_documents_must_be_signed";
        break;
      default:
        errorKey = "appointment.documents_must_be_signed";
    }

    // Build error message
    let errorMessage = sm.custom(errorKey, { documentTypes: docTypes });

    // Add student name suffix if requested
    if (options?.includeStudentName && student?.first_name && student?.last_name) {
      errorMessage += ` (Student: ${student.first_name} ${student.last_name})`;
    }

    // Add custom suffix if provided
    if (options?.customErrorSuffix) {
      errorMessage += options.customErrorSuffix;
    }

    throw new BadRequestError(errorMessage);
  }
}

/**
 * Validate multiple students for an activity
 * Validates that all students have required documents signed before participating in activities
 */
export async function validateMultipleStudentsDocumentsForActivity(
  studentIds: string[],
  activityType: "appointment" | "test_appointment" | "lesson"
): Promise<void> {
  // Check each student individually to provide specific error messages
  for (const studentId of studentIds) {
    await validateStudentDocumentsForActivity(studentId, activityType, {
      includeStudentName: true,
    });
  }
}
