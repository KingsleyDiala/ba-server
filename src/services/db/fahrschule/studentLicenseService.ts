/**
 * Student License Service
 *
 * Service for managing student license-related data:
 * - Existing licenses (licenses student already holds)
 * - Compliance documents (First Aid, Eye Test, Medical, Photo)
 * - Exams (Theory and Practical)
 * - License applications (Führerscheinantrag)
 */

import prisma from "@/prismaClient.js";
import { env } from "@/config/env.js";
import type {
  LicenseVerificationStatus,
  ComplianceDocumentType,
  ComplianceDocumentStatus,
  ExamType,
  ExamResult,
  ApplicationStatus,
  Prisma,
} from "@prisma/client";
import type { UploadedFile } from "express-fileupload";
import { performFullValidation } from "./licenseValidationService.js";
import { uploadWithCleanup, robustDeleteFile } from "@/services/files/robustFileOps.js";

// ============================================================================
// Student Existing Licenses
// ============================================================================

/**
 * Get all existing licenses for a student
 */
export async function getStudentExistingLicenses(studentId: string, _language?: string) {
  return prisma.studentExistingLicense.findMany({
    where: {
      student_id: studentId,
      deleted_at: null,
    },
    include: {
      class: true,
      file: true,
      verifier: {
        select: {
          id: true,
          email: true,
        },
      },
    },
    orderBy: { created_at: "desc" },
  });
}

/**
 * Get a single existing license
 */
export async function getStudentExistingLicenseById(id: string) {
  return prisma.studentExistingLicense.findFirst({
    where: {
      id,
      deleted_at: null,
    },
    include: {
      class: true,
      file: true,
      verifier: {
        select: {
          id: true,
          email: true,
        },
      },
    },
  });
}

interface CreateExistingLicenseData {
  student_id: string;
  class_id: string;
  license_number?: string | null;
  issue_date: Date;
  expiry_date?: Date | null;
  issuing_authority?: string | null;
  is_bf17?: boolean;
  restrictions?: string | null;
  file_id?: string | null;
  proof_file?: UploadedFile; // Optional file upload for proof document
}

/**
 * Create a new existing license record
 * If a rejected license already exists for this student/class, it will be updated instead
 * Accepts either file_id (already uploaded) or proof_file (to be uploaded)
 */
export async function createStudentExistingLicense(
  data: CreateExistingLicenseData,
  verifierId?: string
) {
  // Handle file upload if proof_file is provided (to private bucket for sensitive documents)
  let fileId = data.file_id;
  if (data.proof_file && !fileId) {
    fileId = await uploadWithCleanup(data.proof_file, {
      bucket: env.AWS_S3_PRIVATE_BUCKET_NAME,
    });
  }

  // Check if license already exists for this student/class
  const existing = await prisma.studentExistingLicense.findFirst({
    where: {
      student_id: data.student_id,
      class_id: data.class_id,
      deleted_at: null,
    },
  });

  if (existing) {
    // If the existing license was rejected, allow re-submission by updating it
    if (existing.status === "REJECTED") {
      return prisma.studentExistingLicense.update({
        where: { id: existing.id },
        data: {
          license_number: data.license_number,
          issue_date: data.issue_date,
          expiry_date: data.expiry_date,
          issuing_authority: data.issuing_authority,
          is_bf17: data.is_bf17 ?? false,
          restrictions: data.restrictions,
          file_id: fileId,
          status: "PENDING", // Reset to pending for re-verification
          rejection_reason: null, // Clear previous rejection reason
          verified_by: null,
          verified_at: null,
        },
        include: {
          class: true,
          file: true,
        },
      });
    }
    throw new Error("License for this class already exists for this student");
  }

  return prisma.studentExistingLicense.create({
    data: {
      student_id: data.student_id,
      class_id: data.class_id,
      license_number: data.license_number,
      issue_date: data.issue_date,
      expiry_date: data.expiry_date,
      issuing_authority: data.issuing_authority,
      is_bf17: data.is_bf17 ?? false,
      restrictions: data.restrictions,
      file_id: fileId,
      status: "PENDING",
      verified_by: verifierId,
      verified_at: verifierId ? new Date() : null,
    },
    include: {
      class: true,
      file: true,
    },
  });
}

