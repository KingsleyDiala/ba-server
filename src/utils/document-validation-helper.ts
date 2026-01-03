import { BadRequestError } from "@/middleware/appError.js";
import { createServiceMessages } from "@/utils/service-translation-helper.js";
import { canStudentBookAppointments } from "@/services/document-service.js";
import prisma from "@/prismaClient.js";

/**
 * Translate document types using the proper translation system
 * Handles both old German enum values and new English enum values
 */
export function translateDocumentTypes(
  missingDocuments: Array<{ document_type: string }>,
  serviceMessages: ReturnType<typeof createServiceMessages>
): string {
  return missingDocuments
    .map(doc => {
      switch (doc.document_type) {
        // Current English enum values (from DocumentType enum)
        case "TRAINING_CONTRACT":
          return serviceMessages.custom("appointment.training_contract_required");
        case "DATA_PROTECTION":
          return serviceMessages.custom("appointment.data_protection_required");
        case "TERMS_AND_CONDITIONS":
          return serviceMessages.custom("appointment.terms_conditions_required");
        case "TRAINING_CERTIFICATE":
          return serviceMessages.custom("appointment.training_certificate_required");
        case "EXAM_APPLICATION":
          return serviceMessages.custom("appointment.exam_application_required");
        case "CONSENT_FORM":
          return serviceMessages.custom("appointment.consent_form_required");
        case "COST_ESTIMATE":
          return serviceMessages.custom("appointment.cost_estimate_required");
        case "INVOICE":
          return serviceMessages.custom("appointment.invoice_required");
        case "CERTIFICATE":
          return serviceMessages.custom("appointment.certificate_required");
        case "OTHER":
          return serviceMessages.custom("appointment.other_document_required");
        // Old German enum values (legacy support)
        case "AUSBILDUNGSVERTRAG":
          return serviceMessages.custom("appointment.training_contract_required");
        case "DATENSCHUTZ":
          return serviceMessages.custom("appointment.data_protection_required");
        case "AGB":
          return serviceMessages.custom("appointment.terms_conditions_required");
        default:
          // For any unknown document type, return the raw value as fallback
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
    /** Language for error messages. If not provided, uses student's language preference or defaults to German */
    language?: string;
  }
): Promise<void> {
  const { canBook, missingDocuments } = await canStudentBookAppointments(studentId);

  if (!canBook) {
    // Fetch student's name if needed (only when includeStudentName is true)
    const student = options?.includeStudentName
      ? await prisma.student.findUnique({
          where: { id: studentId },
          select: {
            first_name: true,
            last_name: true,
          },
        })
      : null;

    // Use provided language, or default to German
    const language = options?.language || "de";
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
  activityType: "appointment" | "test_appointment" | "lesson",
  language: string = "de"
): Promise<void> {
  // Check each student individually to provide specific error messages
  for (const studentId of studentIds) {
    await validateStudentDocumentsForActivity(studentId, activityType, {
      includeStudentName: true,
      language,
    });
  }
}
