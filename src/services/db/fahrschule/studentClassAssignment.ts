/**
 * Student Class Assignment Service
 *
 * Handles all operations related to assigning/removing license classes to/from students.
 * This includes:
 * - Validation (price list compatibility, training hours existence)
 * - License validation (age, prerequisites, compliance documents)
 * - Credit calculation (training hour reductions for upgrades)
 * - Training progress creation/archival
 * - Document generation (training contracts)
 * - Audit logging with specific actions
 * - Notifications
 */

import { BadRequestError, NotFoundError } from "@/middleware/appError.js";
import prisma from "../../../prismaClient.js";
import {
  serviceMessages,
  createServiceMessages,
} from "../../../utils/service-translation-helper.js";
import { Prisma, TrainingHoursType } from "@prisma/client";
import { validateClasses } from "./classes.js";
import { generateDocumentForClass } from "../../document-service.js";
import {
  performFullValidation,
  type FullValidationResult,
  type CreditCalculationResult,
} from "./licenseValidationService.js";

// Helper to get localized service messages
function getMessages(language?: string) {
  return language ? createServiceMessages(language) : serviceMessages;
}

// ============================================================================
// Types
// ============================================================================

export interface AssignClassRequest {
  studentId: string;
  classIds: string[];
  assignedBy?: string;
  generateDocuments?: boolean; // default: true
  reason?: string;
  language?: string; // for localized messages
  // License validation options (all disabled by default for backward compatibility)
  validateAge?: boolean; // default: false - check minimum age requirements
  validatePrerequisites?: boolean; // default: false - check for required existing licenses
  validateCompliance?: boolean; // default: false - check for compliance documents
  applyCredits?: boolean; // default: false - apply training hour reductions
  skipValidationErrors?: boolean; // default: false - continue despite validation errors
}

export interface RemoveClassRequest {
  studentId: string;
  classId: string;
  removedBy?: string;
  archiveDocuments?: boolean; // default: true
  reason?: string;
  language?: string; // for localized messages
}

export interface ReplaceClassesRequest {
  studentId: string;
  classIds: string[];
  performedBy?: string;
  generateDocuments?: boolean; // default: true
  reason?: string;
  language?: string; // for localized messages
}

export interface TheoryProgressTransfer {
  classId: string;
  className: string;
  chaptersTransferred: number;
  sourceClasses: string[]; // Class names where the chapters were originally completed
}

export interface ClassAssignmentResult {
  success: boolean;
  studentId: string;
  assignedClasses: string[];
  trainingProgressCreated: number;
  theoryProgressTransferred: TheoryProgressTransfer[];
  documentsGenerated: number;
  documentsFailed: number;
  warnings: string[];
  // License validation results
  validationResults?: Map<string, FullValidationResult>;
  creditsApplied?: Map<string, CreditCalculationResult[]>;
}

export interface ClassRemovalResult {
  success: boolean;
  studentId: string;
  removedClassId: string;
  trainingProgressArchived: number;
  documentsArchived: number;
  warnings: string[];
}

export interface ReplaceClassesResult {
  success: boolean;
  studentId: string;
  addedClasses: string[];
  removedClasses: string[];
  trainingProgressCreated: number;
  trainingProgressArchived: number;
  theoryProgressTransferred: TheoryProgressTransfer[];
  documentsGenerated: number;
  documentsFailed: number;
  warnings: string[];
}

// Audit action types for class assignments
export const CLASS_AUDIT_ACTIONS = {
  CLASS_ASSIGNED: "CLASS_ASSIGNED",
  CLASS_REMOVED: "CLASS_REMOVED",
  CLASSES_REPLACED: "CLASSES_REPLACED",
} as const;

// ============================================================================
// Validation Helpers
// ============================================================================

/**
 * Validate that a student exists and is not deleted
 */
async function validateStudent(
  studentId: string,
  tx?: Prisma.TransactionClient
): Promise<{
  id: string;
  first_name: string;
  last_name: string;
  branch_id: string | null;
  price_list_id: string | null;
  classes: { id: string; name: string }[];
}> {
  const client = tx || prisma;
  const student = await client.student.findUnique({
    where: { id: studentId, deleted_at: null },
    select: {
      id: true,
      first_name: true,
      last_name: true,
      branch_id: true,
      price_list_id: true,
      classes: { select: { id: true, name: true } },
    },
  });

  if (!student) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Student"));
  }

  return student;
}