interface UpdateExistingLicenseData {
  license_number?: string | null;
  issue_date?: Date;
  expiry_date?: Date | null;
  issuing_authority?: string | null;
  is_bf17?: boolean;
  restrictions?: string | null;
  file_id?: string | null;
  proof_file?: UploadedFile; // Optional file upload for proof document
  status?: LicenseVerificationStatus;
  rejection_reason?: string | null;
}

/**
 * Update an existing license
 * If updated by a non-trusted role (not admin/manager/owner/super_admin),
 * the status resets to PENDING for re-verification
 * Accepts either file_id (already uploaded) or proof_file (to be uploaded)
 */
export async function updateStudentExistingLicense(
  id: string,
  data: UpdateExistingLicenseData,
  updaterId?: string,
  verifierId?: string
) {
  const existing = await prisma.studentExistingLicense.findFirst({
    where: { id, deleted_at: null },
  });

  if (!existing) {
    throw new Error("License not found");
  }

  // Track old file for cleanup if being replaced
  const oldFileId = existing.file_id;

  // Handle file upload if proof_file is provided (to private bucket for sensitive documents)
  let fileId = data.file_id;
  if (data.proof_file && fileId === undefined) {
    fileId = await uploadWithCleanup(data.proof_file, {
      bucket: env.AWS_S3_PRIVATE_BUCKET_NAME,
    });
  }

  // Determine if we need to delete the old file after update
  const shouldDeleteOldFile = oldFileId && fileId && fileId !== oldFileId;

  // Check if updater is a trusted role
  const trustedRoles = ["admin", "manager", "owner", "super_admin"];
  let isTrustedRole = false;

  if (updaterId) {
    const updaterRoles = await prisma.accountRole.findMany({
      where: {
        account_id: updaterId,
        deleted_at: null,
      },
      include: {
        role: { select: { name: true } },
      },
    });
    isTrustedRole = updaterRoles.some(ar => trustedRoles.includes(ar.role.name));
  }

  const updateData: Prisma.StudentExistingLicenseUpdateInput = {
    license_number: data.license_number,
    issue_date: data.issue_date,
    expiry_date: data.expiry_date,
    issuing_authority: data.issuing_authority,
    is_bf17: data.is_bf17,
    restrictions: data.restrictions,
    status: data.status,
    rejection_reason: data.rejection_reason,
  };

  // Handle file relation update
  if (fileId !== undefined) {
    if (fileId) {
      updateData.file = { connect: { id: fileId } };
    } else {
      updateData.file = { disconnect: true };
    }
  }

  // If updated by non-trusted role, reset to PENDING for re-verification
  // (unless they're not changing any license data fields)
  const isChangingLicenseData =
    data.license_number !== undefined ||
    data.issue_date !== undefined ||
    data.expiry_date !== undefined ||
    data.issuing_authority !== undefined ||
    data.is_bf17 !== undefined ||
    data.restrictions !== undefined ||
    fileId !== undefined ||
    data.proof_file !== undefined;

  if (!isTrustedRole && isChangingLicenseData && existing.status === "VERIFIED") {
    updateData.status = "PENDING";
    updateData.verifier = { disconnect: true };
    updateData.verified_at = null;
    updateData.rejection_reason = null;
  }

  // If status is being changed by a trusted role and verifier is provided
  if (data.status && verifierId && isTrustedRole) {
    updateData.verifier = { connect: { id: verifierId } };
    updateData.verified_at = new Date();
  }

  const updatedLicense = await prisma.studentExistingLicense.update({
    where: { id },
    data: updateData,
    include: {
      class: true,
      file: true,
    },
  });

  // Delete old file from S3 and database after successful update
  if (shouldDeleteOldFile && oldFileId) {
    try {
      await robustDeleteFile(oldFileId);
    } catch (error) {
      // Log error but don't fail the update - old file cleanup is not critical
      console.error(`Failed to delete old proof file ${oldFileId}:`, error);
    }
  }

  return updatedLicense;
}

