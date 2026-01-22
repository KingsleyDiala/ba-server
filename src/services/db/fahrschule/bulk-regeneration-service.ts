import {
  BulkRegenerationStatus,
  StudentDocumentStatus,
  DocumentTemplateStatus,
} from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { BadRequestError, NotFoundError } from "@/middleware/appError.js";
import { createServiceMessages } from "@/utils/service-translation-helper.js";
import { logger } from "@/utils/logger.js";
import { generateSpecificDocumentsForStudent } from "@/services/document-service.js";

// =============================================================================
// Types
// =============================================================================

export interface BulkRegenerationPreviewParams {
  templateId: string;
  includeSignedDocuments: boolean;
  includeUnsignedDocuments: boolean;
  studentIds?: string[]; // Empty = all matching students
  branchIds: string[]; // Support multiple branches
}

export interface BulkRegenerationPreviewResult {
  totalStudents: number;
  students: Array<{
    id: string;
    name: string;
    currentDocumentStatus: string | null;
    documentId: string | null;
  }>;
  templateName: string;
  templateVersion: string;
  templateType: string;
}

export interface StartBulkRegenerationParams {
  templateId: string;
  includeSignedDocuments: boolean;
  includeUnsignedDocuments: boolean;
  studentIds?: string[];
  initiatedBy: string;
  branchIds: string[]; // Support multiple branches
}

export interface BulkRegenerationStatusResult {
  id: string;
  status: BulkRegenerationStatus;
  totalCount: number;
  processedCount: number;
  successCount: number;
  errorCount: number;
  errorDetails: Array<{ studentId: string; studentName: string; error: string }> | null;
  startedAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
}

// In-memory store for cancellation signals with timestamp tracking
interface CancellationSignal {
  cancelled: boolean;
  createdAt: number;
}
const cancellationSignals = new Map<string, CancellationSignal>();

// Cleanup stale entries older than 24 hours (runs every hour)
const STALE_THRESHOLD_MS = 24 * 60 * 60 * 1000; // 24 hours
const CLEANUP_INTERVAL_MS = 60 * 60 * 1000; // 1 hour

function cleanupStaleCancellationSignals(): void {
  const now = Date.now();
  for (const [jobId, signal] of cancellationSignals.entries()) {
    if (now - signal.createdAt > STALE_THRESHOLD_MS) {
      cancellationSignals.delete(jobId);
      logger.debug("Cleaned up stale cancellation signal", { jobId });
    }
  }
}

// Start cleanup interval
const cleanupInterval = setInterval(cleanupStaleCancellationSignals, CLEANUP_INTERVAL_MS);
// Prevent the interval from keeping the process alive
cleanupInterval.unref();

// =============================================================================
// Service Messages
// =============================================================================

const sm = createServiceMessages();

// =============================================================================
// Preview Function
// =============================================================================

/**
 * Get preview data before starting regeneration
 * Returns list of students that would be affected
 */
export async function getBulkRegenerationPreview(
  params: BulkRegenerationPreviewParams
): Promise<BulkRegenerationPreviewResult> {
  const { templateId, includeSignedDocuments, includeUnsignedDocuments, studentIds, branchIds } =
    params;

  // Validate at least one filter is enabled
  if (!includeSignedDocuments && !includeUnsignedDocuments) {
    throw new BadRequestError(sm.bulkRegeneration.invalidDocumentFilters());
  }

  // Get the template
  const template = await prisma.documentTemplate.findFirst({
    where: {
      id: templateId,
      status: DocumentTemplateStatus.ACTIVE,
      deleted_at: null,
    },
  });

  if (!template) {
    throw new NotFoundError(sm.bulkRegeneration.templateNotFound());
  }

  // Build document status filter based on options
  const statusFilters: StudentDocumentStatus[] = [];
  if (includeUnsignedDocuments) {
    statusFilters.push(StudentDocumentStatus.DRAFT, StudentDocumentStatus.GENERATED);
  }
  if (includeSignedDocuments) {
    statusFilters.push(StudentDocumentStatus.SIGNED, StudentDocumentStatus.COMPLETED);
  }

  // Get all students from the specified branches with their documents for this template
  const students = await prisma.student.findMany({
    where: {
      branch_id: { in: branchIds },
      deleted_at: null,
      ...(studentIds && studentIds.length > 0 ? { id: { in: studentIds } } : {}),
    },
    include: {
      documents: {
        where: {
          template_id: templateId,
          deleted_at: null,
          status: { in: statusFilters },
        },
        orderBy: { created_at: "desc" },
        take: 1,
      },
    },
    orderBy: [{ last_name: "asc" }, { first_name: "asc" }],
  });

  // Filter to only students who have a matching document OR any student if we want to generate for all
  const matchingStudents = students.filter(student => {
    // If student has a document matching our filters, include them
    if (student.documents.length > 0) {
      return true;
    }
    // If includeUnsignedDocuments is true and student has no document at all,
    // they should also be included (will generate new document)
    if (includeUnsignedDocuments) {
      return true;
    }
    return false;
  });

  return {
    totalStudents: matchingStudents.length,
    students: matchingStudents.map(student => ({
      id: student.id,
      name: `${student.first_name} ${student.last_name}`,
      currentDocumentStatus: student.documents[0]?.status || null,
      documentId: student.documents[0]?.id || null,
    })),
    templateName: template.name,
    templateVersion: template.version,
    templateType: template.document_type,
  };
}