/**
 * Validate that training hours are configured for the given classes
 */
async function validateTrainingHoursExist(
  classIds: string[],
  tx?: Prisma.TransactionClient
): Promise<void> {
  const client = tx || prisma;

  for (const classId of classIds) {
    const trainingHours = await client.trainingHours.findMany({
      where: {
        class_id: classId,
        deleted_at: null,
        archived_at: null,
      },
    });

    if (trainingHours.length === 0) {
      const classRecord = await client.class.findUnique({
        where: { id: classId },
        select: { name: true },
      });
      throw new BadRequestError(
        serviceMessages.custom("general.training_hours_not_found_for_class", {
          className: classRecord?.name || classId,
        })
      );
    }
  }
}

/**
 * Validate that the student's price list has pricing for the given classes
 * This is important for document generation (training contracts need pricing)
 */
async function validatePriceListCompatibility(
  priceListId: string | null,
  classIds: string[],
  tx?: Prisma.TransactionClient,
  language?: string
): Promise<{ valid: boolean; warnings: string[] }> {
  const warnings: string[] = [];
  const messages = getMessages(language);

  if (!priceListId) {
    warnings.push(messages.custom("student.no_price_list_assigned"));
    return { valid: true, warnings };
  }

  const client = tx || prisma;

  // Get price list items for the classes
  const priceListItems = await client.priceListItem.findMany({
    where: {
      price_list_id: priceListId,
      class_id: { in: classIds },
      deleted_at: null,
      archived_at: null,
    },
    include: {
      class: { select: { name: true } },
    },
  });

  // Check which classes have pricing
  const classesWithPricing = new Set(priceListItems.map(item => item.class_id));

  for (const classId of classIds) {
    if (!classesWithPricing.has(classId)) {
      const classRecord = await client.class.findUnique({
        where: { id: classId },
        select: { name: true },
      });
      warnings.push(
        messages.custom("student.no_pricing_for_class", {
          className: classRecord?.name || classId,
        })
      );
    }
  }

  return { valid: true, warnings };
}

/**
 * Transfer theory lesson progress from existing classes to a new class.
 *
 * When a student is assigned to a new class, check if they have already completed
 * theory chapters (from other classes) that are also valid for the new class.
 * If so, carry over that progress to avoid making them repeat lessons.
 *
 * @param studentId - The student to transfer progress for
 * @param newClassId - The new class being assigned
 * @param tx - Transaction client
 * @returns Information about transferred progress
 */
async function transferTheoryProgressFromExistingClasses(
  studentId: string,
  newClassId: string,
  tx: Prisma.TransactionClient
): Promise<TheoryProgressTransfer | null> {
  // Get chapters that are valid for the new class
  const newClassWithChapters = await tx.class.findUnique({
    where: { id: newClassId },
    select: {
      id: true,
      name: true,
      chapters: {
        where: { deleted_at: null },
        select: {
          id: true,
          name: true,
          classes: {
            select: { id: true, name: true },
          },
        },
      },
    },
  });

  if (!newClassWithChapters || newClassWithChapters.chapters.length === 0) {
    return null;
  }

  const newClassChapterIds = new Set(newClassWithChapters.chapters.map(c => c.id));

  // Get the student's existing chapter completions from OTHER classes
  // that are for chapters also valid for the new class
  const existingCompletions = await tx.chapterCompletion.findMany({
    where: {
      student_id: studentId,
      class_id: { not: newClassId }, // Only from other classes
      chapter_id: { in: [...newClassChapterIds] }, // Only chapters valid for new class
    },
    select: {
      chapter_id: true,
      class: { select: { name: true } },
      lesson_attendance: { select: { id: true } },
    },
  });

  if (existingCompletions.length === 0) {
    return null;
  }

  // Group completions by chapter to track which chapters are already completed
  // and collect the source class names
  const completedChapterIds = new Set<string>();
  const sourceClassNames = new Set<string>();
  const attendanceIdByChapter = new Map<string, string>();

  for (const completion of existingCompletions) {
    if (!completedChapterIds.has(completion.chapter_id)) {
      completedChapterIds.add(completion.chapter_id);
      attendanceIdByChapter.set(completion.chapter_id, completion.lesson_attendance.id);
    }
    sourceClassNames.add(completion.class.name);
  }

  // Check which of these chapters are NOT already completed for the new class
  const existingNewClassCompletions = await tx.chapterCompletion.findMany({
    where: {
      student_id: studentId,
      class_id: newClassId,
      chapter_id: { in: [...completedChapterIds] },
    },
    select: { chapter_id: true },
  });

  const alreadyCompletedForNewClass = new Set(existingNewClassCompletions.map(c => c.chapter_id));

  // Filter to chapters that need to be transferred
  const chaptersToTransfer = [...completedChapterIds].filter(
    chapterId => !alreadyCompletedForNewClass.has(chapterId)
  );

  if (chaptersToTransfer.length === 0) {
    return null;
  }

  // Create ChapterCompletion records for the new class
  // We use the same lesson_attendance_id as the original completion
  const completionsToCreate = chaptersToTransfer.map(chapterId => ({
    student_id: studentId,
    chapter_id: chapterId,
    class_id: newClassId,
    lesson_attendance_id: attendanceIdByChapter.get(chapterId)!,
  }));

  await tx.chapterCompletion.createMany({
    data: completionsToCreate,
    skipDuplicates: true,
  });

  return {
    classId: newClassId,
    className: newClassWithChapters.name,
    chaptersTransferred: chaptersToTransfer.length,
    sourceClasses: [...sourceClassNames],
  };
}

