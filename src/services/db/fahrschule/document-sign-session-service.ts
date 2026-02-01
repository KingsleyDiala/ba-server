import jwt from "jsonwebtoken";
import { v4 as uuidv4 } from "uuid";
import prisma from "../../../prismaClient.js";
import { env } from "../../../config/env.js";
import { BadRequestError, NotFoundError, UnauthorizedError } from "../../../middleware/appError.js";
import { serviceMessages } from "../../../utils/service-translation-helper.js";
import { DocumentSignSessionStatus } from "@prisma/client";
import { getFileSignedUrl } from "../../files/signedUrlService.js";
import { getAllSignaturePlaceholders } from "../../pdf-signature-service.js";

/**
 * Calculate if a student is a minor based on their birthday
 * @param birthday - Birthday string in format "DD.MM.YYYY"
 * @returns true if student is under 18
 */
function calculateIsMinor(birthday: string | null | undefined): boolean {
  if (!birthday) {
    return false;
  }

  // Parse German date format "DD.MM.YYYY"
  const parts = birthday.split(".");
  if (parts.length !== 3) {
    return false;
  }

  const day = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10) - 1; // JS months are 0-indexed
  const year = parseInt(parts[2], 10);

  if (isNaN(day) || isNaN(month) || isNaN(year)) {
    return false;
  }

  const birthDate = new Date(year, month, day);
  const today = new Date();

  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();

  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }

  return age < 18;
}

// Token expiry: 20 minutes - enough time to review and sign multiple documents
const SESSION_TOKEN_EXPIRY = "20m";
const SESSION_TOKEN_EXPIRY_MS = 20 * 60 * 1000;

/**
 * JWT Payload for document sign session token
 */
interface DocumentSignSessionTokenPayload {
  session_id: string;
  student_id: string;
  jti: string; // Unique token identifier
  type: "document_sign";
  iat?: number;
  exp?: number;
}

/**
 * Create a document sign session and return the JWT token
 *
 * @param student_id - ID of the student who will sign documents
 * @param issued_by - Account ID of the user creating this session
 * @param branch_id - Optional branch ID (will use student's branch if not provided)
 * @param document_ids - Optional array of specific document IDs to sign
 * @returns JWT token and session data
 */
export async function createDocumentSignSession(params: {
  student_id: string;
  issued_by: string;
  branch_id?: string;
  document_ids?: string[];
}) {
  const { student_id, issued_by, document_ids = [] } = params;
  let { branch_id } = params;

  // Verify student exists and get their branch if not provided
  const student = await prisma.student.findFirst({
    where: { id: student_id, deleted_at: null },
    include: {
      branch: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  });

  if (!student) {
    throw new NotFoundError(serviceMessages.student.notFound());
  }

  // Use student's branch if branch_id not provided
  if (!branch_id) {
    if (!student.branch_id) {
      throw new BadRequestError("Student has no branch assigned");
    }
    branch_id = student.branch_id;
  }

  // Verify branch exists
  const branch = await prisma.branch.findFirst({
    where: { id: branch_id, deleted_at: null },
  });

  if (!branch) {
    throw new NotFoundError(serviceMessages.branch.notFound());
  }

  // Generate unique JTI for this session
  const jti = uuidv4();

  // Calculate expiration time
  const now = new Date();
  const expires_at = new Date(now.getTime() + SESSION_TOKEN_EXPIRY_MS);

  // Create session in database
  const session = await prisma.documentSignSession.create({
    data: {
      student_id,
      issued_by,
      branch_id,
      document_ids,
      jti,
      status: DocumentSignSessionStatus.ACTIVE,
      expires_at,
    },
    include: {
      student: {
        select: {
          id: true,
          first_name: true,
          last_name: true,
          email: true,
        },
      },
      branch: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  });

  // Generate JWT token
  const payload: DocumentSignSessionTokenPayload = {
    session_id: session.id,
    student_id,
    jti,
    type: "document_sign",
  };

  const token = jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: SESSION_TOKEN_EXPIRY,
  });

  return {
    token,
    session: {
      id: session.id,
      student: session.student,
      branch: session.branch,
      expires_at: session.expires_at,
      document_ids: session.document_ids,
    },
  };
}

/**
 * Validate a document sign session token and mark it as IN_USE
 *
 * @param token - JWT token to validate
 * @returns Session data if valid
 */