/**
 * Soft delete an existing license
 * Prevents deletion if the student is enrolled in a class that depends on this license
 */
export async function deleteStudentExistingLicense(id: string, _language?: string) {
  const existing = await prisma.studentExistingLicense.findFirst({
    where: { id, deleted_at: null },
    include: {
      class: true,
      student: {
        include: {
          classes: {
            where: { deleted_at: null },
            select: { id: true, name: true },
          },
        },
      },
    },
  });

  if (!existing) {
    throw new Error("License not found");
  }

  // Check if any of the student's enrolled classes require this license as a prerequisite
  if (existing.student.classes.length > 0) {
    const dependentClasses = await prisma.licensePrerequisite.findMany({
      where: {
        required_class_id: existing.class_id,
        target_class_id: { in: existing.student.classes.map(c => c.id) },
        is_active: true,
        deleted_at: null,
      },
      include: {
        target_class: { select: { name: true } },
      },
    });

    if (dependentClasses.length > 0) {
      const dependentClassNames = dependentClasses.map(d => d.target_class.name).join(", ");
      throw new Error(
        `Cannot delete this license. The student is enrolled in class(es) that require it: ${dependentClassNames}`
      );
    }
  }

  return prisma.studentExistingLicense.update({
    where: { id },
    data: { deleted_at: new Date() },
  });
}

// ============================================================================
// Student Compliance Documents
// ============================================================================

/**
 * Get all compliance documents for a student
 */
export async function getStudentComplianceDocuments(studentId: string, _language?: string) {
  return prisma.studentComplianceDocument.findMany({
    where: {
      student_id: studentId,
      deleted_at: null,
    },
    include: {
      file: true,
      verifier: {
        select: {
          id: true,
          email: true,
        },
      },
    },
    orderBy: { created_at: "desc" },
  });
}

/**
 * Get a single compliance document
 */
export async function getStudentComplianceDocumentById(id: string) {
  return prisma.studentComplianceDocument.findFirst({
    where: {
      id,
      deleted_at: null,
    },
    include: {
      file: true,
      verifier: {
        select: {
          id: true,
          email: true,
        },
      },
    },
  });
}

interface CreateComplianceDocumentData {
  student_id: string;
  document_type: ComplianceDocumentType;
  issue_date: Date;
  expiry_date?: Date | null;
  issuer_name?: string | null;
  certificate_number?: string | null;
  file_id?: string | null;
  notes?: string | null;
}

/**
 * Create a new compliance document
 * Status is set based on whether a file is attached:
 * - With file: PENDING_VERIFICATION (ready for admin to verify)
 * - Without file: PENDING_SUBMISSION (student needs to upload)
 */
export async function createStudentComplianceDocument(data: CreateComplianceDocumentData) {
  // If document is created with a file, it's ready for verification
  // Otherwise, it's pending submission from the student
  const initialStatus = data.file_id ? "PENDING_VERIFICATION" : "PENDING_SUBMISSION";

  return prisma.studentComplianceDocument.create({
    data: {
      student_id: data.student_id,
      document_type: data.document_type,
      issue_date: data.issue_date,
      expiry_date: data.expiry_date,
      issuer_name: data.issuer_name,
      certificate_number: data.certificate_number,
      file_id: data.file_id,
      notes: data.notes,
      status: initialStatus,
    },
    include: {
      file: true,
    },
  });
}

interface UpdateComplianceDocumentData {
  issue_date?: Date;
  expiry_date?: Date | null;
  issuer_name?: string | null;
  certificate_number?: string | null;
  file_id?: string | null;
  notes?: string | null;
  status?: ComplianceDocumentStatus;
  rejection_reason?: string | null;
}

/**
 * Update a compliance document
 * Handles status transitions:
 * - If file is added to PENDING_SUBMISSION doc → PENDING_VERIFICATION
 * - If explicit status is provided (e.g., VERIFIED/REJECTED) → use that
 */