// ============================================================================
// Core Service Functions
// ============================================================================

/**
 * Assign one or more classes to a student
 *
 * This function:
 * 1. Validates the student and classes exist
 * 2. Validates training hours are configured
 * 3. Checks price list compatibility (warning only)
 * 4. Validates license requirements (age, prerequisites, compliance)
 * 5. Calculates and applies training hour credits
 * 6. Creates training progress records
 * 7. Triggers document generation for new classes
 * 8. Creates audit log entry
 */
export async function assignClassesToStudent(
  request: AssignClassRequest
): Promise<ClassAssignmentResult> {
  const {
    studentId,
    classIds,
    assignedBy,
    generateDocuments = true,
    reason,
    language,
    validateAge = false,
    validatePrerequisites = false,
    validateCompliance = false,
    applyCredits: _applyCredits = false,
    skipValidationErrors = false,
  } = request;

  const warnings: string[] = [];
  let trainingProgressCreated = 0;
  let documentsGenerated = 0;
  let documentsFailed = 0;
  const validationResults = new Map<string, FullValidationResult>();
  const creditsApplied = new Map<string, CreditCalculationResult[]>();

  // Validate classes exist
  await validateClasses(classIds);

  // Perform license validation for each class if enabled
  if (validateAge || validatePrerequisites || validateCompliance) {
    for (const classId of classIds) {
      const validation = await performFullValidation(studentId, classId, {
        language,
        skipPrerequisiteCheck: !validatePrerequisites,
        skipComplianceCheck: !validateCompliance,
      });

      validationResults.set(classId, validation);

      // Add warnings from validation
      warnings.push(...validation.warnings);

      // Check for blocking errors
      if (!validation.isValid && !skipValidationErrors) {
        const classRecord = await prisma.class.findUnique({
          where: { id: classId },
          select: { name: true },
        });
        throw new BadRequestError(
          `Cannot assign class ${classRecord?.name || classId}: ${validation.errors.join(", ")}`
        );
      }

      // Store credit calculations
      if (validation.creditCalculations.length > 0) {
        creditsApplied.set(classId, validation.creditCalculations);
      }
    }
  }

  // Run validations and core operations in a transaction
  const result = await prisma.$transaction(async tx => {
    // Validate student
    const student = await validateStudent(studentId, tx);

    // Get current class IDs
    const currentClassIds = new Set(student.classes.map(c => c.id));

    // Filter to only new classes (not already assigned)
    const newClassIds = classIds.filter(id => !currentClassIds.has(id));

    if (newClassIds.length === 0) {
      return {
        student,
        newClassIds: [],
        existingProgressToRestore: [],
        newProgressToCreate: [],
        theoryProgressTransferred: [],
      };
    }

    // Validate training hours exist for new classes
    await validateTrainingHoursExist(newClassIds, tx);

    // Check price list compatibility (warnings only, don't block)
    const priceListCheck = await validatePriceListCompatibility(
      student.price_list_id,
      newClassIds,
      tx,
      language
    );
    warnings.push(...priceListCheck.warnings);

    // Check if any training progress already exists (archived) for these classes
    const existingProgress = await tx.trainingProgress.findMany({
      where: {
        student_id: studentId,
        class_id: { in: newClassIds },
      },
      select: { id: true, class_id: true, archived_at: true },
    });

    const existingProgressClassIds = new Set(existingProgress.map(p => p.class_id));
    const progressToRestore = existingProgress.filter(p => p.archived_at !== null);
    const classIdsNeedingNewProgress = newClassIds.filter(id => !existingProgressClassIds.has(id));

    // Restore archived progress
    if (progressToRestore.length > 0) {
      await tx.trainingProgress.updateMany({
        where: { id: { in: progressToRestore.map(p => p.id) } },
        data: { archived_at: null },
      });
    }

    // Get training hours for classes needing new progress
    let trainingHoursToCreate: {
      class_id: string;
      type: TrainingHoursType;
      mandatory_hours: number;
      id: string;
    }[] = [];

    if (classIdsNeedingNewProgress.length > 0) {
      trainingHoursToCreate = await tx.trainingHours.findMany({
        where: {
          class_id: { in: classIdsNeedingNewProgress },
          deleted_at: null,
          archived_at: null,
        },
        select: {
          id: true,
          class_id: true,
          type: true,
          mandatory_hours: true,
        },
      });
    }

    // Connect classes to student and create training progress
    // Apply credit reductions if available
    const trainingProgressData = trainingHoursToCreate.map(th => {
      // Check if we have credits for this class and training type
      const classCredits = creditsApplied.get(th.class_id);
      const credit = classCredits?.find(c => c.trainingType === th.type);

      // Apply credit reduction to mandatory hours
      const effectiveMandatoryHours = credit
        ? Math.max(0, th.mandatory_hours - credit.creditApplied)
        : th.mandatory_hours;

      return {
        class_id: th.class_id,
        completed_hours: 0,
        mandatory_hours: effectiveMandatoryHours,
        type: th.type,
        training_hour_id: th.id,
      };
    });

    await tx.student.update({
      where: { id: studentId },
      data: {
        classes: {
          connect: newClassIds.map(id => ({ id })),
        },
        ...(trainingProgressData.length > 0 && {
          trainings_progress: {
            createMany: {
              data: trainingProgressData,
            },
          },
        }),
      },
    });

    // Transfer theory progress from existing classes to new classes
    // This checks if the student has completed chapters in other classes
    // that are also valid for the new classes, and carries them over
    const theoryTransfers: TheoryProgressTransfer[] = [];

    for (const newClassId of classIdsNeedingNewProgress) {
      const transfer = await transferTheoryProgressFromExistingClasses(studentId, newClassId, tx);

      if (transfer && transfer.chaptersTransferred > 0) {
        theoryTransfers.push(transfer);

        // Update the theory training progress with the transferred hours
        await tx.trainingProgress.updateMany({
          where: {
            student_id: studentId,
            class_id: newClassId,
            type: "THEORY",
            deleted_at: null,
            archived_at: null,
          },
          data: {
            completed_hours: { increment: transfer.chaptersTransferred },
          },
        });
      }
    }

    // Create audit log
    if (assignedBy) {
      const classNames = await tx.class.findMany({
        where: { id: { in: newClassIds } },
        select: { id: true, name: true },
      });

      await tx.auditLog.create({
        data: {
          action: CLASS_AUDIT_ACTIONS.CLASS_ASSIGNED,
          account_id: assignedBy,
          entity: "Student",
          entity_id: studentId,
          old_values: {
            classes: student.classes.map(c => ({ id: c.id, name: c.name })),
          },
          new_values: {
            classes: [
              ...student.classes.map(c => ({ id: c.id, name: c.name })),
              ...classNames.map(c => ({ id: c.id, name: c.name })),
            ],
            added_classes: classNames.map(c => ({ id: c.id, name: c.name })),
            reason: reason || null,
          },
        },
      });
    }

    return {
      student,
      newClassIds,
      existingProgressToRestore: progressToRestore,
      newProgressToCreate: trainingHoursToCreate,
      theoryProgressTransferred: theoryTransfers,
    };
  });

  trainingProgressCreated =
    result.existingProgressToRestore.length + result.newProgressToCreate.length;

  const messages = getMessages(language);

  // Generate documents for new classes (async, non-blocking)
  if (generateDocuments && result.newClassIds.length > 0 && result.student.branch_id) {
    try {
      const docResult = await generateDocumentsForNewClasses(
        studentId,
        result.student.branch_id,
        result.newClassIds,
        assignedBy
      );
      documentsGenerated = docResult.generated;
      documentsFailed = docResult.failed;

      if (docResult.failed > 0) {
        warnings.push(
          messages.custom("student.document_generation_failed_warning", {
            count: docResult.failed,
          })
        );
      }
    } catch (error) {
      console.error("Failed to generate documents for new classes:", error);
      warnings.push(messages.custom("student.document_generation_failed_general"));
      documentsFailed = result.newClassIds.length;
    }
  }

  // Auto-create license applications for new classes
  // This creates NOT_STARTED applications or restores archived ones
  if (result.newClassIds.length > 0) {
    try {
      const { autoCreateLicenseApplicationsForClasses } = await import(
        "./studentLicenseService.js"
      );
      const appResult = await autoCreateLicenseApplicationsForClasses(
        studentId,
        result.newClassIds
      );

      if (appResult.errors.length > 0) {
        console.warn(
          `⚠️  Some license applications failed to create for student ${studentId}:`,
          appResult.errors
        );
        warnings.push(
          messages.custom("student.license_application_creation_failed", {
            count: appResult.errors.length,
          })
        );
      }

      // Add info about restored applications
      if (appResult.restored.length > 0) {
        warnings.push(
          messages.custom("student.license_applications_restored", {
            count: appResult.restored.length,
          })
        );
      }
    } catch (error) {
      console.error("Failed to auto-create license applications for new classes:", error);
      warnings.push(messages.custom("student.license_application_creation_failed_general"));
    }
  }

  // Send notification about class assignment
  if (result.newClassIds.length > 0 && assignedBy) {
    sendClassAssignmentNotification(
      assignedBy,
      studentId,
      `${result.student.first_name} ${result.student.last_name}`,
      result.newClassIds,
      documentsGenerated
    ).catch(err => console.error("Failed to send class assignment notification:", err));
  }

  // Add info message about transferred progress
  if (result.theoryProgressTransferred.length > 0) {
    for (const transfer of result.theoryProgressTransferred) {
      warnings.push(
        messages.custom("student.theory_progress_transferred", {
          classN: transfer.className,
          count: transfer.chaptersTransferred,
          sourceClasses: transfer.sourceClasses.join(", "),
        })
      );
    }
  }

  return {
    success: true,
    studentId,
    assignedClasses: result.newClassIds,
    trainingProgressCreated,
    theoryProgressTransferred: result.theoryProgressTransferred,
    documentsGenerated,
    documentsFailed,
    warnings,
    validationResults: validationResults.size > 0 ? validationResults : undefined,
    creditsApplied: creditsApplied.size > 0 ? creditsApplied : undefined,
  };
}