export async function validateAndConsumeToken(token: string) {
  // Verify JWT signature and expiry
  let payload: DocumentSignSessionTokenPayload;
  try {
    payload = jwt.verify(token, env.JWT_SECRET) as DocumentSignSessionTokenPayload;
  } catch (_error) {
    throw new UnauthorizedError(serviceMessages.auth.invalidToken());
  }

  // Verify token type
  if (payload.type !== "document_sign") {
    throw new UnauthorizedError(serviceMessages.auth.invalidTokenType());
  }

  // Find session in database
  const session = await prisma.documentSignSession.findFirst({
    where: {
      id: payload.session_id,
      jti: payload.jti,
      student_id: payload.student_id,
    },
    include: {
      student: {
        select: {
          id: true,
          first_name: true,
          last_name: true,
          email: true,
          branch_id: true,
        },
      },
      branch: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  });

  if (!session) {
    throw new NotFoundError(serviceMessages.auth.sessionNotFound());
  }

  // Check if already used
  if (session.status === DocumentSignSessionStatus.USED) {
    throw new BadRequestError(
      "This signing session has already been completed. Please scan a new QR code to start a new signing session."
    );
  }

  // Check if invalidated
  if (session.status === DocumentSignSessionStatus.INVALIDATED) {
    throw new BadRequestError(
      "This signing session has been cancelled. Please scan a new QR code to start a new signing session."
    );
  }

  // Check if expired (manual check in case of clock skew)
  if (new Date() > session.expires_at) {
    // Mark as expired
    await prisma.documentSignSession.update({
      where: { id: session.id },
      data: { status: DocumentSignSessionStatus.EXPIRED },
    });
    throw new UnauthorizedError(serviceMessages.auth.sessionExpired());
  }

  // Mark session as IN_USE and record access time
  const updatedSession = await prisma.documentSignSession.update({
    where: { id: session.id },
    data: {
      status: DocumentSignSessionStatus.IN_USE,
      accessed_at: new Date(),
    },
    include: {
      student: {
        select: {
          id: true,
          first_name: true,
          last_name: true,
          email: true,
          branch_id: true,
          birthday: true,
        },
      },
      branch: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  });

  // Get guardians linked to this student via ContactGuardianLink
  const guardianLinks = await prisma.contactGuardianLink.findMany({
    where: {
      student_id: updatedSession.student_id,
    },
    include: {
      contact: {
        select: {
          id: true,
          first_name: true,
          last_name: true,
        },
      },
    },
    orderBy: {
      is_primary: "desc",
    },
  });

  const guardians = guardianLinks.map(link => ({
    id: link.contact_id,
    first_name: link.contact.first_name,
    last_name: link.contact.last_name,
    relationship: link.relationship_type,
  }));

  return {
    session: updatedSession,
    student: updatedSession.student,
    branch: updatedSession.branch,
    guardians,
  };
}

/**
 * Get documents for a sign session with pre-signed S3 URLs
 *
 * @param session_id - Document sign session ID
 * @returns List of documents with download URLs
 */
export async function getDocumentsForSignSession(session_id: string) {
  const session = await prisma.documentSignSession.findUnique({
    where: { id: session_id },
  });

  if (!session) {
    throw new NotFoundError(serviceMessages.auth.sessionNotFound());
  }

  // Build query to get documents
  const whereClause: any = {
    student_id: session.student_id,
    deleted_at: null,
    archived_at: null, // Archived documents should never be shown for signing
    // Only show documents that are ready for viewing/signing
    // Exclude DRAFT (not ready), ARCHIVED, and EXPIRED documents
    status: { in: ["GENERATED", "SIGNED", "COMPLETED"] },
  };

  // If specific documents were requested, filter by those IDs
  if (session.document_ids && session.document_ids.length > 0) {
    whereClause.id = { in: session.document_ids };
  }
  // Otherwise, show ALL documents for the student (viewable)
  // The UI will determine which ones are signable based on signature counts

  const documents = await prisma.studentDocument.findMany({
    where: whereClause,
    include: {
      pdf_file: true,
      student: true, // Include student to check for guardians
      template: {
        include: {
          template_versions: {
            where: { is_active: true },
            take: 1,
          },
        },
      },
    },
    orderBy: { created_at: "desc" },
  });

  // Generate pre-signed URLs for each document and calculate signature counts
  const documentsWithUrls = await Promise.all(
    documents.map(async doc => {
      let downloadUrl: string | null = null;

      if (doc.pdf_file) {
        try {
          downloadUrl = await getFileSignedUrl(doc.pdf_file.id, 300); // 5 minutes
        } catch (error) {
          console.error(`Failed to generate signed URL for document ${doc.id}:`, error);
        }
      }

      // Calculate signature counts based on template placeholders
      // Using the same logic as getDocumentSignatureStatus for consistency with web panel
      let requiredSignaturesCount = 0;
      let completedSignaturesCount = 0;

      if (doc.signature_required) {
        // Get active template version content
        const activeVersion = doc.template?.template_versions?.[0];
        const templateContent = activeVersion?.template_content || doc.template?.template_content;

        // Check if student is a minor - guardian signatures only required for minors
        const isMinor = calculateIsMinor(doc.student?.birthday);

        // Check if student has guardians (only relevant if student is a minor)
        const hasGuardian1 = isMinor && Boolean(doc.student?.guardian_name);
        const hasGuardian2 = isMinor && Boolean(doc.student?.second_guardian_name);

        if (templateContent) {
          try {
            // Get all signature placeholders from the template
            const placeholders = getAllSignaturePlaceholders(templateContent as any);

            // Count required signatures based on UNIQUE placeholder types
            // Templates may have multiple placeholders of the same type, but we only track
            // one signature per type (student, guardian1, guardian2)
            // drivingSchool is auto-embedded, not user-signable
            // Guardian signatures only required if student is a minor AND has a guardian
            const countedTypes = new Set<string>();
            for (const placeholder of placeholders) {
              if (placeholder.type === "student" && !countedTypes.has("student")) {
                countedTypes.add("student");
                requiredSignaturesCount++;
              } else if (
                (placeholder.type === "guardian1" || placeholder.type === "guardian") &&
                hasGuardian1 &&
                !countedTypes.has("guardian1")
              ) {
                // Guardian1 only required if student is a minor AND has a guardian
                countedTypes.add("guardian1");
                requiredSignaturesCount++;
              } else if (
                placeholder.type === "guardian2" &&
                hasGuardian2 &&
                !countedTypes.has("guardian2")
              ) {
                // Guardian2 only required if student is a minor AND has a second guardian
                countedTypes.add("guardian2");
                requiredSignaturesCount++;
              }
              // drivingSchool placeholders are NOT counted - they're auto-embedded
            }
          } catch (error) {
            // Fallback: if signature is required but can't parse template, assume 1
            console.warn(`Failed to parse template placeholders for document ${doc.id}:`, error);
            requiredSignaturesCount = 1;
          }
        } else {
          // No template content, but signature is required - assume at least 1
          requiredSignaturesCount = 1;
        }

        // Count completed signatures based on signature file IDs (same as getDocumentSignatureStatus)
        if (doc.student_signature_file_id) {
          completedSignaturesCount++;
        }
        if (doc.guardian1_signature_file_id) {
          completedSignaturesCount++;
        }
        if (doc.guardian2_signature_file_id) {
          completedSignaturesCount++;
        }
        // Also check legacy signature_file_id if student_signature_file_id is not set
        if (!doc.student_signature_file_id && doc.signature_file_id) {
          completedSignaturesCount++;
        }
      }

      return {
        id: doc.id,
        document_name: doc.document_name,
        document_type: doc.document_type,
        status: doc.status,
        generated_at: doc.generated_at,
        signed_at: doc.signed_at,
        student_signed_at: doc.student_signed_at,
        signature_required: doc.signature_required,
        required_signatures_count: requiredSignaturesCount,
        completed_signatures_count: completedSignaturesCount,
        template: doc.template
          ? {
              id: doc.template.id,
              name: doc.template.name,
              document_type: doc.template.document_type,
            }
          : null,
        download_url: downloadUrl,
        has_pdf: !!doc.pdf_file,
      };
    })
  );

  return {
    documents: documentsWithUrls,
    session: {
      id: session.id,
      expires_at: session.expires_at,
      status: session.status,
    },
  };
}

/**
 * Mark a session as USED after documents are signed
 *
 * @param session_id - Document sign session ID
 */
export async function markSessionAsUsed(session_id: string) {
  const session = await prisma.documentSignSession.findUnique({
    where: { id: session_id },
  });

  if (!session) {
    throw new NotFoundError(serviceMessages.auth.sessionNotFound());
  }

  await prisma.documentSignSession.update({
    where: { id: session_id },
    data: {
      status: DocumentSignSessionStatus.USED,
      used_at: new Date(),
    },
  });

  return { success: true };
}

/**
 * Invalidate a session (for security or manual cancellation)
 *
 * @param session_id - Document sign session ID
 */
export async function invalidateSession(session_id: string) {
  const session = await prisma.documentSignSession.findUnique({
    where: { id: session_id },
  });

  if (!session) {
    throw new NotFoundError(serviceMessages.auth.sessionNotFound());
  }

  await prisma.documentSignSession.update({
    where: { id: session_id },
    data: {
      status: DocumentSignSessionStatus.INVALIDATED,
      invalidated_at: new Date(),
    },
  });

  return { success: true };
}

/**
 * Calculate signature counts for a single document
 * Used by sign controller to return complete signature status
 *
 * @param documentId - Document ID
 * @returns Object with required and completed signature counts
 */
export async function getDocumentSignatureCounts(documentId: string): Promise<{
  required_signatures_count: number;
  completed_signatures_count: number;
}> {
  const doc = await prisma.studentDocument.findUnique({
    where: { id: documentId },
    include: {
      student: true,
      template: {
        include: {
          template_versions: {
            where: { is_active: true },
            take: 1,
          },
        },
      },
    },
  });

  if (!doc) {
    return { required_signatures_count: 0, completed_signatures_count: 0 };
  }

  let requiredSignaturesCount = 0;
  let completedSignaturesCount = 0;

  if (doc.signature_required) {
    // Get active template version content
    const activeVersion = doc.template?.template_versions?.[0];
    const templateContent = activeVersion?.template_content || doc.template?.template_content;

    // Check if student is a minor - guardian signatures only required for minors
    const isMinor = calculateIsMinor(doc.student?.birthday);

    // Check if student has guardians (only relevant if student is a minor)
    const hasGuardian1 = isMinor && Boolean(doc.student?.guardian_name);
    const hasGuardian2 = isMinor && Boolean(doc.student?.second_guardian_name);

    if (templateContent) {
      try {
        // Get all signature placeholders from the template
        const placeholders = getAllSignaturePlaceholders(templateContent as any);

        // Count required signatures based on UNIQUE placeholder types
        // Templates may have multiple placeholders of the same type, but we only track
        // one signature per type (student, guardian1, guardian2)
        // Guardian signatures only required if student is a minor AND has a guardian
        const countedTypes = new Set<string>();
        for (const placeholder of placeholders) {
          if (placeholder.type === "student" && !countedTypes.has("student")) {
            countedTypes.add("student");
            requiredSignaturesCount++;
          } else if (
            (placeholder.type === "guardian1" || placeholder.type === "guardian") &&
            hasGuardian1 &&
            !countedTypes.has("guardian1")
          ) {
            countedTypes.add("guardian1");
            requiredSignaturesCount++;
          } else if (
            placeholder.type === "guardian2" &&
            hasGuardian2 &&
            !countedTypes.has("guardian2")
          ) {
            countedTypes.add("guardian2");
            requiredSignaturesCount++;
          }
          // drivingSchool placeholders are NOT counted - they're auto-embedded
        }
      } catch (error) {
        console.warn(`Failed to parse template placeholders for document ${doc.id}:`, error);
        requiredSignaturesCount = 1;
      }
    } else {
      requiredSignaturesCount = 1;
    }

    // Count completed signatures based on signature file IDs
    if (doc.student_signature_file_id) {
      completedSignaturesCount++;
    }
    if (doc.guardian1_signature_file_id) {
      completedSignaturesCount++;
    }
    if (doc.guardian2_signature_file_id) {
      completedSignaturesCount++;
    }
    if (!doc.student_signature_file_id && doc.signature_file_id) {
      completedSignaturesCount++;
    }
  }

  return {
    required_signatures_count: requiredSignaturesCount,
    completed_signatures_count: completedSignaturesCount,
  };
}

/**
 * Cleanup expired sessions (for cron job)
 * Marks sessions as EXPIRED if they passed expiry time
 */
export async function cleanupExpiredSessions() {
  const now = new Date();

  const result = await prisma.documentSignSession.updateMany({
    where: {
      expires_at: { lt: now },
      status: { in: [DocumentSignSessionStatus.ACTIVE, DocumentSignSessionStatus.IN_USE] },
    },
    data: {
      status: DocumentSignSessionStatus.EXPIRED,
    },
  });

  console.log(`Cleaned up ${result.count} expired document sign sessions`);

  return { expired_count: result.count };
}