export async function updateStudentComplianceDocument(
  id: string,
  data: UpdateComplianceDocumentData,
  verifierId?: string
) {
  const existing = await prisma.studentComplianceDocument.findFirst({
    where: { id, deleted_at: null },
  });

  if (!existing) {
    throw new Error("Document not found");
  }

  const updateData: Prisma.StudentComplianceDocumentUpdateInput = {
    issue_date: data.issue_date,
    expiry_date: data.expiry_date,
    issuer_name: data.issuer_name,
    certificate_number: data.certificate_number,
    notes: data.notes,
    status: data.status,
    rejection_reason: data.rejection_reason,
  };

  // Handle file relation update
  if (data.file_id !== undefined) {
    if (data.file_id) {
      updateData.file = { connect: { id: data.file_id } };

      // If adding a file to a PENDING_SUBMISSION document and no explicit status change,
      // automatically transition to PENDING_VERIFICATION
      if (existing.status === "PENDING_SUBMISSION" && !data.status) {
        updateData.status = "PENDING_VERIFICATION";
      }
    } else {
      updateData.file = { disconnect: true };
    }
  }

  if (data.status && verifierId) {
    updateData.verifier = { connect: { id: verifierId } };
    updateData.verified_at = new Date();
  }

  return prisma.studentComplianceDocument.update({
    where: { id },
    data: updateData,
    include: {
      file: true,
    },
  });
}

/**
 * Soft delete a compliance document
 */
export async function deleteStudentComplianceDocument(id: string) {
  const existing = await prisma.studentComplianceDocument.findFirst({
    where: { id, deleted_at: null },
  });

  if (!existing) {
    throw new Error("Document not found");
  }

  return prisma.studentComplianceDocument.update({
    where: { id },
    data: { deleted_at: new Date() },
  });
}

// ============================================================================
// Student Exams
// ============================================================================

/**
 * Get all exams for a student
 */
export async function getStudentExams(studentId: string, _language?: string) {
  return prisma.studentExam.findMany({
    where: {
      student_id: studentId,
      deleted_at: null,
    },
    include: {
      class: true,
      test_planner: {
        include: {
          test_center: true,
        },
      },
    },
    orderBy: { scheduled_date: "desc" },
  });
}

/**
 * Get a single exam
 */
export async function getStudentExamById(id: string) {
  return prisma.studentExam.findFirst({
    where: {
      id,
      deleted_at: null,
    },
    include: {
      class: true,
      test_planner: {
        include: {
          test_center: true,
        },
      },
    },
  });
}

interface CreateExamData {
  student_id: string;
  class_id: string;
  exam_type: ExamType;
  scheduled_date: Date;
  test_planner_id?: string | null;
  examiner_name?: string | null;
  exam_location?: string | null;
  notes?: string | null;
  fee_amount?: number | null;
  instructor_id?: string | null;
}

/**
 * Create a new exam record
 * If test_planner_id is provided, also increments seats_booked on the test plan
 * Automatically records the student's current instructor for historical tracking
 */
export async function createStudentExam(data: CreateExamData) {
  // Determine attempt number
  const previousAttempts = await prisma.studentExam.count({
    where: {
      student_id: data.student_id,
      class_id: data.class_id,
      exam_type: data.exam_type,
      deleted_at: null,
    },
  });

  // Get the student's current instructor if not provided
  let instructorId = data.instructor_id;
  if (!instructorId) {
    const student = await prisma.student.findUnique({
      where: { id: data.student_id },
      select: {
        driving_instructors: {
          select: { id: true },
          take: 1, // Get the primary instructor
        },
      },
    });
    instructorId = student?.driving_instructors?.[0]?.id || null;
  }

  // Use transaction if test_planner_id is provided to ensure atomic update
  if (data.test_planner_id) {
    return prisma.$transaction(async tx => {
      const exam = await tx.studentExam.create({
        data: {
          student_id: data.student_id,
          class_id: data.class_id,
          instructor_id: instructorId,
          exam_type: data.exam_type,
          scheduled_date: data.scheduled_date,
          test_planner_id: data.test_planner_id,
          examiner_name: data.examiner_name,
          exam_location: data.exam_location,
          notes: data.notes,
          fee_amount: data.fee_amount,
          attempt_number: previousAttempts + 1,
        },
        include: {
          class: true,
          instructor: true,
          test_planner: {
            include: {
              test_center: true,
            },
          },
        },
      });

      // Increment seats_booked on the test plan
      await tx.testPlanner.update({
        where: { id: data.test_planner_id! },
        data: { seats_booked: { increment: 1 } },
      });

      return exam;
    });
  }

  return prisma.studentExam.create({
    data: {
      student_id: data.student_id,
      class_id: data.class_id,
      instructor_id: instructorId,
      exam_type: data.exam_type,
      scheduled_date: data.scheduled_date,
      examiner_name: data.examiner_name,
      exam_location: data.exam_location,
      notes: data.notes,
      fee_amount: data.fee_amount,
      attempt_number: previousAttempts + 1,
    },
    include: {
      class: true,
      instructor: true,
      test_planner: {
        include: {
          test_center: true,
        },
      },
    },
  });
}