/**
 * Remove a class from a student
 *
 * This function:
 * 1. Validates the student and class assignment
 * 2. Archives training progress for the class
 * 3. Archives related documents (training contracts)
 * 4. Creates audit log entry
 */
export async function removeClassFromStudent(
  request: RemoveClassRequest
): Promise<ClassRemovalResult> {
  const { studentId, classId, removedBy, archiveDocuments = true, reason, language } = request;

  const warnings: string[] = [];
  const messages = getMessages(language);
  let trainingProgressArchived = 0;
  let documentsArchived = 0;

  const result = await prisma.$transaction(async tx => {
    // Validate student
    const student = await validateStudent(studentId, tx);

    // Check if class is actually assigned
    const isAssigned = student.classes.some(c => c.id === classId);
    if (!isAssigned) {
      throw new BadRequestError(
        messages.custom("student.class_not_assigned", {
          classId,
        })
      );
    }

    // Check if this is the student's only class
    if (student.classes.length === 1) {
      throw new BadRequestError(messages.custom("student.cannot_remove_last_class"));
    }

    // Get class info for audit
    const classInfo = await tx.class.findUnique({
      where: { id: classId },
      select: { id: true, name: true },
    });

    // Check for active (future) appointments for this class
    const activeAppointments = await tx.trainingAppointment.count({
      where: {
        student_id: studentId,
        class_id: classId,
        deleted_at: null,
        start: { gte: new Date() },
      },
    });

    if (activeAppointments > 0) {
      warnings.push(
        messages.custom("student.future_appointments_warning", {
          count: activeAppointments,
        })
      );
    }

    // Remove class from student
    await tx.student.update({
      where: { id: studentId },
      data: {
        classes: {
          disconnect: { id: classId },
        },
      },
    });

    // Archive training progress for this class
    const archivedProgress = await tx.trainingProgress.updateMany({
      where: {
        student_id: studentId,
        class_id: classId,
        archived_at: null,
      },
      data: {
        archived_at: new Date(),
      },
    });

    trainingProgressArchived = archivedProgress.count;

    // Archive documents for this class (training contracts)
    if (archiveDocuments) {
      const archivedDocs = await tx.studentDocument.updateMany({
        where: {
          student_id: studentId,
          document_type: "TRAINING_CONTRACT",
          archived_at: null,
          variables_data: {
            path: ["class_id"],
            equals: classId,
          },
        },
        data: {
          archived_at: new Date(),
        },
      });

      documentsArchived = archivedDocs.count;
    }

    // Create audit log
    if (removedBy) {
      const remainingClasses = student.classes.filter(c => c.id !== classId);

      await tx.auditLog.create({
        data: {
          action: CLASS_AUDIT_ACTIONS.CLASS_REMOVED,
          account_id: removedBy,
          entity: "Student",
          entity_id: studentId,
          old_values: {
            classes: student.classes.map(c => ({ id: c.id, name: c.name })),
          },
          new_values: {
            classes: remainingClasses.map(c => ({ id: c.id, name: c.name })),
            removed_class: classInfo ? { id: classInfo.id, name: classInfo.name } : { id: classId },
            reason: reason || null,
            training_progress_archived: trainingProgressArchived,
            documents_archived: documentsArchived,
          },
        },
      });
    }

    return { student, classInfo };
  });

  // Send notification about class removal
  if (removedBy) {
    sendClassRemovalNotification(
      removedBy,
      studentId,
      `${result.student.first_name} ${result.student.last_name}`,
      result.classInfo?.name || classId,
      reason
    ).catch(err => console.error("Failed to send class removal notification:", err));
  }

  return {
    success: true,
    studentId,
    removedClassId: classId,
    trainingProgressArchived,
    documentsArchived,
    warnings,
  };
}