// =============================================================================
// Start Bulk Regeneration
// =============================================================================

/**
 * Start a bulk regeneration job
 * Creates the job record and begins processing asynchronously
 */
export async function startBulkRegeneration(
  params: StartBulkRegenerationParams
): Promise<{ jobId: string }> {
  const {
    templateId,
    includeSignedDocuments,
    includeUnsignedDocuments,
    studentIds,
    initiatedBy,
    branchIds,
  } = params;

  // Validate at least one filter is enabled
  if (!includeSignedDocuments && !includeUnsignedDocuments) {
    throw new BadRequestError(sm.bulkRegeneration.invalidDocumentFilters());
  }

  // Get preview to determine total count
  const preview = await getBulkRegenerationPreview({
    templateId,
    includeSignedDocuments,
    includeUnsignedDocuments,
    studentIds,
    branchIds,
  });

  if (preview.totalStudents === 0) {
    throw new BadRequestError(sm.bulkRegeneration.noStudentsMatch());
  }

  // Create the job
  const job = await prisma.bulkRegenerationJob.create({
    data: {
      template_id: templateId,
      initiated_by: initiatedBy,
      include_signed: includeSignedDocuments,
      include_unsigned: includeUnsignedDocuments,
      student_ids: studentIds || [],
      total_count: preview.totalStudents,
      status: BulkRegenerationStatus.PENDING,
    },
  });

  // Initialize cancellation signal with timestamp
  cancellationSignals.set(job.id, { cancelled: false, createdAt: Date.now() });

  // Start processing asynchronously
  processBulkRegeneration(job.id, branchIds).catch(error => {
    logger.error("Bulk regeneration processing failed", { jobId: job.id, error });
  });

  return { jobId: job.id };
}

// =============================================================================
// Process Bulk Regeneration
// =============================================================================

/**
 * Process the bulk regeneration job
 * Iterates through students and regenerates their documents
 */