interface UpdateExamData {
  scheduled_date?: Date;
  actual_date?: Date | null;
  result?: ExamResult | null;
  test_planner_id?: string | null;
  examiner_name?: string | null;
  exam_location?: string | null;
  notes?: string | null;
  fee_amount?: number | null;
  fee_paid?: boolean;
}

/**
 * Update an exam
 */
export async function updateStudentExam(id: string, data: UpdateExamData) {
  const existing = await prisma.studentExam.findFirst({
    where: { id, deleted_at: null },
  });

  if (!existing) {
    throw new Error("Exam not found");
  }

  return prisma.studentExam.update({
    where: { id },
    data,
    include: {
      class: true,
      test_planner: {
        include: {
          test_center: true,
        },
      },
    },
  });
}

/**
 * Soft delete an exam
 * If exam was linked to a test_planner, decrements seats_booked
 */
export async function deleteStudentExam(id: string) {
  const existing = await prisma.studentExam.findFirst({
    where: { id, deleted_at: null },
  });

  if (!existing) {
    throw new Error("Exam not found");
  }

  // If exam was linked to a test planner, decrement seats_booked
  if (existing.test_planner_id) {
    return prisma.$transaction(async tx => {
      const deletedExam = await tx.studentExam.update({
        where: { id },
        data: { deleted_at: new Date() },
      });

      await tx.testPlanner.update({
        where: { id: existing.test_planner_id! },
        data: { seats_booked: { decrement: 1 } },
      });

      return deletedExam;
    });
  }

  return prisma.studentExam.update({
    where: { id },
    data: { deleted_at: new Date() },
  });
}

/**
 * Get exam statistics for a student
 */
export async function getStudentExamStats(studentId: string) {
  const [total, byType, byResult, byClass] = await Promise.all([
    prisma.studentExam.count({
      where: { student_id: studentId, deleted_at: null },
    }),
    prisma.studentExam.groupBy({
      by: ["exam_type"],
      where: { student_id: studentId, deleted_at: null },
      _count: true,
    }),
    prisma.studentExam.groupBy({
      by: ["result"],
      where: { student_id: studentId, deleted_at: null, result: { not: null } },
      _count: true,
    }),
    prisma.studentExam.groupBy({
      by: ["class_id"],
      where: { student_id: studentId, deleted_at: null },
      _count: true,
      _max: { attempt_number: true },
    }),
  ]);

  const passed = byResult.find(r => r.result === "PASSED")?._count || 0;
  const failed = byResult.find(r => r.result === "FAILED")?._count || 0;
  const cancelled = byResult.find(r => r.result === "CANCELLED")?._count || 0;
  const noShow = byResult.find(r => r.result === "NO_SHOW")?._count || 0;
  const completed = passed + failed + cancelled + noShow;

  return {
    total,
    passed,
    failed,
    cancelled,
    noShow,
    pending: total - completed,
    passRate: completed > 0 ? Math.round((passed / completed) * 100) : null,
    byType: byType.reduce(
      (acc, item) => {
        acc[item.exam_type] = item._count;
        return acc;
      },
      {} as Record<string, number>
    ),
    byClass: byClass.map(c => ({
      classId: c.class_id,
      count: c._count,
      maxAttempts: c._max.attempt_number,
    })),
  };
}

// ============================================================================
// License Applications
// ============================================================================