/**
 * Replace all classes for a student (used by the existing update endpoint)
 *
 * This is a convenience function that:
 * 1. Determines which classes to add and remove
 * 2. Calls assignClassesToStudent for new classes
 * 3. Calls removeClassFromStudent for removed classes
 */
export async function replaceStudentClasses(
  request: ReplaceClassesRequest
): Promise<ReplaceClassesResult> {
  const { studentId, classIds, performedBy, generateDocuments = true, reason, language } = request;

  const warnings: string[] = [];
  let trainingProgressCreated = 0;
  let trainingProgressArchived = 0;
  let theoryProgressTransferred: TheoryProgressTransfer[] = [];
  let documentsGenerated = 0;
  let documentsFailed = 0;

  // Validate all new classes exist
  if (classIds.length > 0) {
    await validateClasses(classIds);
  }

  // Get current student classes
  const student = await validateStudent(studentId);
  const currentClassIds = student.classes.map(c => c.id);

  // Calculate diff
  const classesToAdd = classIds.filter(id => !currentClassIds.includes(id));
  const classesToRemove = currentClassIds.filter(id => !classIds.includes(id));

  // Handle additions
  if (classesToAdd.length > 0) {
    const addResult = await assignClassesToStudent({
      studentId,
      classIds: classesToAdd,
      assignedBy: performedBy,
      generateDocuments,
      reason: reason || "Classes replaced via student update",
      language,
    });

    trainingProgressCreated = addResult.trainingProgressCreated;
    theoryProgressTransferred = addResult.theoryProgressTransferred;
    documentsGenerated = addResult.documentsGenerated;
    documentsFailed = addResult.documentsFailed;
    warnings.push(...addResult.warnings);
  }

  // Handle removals
  for (const classId of classesToRemove) {
    const removeResult = await removeClassFromStudent({
      studentId,
      classId,
      removedBy: performedBy,
      archiveDocuments: true,
      reason: reason || "Classes replaced via student update",
      language,
    });

    trainingProgressArchived += removeResult.trainingProgressArchived;
    warnings.push(...removeResult.warnings);
  }

  return {
    success: true,
    studentId,
    addedClasses: classesToAdd,
    removedClasses: classesToRemove,
    trainingProgressCreated,
    trainingProgressArchived,
    theoryProgressTransferred,
    documentsGenerated,
    documentsFailed,
    warnings,
  };
}