export async function processBulkRegeneration(jobId: string, branchIds: string[]): Promise<void> {
  try {
    // Update job status to IN_PROGRESS
    await prisma.bulkRegenerationJob.update({
      where: { id: jobId },
      data: {
        status: BulkRegenerationStatus.IN_PROGRESS,
        started_at: new Date(),
      },
    });

    // Get job details
    const job = await prisma.bulkRegenerationJob.findUnique({
      where: { id: jobId },
      include: { template: true },
    });

    if (!job) {
      throw new Error("Job not found");
    }

    // Build status filter
    const statusFilters: StudentDocumentStatus[] = [];
    if (job.include_unsigned) {
      statusFilters.push(StudentDocumentStatus.DRAFT, StudentDocumentStatus.GENERATED);
    }
    if (job.include_signed) {
      statusFilters.push(StudentDocumentStatus.SIGNED, StudentDocumentStatus.COMPLETED);
    }

    // Get students to process from all specified branches
    const students = await prisma.student.findMany({
      where: {
        branch_id: { in: branchIds },
        deleted_at: null,
        ...(job.student_ids.length > 0 ? { id: { in: job.student_ids } } : {}),
      },
      include: {
        documents: {
          where: {
            template_id: job.template_id,
            deleted_at: null,
            status: { in: statusFilters },
          },
          take: 1,
        },
      },
    });

    // Filter to matching students
    const matchingStudents = students.filter(student => {
      if (student.documents.length > 0) {
        return true;
      }
      if (job.include_unsigned) {
        return true;
      }
      return false;
    });

    const errors: Array<{ studentId: string; studentName: string; error: string }> = [];
    let successCount = 0;
    let processedCount = 0;

    // Process each student
    for (const student of matchingStudents) {
      // Check for cancellation
      if (cancellationSignals.get(jobId)?.cancelled) {
        await prisma.bulkRegenerationJob.update({
          where: { id: jobId },
          data: {
            status: BulkRegenerationStatus.CANCELLED,
            completed_at: new Date(),
            processed_count: processedCount,
            success_count: successCount,
            error_count: errors.length,
            error_details: errors.length > 0 ? errors : null,
          },
        });
        cancellationSignals.delete(jobId);
        return;
      }

      try {
        // Regenerate document for this student
        const result = await generateSpecificDocumentsForStudent(student.id, [job.template_id], {
          forceRegenerate: true,
          skipExisting: false,
          created_by: job.initiated_by,
        });

        if (result.generatedDocuments.length > 0) {
          successCount++;
        } else if (result.errors.length > 0) {
          errors.push({
            studentId: student.id,
            studentName: `${student.first_name} ${student.last_name}`,
            error: result.errors[0]?.error || "Unknown error",
          });
        }
      } catch (error) {
        errors.push({
          studentId: student.id,
          studentName: `${student.first_name} ${student.last_name}`,
          error: error instanceof Error ? error.message : "Unknown error",
        });
      }

      processedCount++;

      // Update progress every student
      await prisma.bulkRegenerationJob.update({
        where: { id: jobId },
        data: {
          processed_count: processedCount,
          success_count: successCount,
          error_count: errors.length,
        },
      });
    }

    // Mark job as completed
    await prisma.bulkRegenerationJob.update({
      where: { id: jobId },
      data: {
        status:
          errors.length > 0 && successCount === 0
            ? BulkRegenerationStatus.FAILED
            : BulkRegenerationStatus.COMPLETED,
        completed_at: new Date(),
        error_details: errors.length > 0 ? errors : null,
      },
    });

    // Cleanup cancellation signal
    cancellationSignals.delete(jobId);

    logger.info("Bulk regeneration completed", {
      jobId,
      totalCount: matchingStudents.length,
      successCount,
      errorCount: errors.length,
    });
  } catch (error) {
    logger.error("Bulk regeneration failed", { jobId, error });

    // Update job status to FAILED
    await prisma.bulkRegenerationJob.update({
      where: { id: jobId },
      data: {
        status: BulkRegenerationStatus.FAILED,
        completed_at: new Date(),
        error_details: [
          {
            studentId: "N/A",
            studentName: "System Error",
            error: error instanceof Error ? error.message : "Unknown system error",
          },
        ],
      },
    });

    // Cleanup cancellation signal
    cancellationSignals.delete(jobId);
  }
}

// =============================================================================
// Get Job Status
// =============================================================================

/**
 * Get the current status of a bulk regeneration job
 */
export async function getBulkRegenerationStatus(
  jobId: string
): Promise<BulkRegenerationStatusResult> {
  const job = await prisma.bulkRegenerationJob.findUnique({
    where: { id: jobId },
  });

  if (!job) {
    throw new NotFoundError(sm.bulkRegeneration.jobNotFound());
  }

  return {
    id: job.id,
    status: job.status,
    totalCount: job.total_count,
    processedCount: job.processed_count,
    successCount: job.success_count,
    errorCount: job.error_count,
    errorDetails: job.error_details as Array<{
      studentId: string;
      studentName: string;
      error: string;
    }> | null,
    startedAt: job.started_at,
    completedAt: job.completed_at,
    createdAt: job.created_at,
  };
}

// =============================================================================
// Cancel Job
// =============================================================================

/**
 * Cancel a running bulk regeneration job
 */
export async function cancelBulkRegeneration(jobId: string): Promise<void> {
  const job = await prisma.bulkRegenerationJob.findUnique({
    where: { id: jobId },
  });

  if (!job) {
    throw new NotFoundError(sm.bulkRegeneration.jobNotFound());
  }

  if (job.status === BulkRegenerationStatus.COMPLETED) {
    throw new BadRequestError(sm.bulkRegeneration.jobAlreadyCompleted());
  }

  if (job.status === BulkRegenerationStatus.CANCELLED) {
    throw new BadRequestError(sm.bulkRegeneration.jobAlreadyCancelled());
  }

  if (
    job.status !== BulkRegenerationStatus.IN_PROGRESS &&
    job.status !== BulkRegenerationStatus.PENDING
  ) {
    throw new BadRequestError(sm.bulkRegeneration.cannotCancelJob());
  }

  // Set cancellation signal
  cancellationSignals.set(jobId, { cancelled: true, createdAt: Date.now() });

  // If job is still pending, update immediately
  if (job.status === BulkRegenerationStatus.PENDING) {
    await prisma.bulkRegenerationJob.update({
      where: { id: jobId },
      data: {
        status: BulkRegenerationStatus.CANCELLED,
        completed_at: new Date(),
      },
    });
    cancellationSignals.delete(jobId);
  }

  logger.info("Bulk regeneration cancellation requested", { jobId });
}