/**
 * Check and update expired applications on-demand.
 * Updates status to EXPIRED for any approved applications with past expiry dates.
 *
 * @param studentId - The student ID to check applications for
 * @returns Array of application IDs that were marked as expired
 */
export async function checkAndUpdateExpiredApplications(studentId: string): Promise<string[]> {
  const now = new Date();

  // Find approved applications that have expired
  const expiredApplications = await prisma.licenseApplication.findMany({
    where: {
      student_id: studentId,
      status: "APPROVED",
      expiry_date: { lt: now },
      deleted_at: null,
    },
    select: { id: true },
  });

  if (expiredApplications.length === 0) {
    return [];
  }

  // Update all expired applications
  const expiredIds = expiredApplications.map(app => app.id);
  await prisma.licenseApplication.updateMany({
    where: { id: { in: expiredIds } },
    data: { status: "EXPIRED" },
  });

  return expiredIds;
}

/**
 * Get all license applications for a student.
 * Automatically checks and updates expired applications on-demand.
 */
export async function getStudentLicenseApplications(studentId: string, _language?: string) {
  // Check and update any expired applications first
  await checkAndUpdateExpiredApplications(studentId);

  return prisma.licenseApplication.findMany({
    where: {
      student_id: studentId,
      deleted_at: null,
    },
    include: {
      class: true,
    },
    orderBy: { created_at: "desc" },
  });
}

/**
 * Get a single license application
 */
export async function getStudentLicenseApplicationById(id: string) {
  return prisma.licenseApplication.findFirst({
    where: {
      id,
      deleted_at: null,
    },
    include: {
      class: true,
    },
  });
}

interface CreateApplicationData {
  student_id: string;
  class_id: string;
  notes?: string | null;
}

/**
 * Create a new license application
 * Validates that student is enrolled in the class before creating
 */
export async function createLicenseApplication(data: CreateApplicationData) {
  // Check if student is enrolled in the class
  const studentEnrolled = await prisma.student.findFirst({
    where: {
      id: data.student_id,
      classes: { some: { id: data.class_id } },
      deleted_at: null,
    },
  });

  if (!studentEnrolled) {
    throw new Error("Student is not enrolled in this class");
  }

  // Check if application already exists for this student/class
  const existing = await prisma.licenseApplication.findFirst({
    where: {
      student_id: data.student_id,
      class_id: data.class_id,
      deleted_at: null,
    },
  });

  if (existing) {
    throw new Error("Application for this class already exists for this student");
  }

  return prisma.licenseApplication.create({
    data: {
      student_id: data.student_id,
      class_id: data.class_id,
      status: "NOT_STARTED",
      notes: data.notes,
    },
    include: {
      class: true,
    },
  });
}

interface UpdateApplicationData {
  status?: ApplicationStatus;
  submission_date?: Date | null;
  approval_date?: Date | null;
  expiry_date?: Date | null;
  rejection_reason?: string | null;
  authority_reference?: string | null;
  notes?: string | null;
}

/**
 * Update a license application
 */
export async function updateLicenseApplication(id: string, data: UpdateApplicationData) {
  const existing = await prisma.licenseApplication.findFirst({
    where: { id, deleted_at: null },
  });

  if (!existing) {
    throw new Error("Application not found");
  }

  return prisma.licenseApplication.update({
    where: { id },
    data,
    include: {
      class: true,
    },
  });
}

/**
 * Soft delete a license application
 */
export async function deleteLicenseApplication(id: string) {
  const existing = await prisma.licenseApplication.findFirst({
    where: { id, deleted_at: null },
  });

  if (!existing) {
    throw new Error("Application not found");
  }

  return prisma.licenseApplication.update({
    where: { id },
    data: { deleted_at: new Date() },
  });
}

// ============================================================================
// Auto-Creation Helper
// ============================================================================

export interface AutoCreateApplicationsResult {
  created: string[]; // Class IDs where new applications were created
  restored: string[]; // Class IDs where archived applications were restored
  existing: string[]; // Class IDs that already had active applications
  errors: Array<{ classId: string; error: string }>; // Any errors encountered
}