// ============================================================================
// Document Generation Helpers
// ============================================================================

/**
 * Generate training contract documents for newly assigned classes
 */
async function generateDocumentsForNewClasses(
  studentId: string,
  _branchId: string,
  classIds: string[],
  createdBy?: string
): Promise<{ generated: number; failed: number }> {
  let generated = 0;
  let failed = 0;

  // Find the training contract template
  const contractTemplate = await prisma.documentTemplate.findFirst({
    where: {
      document_type: "TRAINING_CONTRACT",
      status: "ACTIVE",
      deleted_at: null,
    },
    select: { id: true },
  });

  if (!contractTemplate) {
    console.warn("No active training contract template found. Skipping document generation.");
    return { generated: 0, failed: classIds.length };
  }

  // Generate contract for each new class
  for (const classId of classIds) {
    try {
      // Check if a contract already exists for this class
      const existingContract = await prisma.studentDocument.findFirst({
        where: {
          student_id: studentId,
          template_id: contractTemplate.id,
          document_type: "TRAINING_CONTRACT",
          archived_at: null,
          deleted_at: null,
          variables_data: {
            path: ["class_id"],
            equals: classId,
          },
        },
      });

      if (existingContract) {
        // Already has a contract for this class
        continue;
      }

      // Generate the document using the existing document service
      await generateDocumentForClass(studentId, contractTemplate.id, classId, createdBy);
      generated++;
    } catch (error) {
      console.error(`Failed to generate contract for class ${classId}:`, error);
      failed++;
    }
  }

  return { generated, failed };
}