/**
 * Auto-create license applications for a student when assigned to classes.
 *
 * This function:
 * 1. Creates new applications for classes without any application record
 * 2. Restores (un-deletes) archived applications for classes that had them before
 * 3. Skips classes that already have active applications
 *
 * This should be called:
 * - After student creation (if classes are assigned)
 * - After class assignment via assignClassesToStudent
 *
 * @param studentId - The student ID
 * @param classIds - Array of class IDs the student is being enrolled in
 * @returns Summary of what was created, restored, or skipped
 */
export async function autoCreateLicenseApplicationsForClasses(
  studentId: string,
  classIds: string[]
): Promise<AutoCreateApplicationsResult> {
  const result: AutoCreateApplicationsResult = {
    created: [],
    restored: [],
    existing: [],
    errors: [],
  };

  if (!classIds || classIds.length === 0) {
    return result;
  }

  // Get all license applications for this student (including deleted ones)
  const allApplications = await prisma.licenseApplication.findMany({
    where: {
      student_id: studentId,
      class_id: { in: classIds },
    },
    select: {
      id: true,
      class_id: true,
      deleted_at: true,
    },
  });

  // Categorize existing applications
  const activeApplications = new Map<string, string>(); // classId -> applicationId
  const archivedApplications = new Map<string, string>(); // classId -> applicationId

  for (const app of allApplications) {
    if (app.deleted_at === null) {
      activeApplications.set(app.class_id, app.id);
    } else {
      archivedApplications.set(app.class_id, app.id);
    }
  }

  for (const classId of classIds) {
    try {
      if (activeApplications.has(classId)) {
        // Application already exists and is active - skip
        result.existing.push(classId);
      } else if (archivedApplications.has(classId)) {
        // Application was previously archived - restore it
        await prisma.licenseApplication.update({
          where: { id: archivedApplications.get(classId)! },
          data: { deleted_at: null },
        });
        result.restored.push(classId);
      } else {
        // No application exists - create new one
        await prisma.licenseApplication.create({
          data: {
            student_id: studentId,
            class_id: classId,
            status: "NOT_STARTED",
          },
        });
        result.created.push(classId);
      }
    } catch (error) {
      result.errors.push({
        classId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return result;
}

// ============================================================================
// Validation Helper
// ============================================================================

/**
 * Validate a student for a specific class
 * Returns validation results for all checks
 */
export async function validateStudentForClass(studentId: string, classId: string) {
  return performFullValidation(studentId, classId);
}

// ============================================================================
// Expired Applications & Reapply
// ============================================================================

export interface ExpiredApplication {
  id: string;
  student_id: string;
  class_id: string;
  class_name: string;
  status: string;
  submission_date: Date | null;
  approval_date: Date | null;
  expiry_date: Date | null;
  created_at: Date;
  can_reapply: boolean;
}

export interface ReapplyEligibility {
  eligible: boolean;
  class_id: string;
  class_name: string;
  expired_application_id: string | null;
  expiry_date: Date | null;
  has_new_application: boolean;
  reason?: string;
}

/**
 * Get all expired applications for a student.
 * Also checks for any approved applications that have expired and updates them.
 *
 * @param studentId - The student ID
 * @returns Array of expired applications with reapply eligibility
 */
export async function getExpiredApplications(studentId: string): Promise<ExpiredApplication[]> {
  // First, check and update any approved applications that have expired
  await checkAndUpdateExpiredApplications(studentId);

  // Get all expired applications with class info
  const expiredApps = await prisma.licenseApplication.findMany({
    where: {
      student_id: studentId,
      status: "EXPIRED",
      deleted_at: null,
    },
    include: {
      class: { select: { id: true, name: true } },
    },
    orderBy: { expiry_date: "desc" },
  });

  // For each expired application, check if there's a newer application for the same class
  const result: ExpiredApplication[] = [];

  for (const app of expiredApps) {
    // Check if there's a non-expired application for this class (created after the expired one)
    const newerApplication = await prisma.licenseApplication.findFirst({
      where: {
        student_id: studentId,
        class_id: app.class_id,
        status: { not: "EXPIRED" },
        created_at: { gt: app.created_at },
        deleted_at: null,
      },
    });

    result.push({
      id: app.id,
      student_id: app.student_id,
      class_id: app.class_id,
      class_name: app.class.name,
      status: app.status,
      submission_date: app.submission_date,
      approval_date: app.approval_date,
      expiry_date: app.expiry_date,
      created_at: app.created_at,
      can_reapply: !newerApplication, // Can only reapply if no newer application exists
    });
  }

  return result;
}

/**
 * Check if a student is eligible to reapply for a specific class.
 *
 * Requirements:
 * 1. An expired application must exist for this class
 * 2. No new (non-expired) application should exist for this class after the expired one
 * 3. Student must still be enrolled in the class
 *
 * @param studentId - The student ID
 * @param classId - The class ID to check
 * @returns Reapply eligibility result
 */
export async function checkReapplyEligibility(
  studentId: string,
  classId: string
): Promise<ReapplyEligibility> {
  // First, check and update any expired applications
  await checkAndUpdateExpiredApplications(studentId);

  // Get class info
  const licenseClass = await prisma.class.findUnique({
    where: { id: classId },
    select: { id: true, name: true },
  });

  if (!licenseClass) {
    return {
      eligible: false,
      class_id: classId,
      class_name: "Unknown",
      expired_application_id: null,
      expiry_date: null,
      has_new_application: false,
      reason: "Class not found",
    };
  }

  // Check if student is enrolled in this class
  const studentEnrolled = await prisma.student.findFirst({
    where: {
      id: studentId,
      classes: { some: { id: classId } },
      deleted_at: null,
    },
  });

  if (!studentEnrolled) {
    return {
      eligible: false,
      class_id: classId,
      class_name: licenseClass.name,
      expired_application_id: null,
      expiry_date: null,
      has_new_application: false,
      reason: "Student is not enrolled in this class",
    };
  }

  // Find the most recent expired application for this class
  const expiredApp = await prisma.licenseApplication.findFirst({
    where: {
      student_id: studentId,
      class_id: classId,
      status: "EXPIRED",
      deleted_at: null,
    },
    orderBy: { expiry_date: "desc" },
  });

  if (!expiredApp) {
    return {
      eligible: false,
      class_id: classId,
      class_name: licenseClass.name,
      expired_application_id: null,
      expiry_date: null,
      has_new_application: false,
      reason: "No expired application found for this class",
    };
  }

  // Check if there's a newer non-expired application
  const newerApplication = await prisma.licenseApplication.findFirst({
    where: {
      student_id: studentId,
      class_id: classId,
      status: { not: "EXPIRED" },
      created_at: { gt: expiredApp.created_at },
      deleted_at: null,
    },
  });

  if (newerApplication) {
    return {
      eligible: false,
      class_id: classId,
      class_name: licenseClass.name,
      expired_application_id: expiredApp.id,
      expiry_date: expiredApp.expiry_date,
      has_new_application: true,
      reason: "A new application already exists for this class",
    };
  }

  return {
    eligible: true,
    class_id: classId,
    class_name: licenseClass.name,
    expired_application_id: expiredApp.id,
    expiry_date: expiredApp.expiry_date,
    has_new_application: false,
  };
}

/**
 * Reapply for a class that has an expired application.
 *
 * This creates a new license application with NOT_STARTED status.
 * The old expired application is kept for historical records.
 *
 * @param studentId - The student ID
 * @param classId - The class ID to reapply for
 * @param notes - Optional notes for the new application
 * @returns The newly created application
 * @throws Error if not eligible to reapply
 */
export async function reapplyForClass(studentId: string, classId: string, notes?: string | null) {
  // Check eligibility first
  const eligibility = await checkReapplyEligibility(studentId, classId);

  if (!eligibility.eligible) {
    throw new Error(eligibility.reason || "Not eligible to reapply for this class");
  }

  // Create a new application
  const newApplication = await prisma.licenseApplication.create({
    data: {
      student_id: studentId,
      class_id: classId,
      status: "NOT_STARTED",
      notes: notes || null,
    },
    include: {
      class: true,
    },
  });

  return newApplication;
}