// ============================================================================
// Notification Helpers
// ============================================================================

async function sendClassAssignmentNotification(
  accountId: string,
  studentId: string,
  studentName: string,
  classIds: string[],
  documentsGenerated: number
): Promise<void> {
  try {
    const { createNotification } = await import("@/services/notification-service.js");

    // Get class names
    const classes = await prisma.class.findMany({
      where: { id: { in: classIds } },
      select: { name: true },
    });
    const classNames = classes.map(c => c.name).join(", ");

    await createNotification({
      account_id: accountId,
      type: "INFO",
      title: "Klasse(n) zugewiesen",
      message: `${studentName} wurde die Klasse(n) ${classNames} zugewiesen.${documentsGenerated > 0 ? ` ${documentsGenerated} Dokument(e) wurden generiert.` : ""}`,
      entity_type: "Student",
      entity_id: studentId,
      action_url: `/fs-manager/fahrschueler/${studentId}`,
    });
  } catch (error) {
    console.error("Failed to send class assignment notification:", error);
  }
}

async function sendClassRemovalNotification(
  accountId: string,
  studentId: string,
  studentName: string,
  className: string,
  reason?: string
): Promise<void> {
  try {
    const { createNotification } = await import("@/services/notification-service.js");

    await createNotification({
      account_id: accountId,
      type: "WARNING",
      title: "Klasse entfernt",
      message: `Die Klasse ${className} wurde von ${studentName} entfernt.${reason ? ` Grund: ${reason}` : ""}`,
      entity_type: "Student",
      entity_id: studentId,
      action_url: `/fs-manager/fahrschueler/${studentId}`,
    });
  } catch (error) {
    console.error("Failed to send class removal notification:", error);
  }
}

// ============================================================================
// Exports
// ============================================================================

export default {
  assignClassesToStudent,
  removeClassFromStudent,
  replaceStudentClasses,
  CLASS_AUDIT_ACTIONS,
};
