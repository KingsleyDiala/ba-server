import { AttendanceStatus, LessonStatus, Prisma } from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { BadRequestError, NotFoundError } from "@/middleware/appError.js";
import { serviceMessages } from "@/utils/service-translation-helper.js";
import { logger } from "@/utils/logger.js";
import { robustDeleteFile } from "@/services/files/robustFileOps.js";
import { notifyFileOperationError } from "@/utils/admin-notification-helper.js";
import { validateSigningWindow } from "./regulatoryValidationService.js";

// Lesson statuses that don't allow attendance modifications
const LOCKED_LESSON_STATUSES: LessonStatus[] = [LessonStatus.COMPLETED, LessonStatus.CANCELLED];

/**
 * Check if lesson status allows attendance modifications
 */
function isLessonLocked(status: LessonStatus): boolean {
  return LOCKED_LESSON_STATUSES.includes(status);
}

// Include signature file in responses
const attendanceInclude = {
  student: {
    include: {
      image: true,
    },
  },
  signature: true,
  lesson: {
    select: {
      id: true,
      description: true,
      start: true,
      end: true,
      status: true,
    },
  },
} satisfies Prisma.LessonAttendanceInclude;

export type AttendanceWithRelations = Prisma.LessonAttendanceGetPayload<{
  include: typeof attendanceInclude;
}>;

/**
 * Result of syncing attendances for a lesson
 */
export interface SyncAttendancesResult {
  created: number;
  removed: number;
  progressReversed: number;
  removedAttendances: {
    studentId: string;
    hadSignature: boolean;
    progressWasCounted: boolean;
  }[];
}

/**
 * Sync lesson attendances with the students assigned to the lesson.
 * - Creates attendance records for students who don't have one
 * - Soft-deletes attendance records for students no longer in the lesson
 * - Reverses progress if a removed student had their progress counted
 *
 * @param lessonId - The lesson ID to sync attendances for
 * @param tx - Optional transaction client (for use within existing transactions)
 * @returns Summary of changes made
 */
async function syncLessonAttendances(
  lessonId: string,
  tx?: Prisma.TransactionClient
): Promise<SyncAttendancesResult> {
  const client = tx || prisma;

  // Get lesson with its students and existing attendances
  const lesson = await client.lesson.findUnique({
    where: { id: lessonId, deleted_at: null },
    select: {
      id: true,
      status: true,
      chapters: {
        select: {
          id: true,
          classes: { select: { id: true } },
        },
      },
      students: {
        where: { deleted_at: null },
        select: { id: true },
      },
      attendances: {
        where: { deleted_at: null },
        select: {
          id: true,
          student_id: true,
          status: true,
          signature_id: true,
          progress_counted: true,
        },
      },
    },
  });

  if (!lesson) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Lesson"));
  }

  const currentStudentIds = new Set(lesson.students.map(s => s.id));
  const existingAttendanceMap = new Map(lesson.attendances.map(a => [a.student_id, a]));

  const result: SyncAttendancesResult = {
    created: 0,
    removed: 0,
    progressReversed: 0,
    removedAttendances: [],
  };

  // 1. Create attendance records for students who don't have one
  const studentsNeedingAttendance = lesson.students.filter(s => !existingAttendanceMap.has(s.id));

  if (studentsNeedingAttendance.length > 0) {
    await client.lessonAttendance.createMany({
      data: studentsNeedingAttendance.map(student => ({
        lesson_id: lessonId,
        student_id: student.id,
        status: AttendanceStatus.PENDING,
      })),
      skipDuplicates: true,
    });
    result.created = studentsNeedingAttendance.length;
  }

  // 2. Handle students removed from the lesson
  const attendancesToRemove = lesson.attendances.filter(a => !currentStudentIds.has(a.student_id));

  for (const attendance of attendancesToRemove) {
    // Block removal of students who have already signed
    if (attendance.signature_id) {
      throw new BadRequestError(serviceMessages.validation.cannotRemoveSignedStudent());
    }

    // If progress was counted, we need to reverse it
    if (attendance.progress_counted) {
      await reverseProgressForRemovedStudent(
        client,
        attendance.student_id,
        attendance.id,
        lesson.chapters
      );
      result.progressReversed++;
    }

    // Soft-delete the attendance record
    await client.lessonAttendance.update({
      where: { id: attendance.id },
      data: { deleted_at: new Date() },
    });

    result.removed++;
    result.removedAttendances.push({
      studentId: attendance.student_id,
      hadSignature: !!attendance.signature_id,
      progressWasCounted: attendance.progress_counted,
    });
  }

  return result;
}

/**
 * Reverse progress for a student being removed from a lesson.
 * Decrements the TrainingProgress and removes ChapterCompletion records.
 * Only decrements for chapters that were actually recorded as completed via this attendance.
 */
async function reverseProgressForRemovedStudent(
  client: Prisma.TransactionClient | typeof prisma,
  studentId: string,
  attendanceId: string,
  chapters: { id: string; classes: { id: string }[] }[]
): Promise<void> {
  if (chapters.length === 0) {
    return;
  }

  // Find all chapter completions linked to this attendance
  const completions = await client.chapterCompletion.findMany({
    where: {
      lesson_attendance_id: attendanceId,
      student_id: studentId,
    },
    select: {
      id: true,
      chapter_id: true,
      class_id: true,
    },
  });

  if (completions.length === 0) {
    return;
  }

  logger.info("Progress reversal initiated", {
    studentId,
    attendanceId,
    chaptersToReverse: completions.length,
    completionIds: completions.map(c => c.id),
  });

  // Group completions by class to know how many hours to decrement per class
  const hoursPerClass = new Map<string, number>();
  for (const completion of completions) {
    hoursPerClass.set(completion.class_id, (hoursPerClass.get(completion.class_id) || 0) + 1);
  }

  // Decrement progress for each class
  for (const [classId, hoursToDecrement] of hoursPerClass) {
    const trainingProgress = await client.trainingProgress.findFirst({
      where: {
        student_id: studentId,
        class_id: classId,
        type: "THEORY",
        deleted_at: null,
      },
    });

    if (trainingProgress) {
      // Decrement completed hours (don't go below 0)
      const newHours = Math.max(0, trainingProgress.completed_hours - hoursToDecrement);
      await client.trainingProgress.update({
        where: { id: trainingProgress.id },
        data: { completed_hours: newHours },
      });

      logger.info("Training progress decremented", {
        studentId,
        classId,
        attendanceId,
        trainingProgressId: trainingProgress.id,
        previousHours: trainingProgress.completed_hours,
        decrementedBy: hoursToDecrement,
        newHours,
      });
    }
  }

  // Delete the chapter completion records
  await client.chapterCompletion.deleteMany({
    where: {
      lesson_attendance_id: attendanceId,
      student_id: studentId,
    },
  });

  logger.info("Chapter completions removed during progress reversal", {
    studentId,
    attendanceId,
    completionsRemoved: completions.length,
  });
}

/**
 * Increment progress for a student when attendance is confirmed (PRESENT + signature).
 * Only counts chapters that haven't been completed before for this student/class.
 * Creates ChapterCompletion records to prevent duplicate counting.
 */
async function incrementProgressForStudent(
  client: Prisma.TransactionClient | typeof prisma,
  studentId: string,
  attendanceId: string,
  chapters: { id: string; classes: { id: string }[] }[]
): Promise<number> {
  if (chapters.length === 0) {
    return 0;
  }

  // Get student's enrolled classes
  const student = await client.student.findUnique({
    where: { id: studentId },
    select: { classes: { select: { id: true } } },
  });

  if (!student) {
    return 0;
  }

  const studentClassIds = new Set(student.classes.map(c => c.id));
  let totalChaptersCountedAcrossClasses = 0;

  logger.info("Progress increment initiated", {
    studentId,
    attendanceId,
    chaptersToProcess: chapters.length,
    enrolledClasses: Array.from(studentClassIds),
  });

  // For each chapter, check each class it belongs to
  for (const chapter of chapters) {
    // Filter to only classes the student is enrolled in
    const relevantClasses = chapter.classes.filter(cls => studentClassIds.has(cls.id));

    for (const cls of relevantClasses) {
      // Check if this chapter has already been completed for this student/class combination
      const existingCompletion = await client.chapterCompletion.findUnique({
        where: {
          student_id_chapter_id_class_id: {
            student_id: studentId,
            chapter_id: chapter.id,
            class_id: cls.id,
          },
        },
      });

      if (existingCompletion) {
        // Chapter already completed for this class - skip it
        continue;
      }

      // Create completion record
      await client.chapterCompletion.create({
        data: {
          student_id: studentId,
          chapter_id: chapter.id,
          class_id: cls.id,
          lesson_attendance_id: attendanceId,
        },
      });

      // Increment the training progress for this class
      const trainingProgress = await client.trainingProgress.findFirst({
        where: {
          student_id: studentId,
          class_id: cls.id,
          type: "THEORY",
          deleted_at: null,
        },
      });

      if (trainingProgress) {
        await client.trainingProgress.update({
          where: { id: trainingProgress.id },
          data: { completed_hours: { increment: 1 } },
        });
        totalChaptersCountedAcrossClasses++;

        logger.info("Training progress incremented", {
          studentId,
          classId: cls.id,
          chapterId: chapter.id,
          attendanceId,
          trainingProgressId: trainingProgress.id,
          newCompletedHours: trainingProgress.completed_hours + 1,
        });
      }
    }
  }

  if (totalChaptersCountedAcrossClasses > 0) {
    logger.info("Progress increment completed", {
      studentId,
      attendanceId,
      totalChaptersCounted: totalChaptersCountedAcrossClasses,
    });
  }

  return totalChaptersCountedAcrossClasses;
}

/**
 * Restore a soft-deleted attendance record (e.g., when a student is re-added to a lesson)
 * Note: This does NOT restore progress - that should be recalculated on lesson completion
 */
async function restoreAttendanceIfExists(
  lessonId: string,
  studentId: string,
  tx?: Prisma.TransactionClient
): Promise<boolean> {
  const client = tx || prisma;

  const deletedAttendance = await client.lessonAttendance.findFirst({
    where: {
      lesson_id: lessonId,
      student_id: studentId,
      deleted_at: { not: null },
    },
  });

  if (deletedAttendance) {
    await client.lessonAttendance.update({
      where: { id: deletedAttendance.id },
      data: {
        deleted_at: null,
        // Reset progress_counted since we reversed it on removal
        progress_counted: false,
        // Keep signature if it existed - admin can decide to clear it
      },
    });
    return true;
  }

  return false;
}

// Get all attendances for a lesson
async function getAttendancesByLessonService(lessonId: string): Promise<AttendanceWithRelations[]> {
  if (!lessonId) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("lessonId"));
  }

  // Verify lesson exists
  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId, deleted_at: null },
  });

  if (!lesson) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Lesson"));
  }

  return prisma.lessonAttendance.findMany({
    where: {
      lesson_id: lessonId,
      deleted_at: null,
    },
    include: attendanceInclude,
    orderBy: { created_at: "asc" },
  });
}

// Get a single attendance record
async function getAttendanceService(attendanceId: string): Promise<AttendanceWithRelations> {
  if (!attendanceId) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("attendanceId"));
  }

  const attendance = await prisma.lessonAttendance.findUnique({
    where: { id: attendanceId, deleted_at: null },
    include: attendanceInclude,
  });

  if (!attendance) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Attendance"));
  }

  return attendance;
}

// Update attendance status
export interface UpdateAttendanceData {
  status?: AttendanceStatus;
}

async function updateAttendanceService(
  attendanceId: string,
  data: UpdateAttendanceData
): Promise<AttendanceWithRelations> {
  if (!attendanceId) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("attendanceId"));
  }

  // Verify attendance exists with lesson chapters for progress tracking
  const existing = await prisma.lessonAttendance.findUnique({
    where: { id: attendanceId, deleted_at: null },
    include: {
      lesson: {
        select: {
          status: true,
          chapters: {
            select: {
              id: true,
              classes: { select: { id: true } },
            },
          },
        },
      },
    },
  });

  if (!existing) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Attendance"));
  }

  // Check if lesson is completed or cancelled - cannot modify attendance
  if (isLessonLocked(existing.lesson.status)) {
    throw new BadRequestError(
      serviceMessages.validation.lessonCompletedOrCancelled(existing.lesson.status)
    );
  }

  // Check if attendance has been signed - cannot change status after signature
  if (existing.signature_id && data.status && data.status !== existing.status) {
    throw new BadRequestError(serviceMessages.validation.cannotModifySignedAttendance());
  }

  // Check if status is changing FROM PRESENT to something else
  const isChangingFromPresent =
    data.status &&
    existing.status === AttendanceStatus.PRESENT &&
    data.status !== AttendanceStatus.PRESENT;

  // If progress was counted and status is changing from PRESENT, reverse the progress
  if (isChangingFromPresent && existing.progress_counted) {
    return prisma.$transaction(async tx => {
      // Reverse the progress
      await reverseProgressForRemovedStudent(
        tx,
        existing.student_id,
        attendanceId,
        existing.lesson.chapters
      );

      // Update attendance with status and reset progress_counted
      return tx.lessonAttendance.update({
        where: { id: attendanceId },
        data: {
          status: data.status,
          progress_counted: false,
        },
        include: attendanceInclude,
      });
    });
  }

  return prisma.lessonAttendance.update({
    where: { id: attendanceId },
    data: {
      ...(data.status && { status: data.status }),
    },
    include: attendanceInclude,
  });
}

// Sign attendance with signature file
// - If status is PENDING, auto-change to PRESENT and sign
// - If status is PRESENT, just sign
// - If status is ABSENT or EXCUSED, reject (explicit instructor decision)
// - If status becomes PRESENT + signature and progress hasn't been counted, increment progress
// - Allow re-signing if signature is invalid (replaces existing signature)
async function signAttendanceService(
  attendanceId: string,
  signatureId: string
): Promise<AttendanceWithRelations> {
  if (!attendanceId) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("attendanceId"));
  }

  if (!signatureId) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("signatureId"));
  }

  // Verify attendance exists with lesson chapters for progress tracking
  const existing = await prisma.lessonAttendance.findUnique({
    where: { id: attendanceId, deleted_at: null },
    include: {
      signature: true,
      lesson: {
        select: {
          start: true,
          end: true,
          status: true,
          chapters: {
            select: {
              id: true,
              classes: { select: { id: true } },
            },
          },
        },
      },
    },
  });

  if (!existing) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Attendance"));
  }

  // Check if lesson is completed or cancelled - cannot sign
  if (isLessonLocked(existing.lesson.status)) {
    throw new BadRequestError(
      serviceMessages.validation.lessonCompletedOrCancelled(existing.lesson.status)
    );
  }

  // Prevent signing before lesson start time
  const now = new Date();
  if (now < existing.lesson.start) {
    throw new BadRequestError(serviceMessages.validation.cannotSignBeforeLessonStart());
  }

  // Regulatory: Prevent signing after the signing window expires
  validateSigningWindow(existing.lesson.end);

  // Check if signing is allowed based on current status
  // ABSENT and EXCUSED are explicit instructor decisions - cannot be overridden
  if (existing.status === AttendanceStatus.ABSENT || existing.status === AttendanceStatus.EXCUSED) {
    throw new BadRequestError(
      serviceMessages.validation.invalidStatus("attendance", existing.status)
    );
  }

  // Verify signature file exists
  const signatureFile = await prisma.file.findUnique({
    where: { id: signatureId },
  });

  if (!signatureFile) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Signature file"));
  }

  // Check if this is a re-sign (already has signature) - allowed for invalid signatures
  const isResigning = !!existing.signature_id;
  const oldSignatureIdToCleanup =
    isResigning && existing.signature_id !== signatureId ? existing.signature_id : null;

  // Determine if we need to change status from PENDING to PRESENT
  const needsStatusChange = existing.status === AttendanceStatus.PENDING;

  // After signing, status will be PRESENT - check if we should count progress
  // Don't count again if re-signing
  const shouldCountProgress = !existing.progress_counted && !isResigning;

  // Use transaction to update status (if needed), sign, and count progress
  const result = await prisma.$transaction(async tx => {
    // Increment progress (only for chapters not already completed)
    if (shouldCountProgress) {
      await incrementProgressForStudent(
        tx,
        existing.student_id,
        attendanceId,
        existing.lesson.chapters
      );
    }

    // Update attendance with signature, status (if needed), and mark progress as counted
    return tx.lessonAttendance.update({
      where: { id: attendanceId },
      data: {
        ...(needsStatusChange && { status: AttendanceStatus.PRESENT }),
        signature: { connect: { id: signatureId } },
        signed_at: new Date(),
        progress_counted: true,
      },
      include: attendanceInclude,
    });
  });

  // Clean up old signature file after successful transaction (S3 ops can't be rolled back)
  if (oldSignatureIdToCleanup) {
    try {
      await robustDeleteFile(oldSignatureIdToCleanup);
      logger.info("Old signature file cleaned up during re-sign", {
        attendanceId,
        oldSignatureId: oldSignatureIdToCleanup,
        newSignatureId: signatureId,
      });
    } catch (cleanupErr) {
      logger.error("Failed to clean up old signature file during re-sign", {
        attendanceId,
        oldSignatureId: oldSignatureIdToCleanup,
        error: cleanupErr instanceof Error ? cleanupErr.message : String(cleanupErr),
      });
      await notifyFileOperationError({
        operation: "cleanup",
        fileName: `old-attendance-signature-${oldSignatureIdToCleanup}`,
        fileId: oldSignatureIdToCleanup,
        errorMessage: cleanupErr instanceof Error ? cleanupErr.message : String(cleanupErr),
      });
    }
  }

  return result;
}

// Update attendance status AND sign in one operation
// Handles progress counting/reversal based on status changes and signature
async function updateAndSignAttendanceService(
  attendanceId: string,
  data: UpdateAttendanceData,
  signatureId?: string
): Promise<AttendanceWithRelations> {
  if (!attendanceId) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("attendanceId"));
  }

  // Verify attendance exists with lesson chapters for progress tracking
  const existing = await prisma.lessonAttendance.findUnique({
    where: { id: attendanceId, deleted_at: null },
    include: {
      lesson: {
        select: {
          chapters: {
            select: {
              id: true,
              classes: { select: { id: true } },
            },
          },
        },
      },
    },
  });

  if (!existing) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Attendance"));
  }

  // If signatureId provided, verify the file exists
  if (signatureId) {
    const signatureFile = await prisma.file.findUnique({
      where: { id: signatureId },
    });

    if (!signatureFile) {
      throw new NotFoundError(serviceMessages.validation.recordNotFound("Signature file"));
    }
  }

  // Determine final status after update
  const finalStatus = data.status ?? existing.status;

  // Check if status is changing FROM PRESENT to something else
  const isChangingFromPresent =
    data.status &&
    existing.status === AttendanceStatus.PRESENT &&
    data.status !== AttendanceStatus.PRESENT;

  // Check if we should count progress:
  // - Final status is PRESENT
  // - Signature is being added (or already exists)
  // - Progress not yet counted
  const willHaveSignature = signatureId || existing.signature_id;
  const shouldCountProgress =
    finalStatus === AttendanceStatus.PRESENT && willHaveSignature && !existing.progress_counted;

  // Check if we should reverse progress:
  // - Status is changing FROM PRESENT
  // - Progress was counted
  const shouldReverseProgress = isChangingFromPresent && existing.progress_counted;

  // Check if re-signing (new signature replacing an old one)
  const oldSignatureIdToCleanup =
    signatureId && existing.signature_id && existing.signature_id !== signatureId
      ? existing.signature_id
      : null;

  let result: AttendanceWithRelations;

  // Use transaction if we need to update progress
  if (shouldCountProgress || shouldReverseProgress) {
    result = await prisma.$transaction(async tx => {
      if (shouldReverseProgress) {
        await reverseProgressForRemovedStudent(
          tx,
          existing.student_id,
          attendanceId,
          existing.lesson.chapters
        );
      } else if (shouldCountProgress) {
        await incrementProgressForStudent(
          tx,
          existing.student_id,
          attendanceId,
          existing.lesson.chapters
        );
      }

      return tx.lessonAttendance.update({
        where: { id: attendanceId },
        data: {
          ...(data.status && { status: data.status }),
          ...(signatureId && {
            signature: { connect: { id: signatureId } },
            signed_at: new Date(),
          }),
          progress_counted: shouldReverseProgress ? false : shouldCountProgress ? true : undefined,
        },
        include: attendanceInclude,
      });
    });
  } else {
    result = await prisma.lessonAttendance.update({
      where: { id: attendanceId },
      data: {
        ...(data.status && { status: data.status }),
        ...(signatureId && {
          signature: { connect: { id: signatureId } },
          signed_at: new Date(),
        }),
      },
      include: attendanceInclude,
    });
  }

  // Clean up old signature file after successful transaction (S3 ops can't be rolled back)
  if (oldSignatureIdToCleanup) {
    try {
      await robustDeleteFile(oldSignatureIdToCleanup);
      logger.info("Old signature file cleaned up during re-sign (updateAndSign)", {
        attendanceId,
        oldSignatureId: oldSignatureIdToCleanup,
        newSignatureId: signatureId,
      });
    } catch (cleanupErr) {
      logger.error("Failed to clean up old signature file during re-sign (updateAndSign)", {
        attendanceId,
        oldSignatureId: oldSignatureIdToCleanup,
        error: cleanupErr instanceof Error ? cleanupErr.message : String(cleanupErr),
      });
      await notifyFileOperationError({
        operation: "cleanup",
        fileName: `old-attendance-signature-${oldSignatureIdToCleanup}`,
        fileId: oldSignatureIdToCleanup,
        errorMessage: cleanupErr instanceof Error ? cleanupErr.message : String(cleanupErr),
      });
    }
  }

  return result;
}

// Bulk update attendance statuses for a lesson
// Handles progress reversal when status changes from PRESENT
export interface BulkAttendanceUpdate {
  studentId: string;
  status: AttendanceStatus;
}

async function bulkUpdateAttendancesService(
  lessonId: string,
  updates: BulkAttendanceUpdate[]
): Promise<AttendanceWithRelations[]> {
  if (!lessonId) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("lessonId"));
  }

  if (!updates || updates.length === 0) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("updates"));
  }

  // Verify lesson exists with chapters for progress tracking
  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId, deleted_at: null },
    include: {
      chapters: {
        select: {
          id: true,
          classes: { select: { id: true } },
        },
      },
      attendances: {
        where: { deleted_at: null },
        select: {
          id: true,
          student_id: true,
          status: true,
          signature_id: true,
          progress_counted: true,
        },
      },
    },
  });

  if (!lesson) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Lesson"));
  }

  // Check if lesson is completed or cancelled - cannot modify attendance
  if (isLessonLocked(lesson.status)) {
    throw new BadRequestError(serviceMessages.validation.lessonCompletedOrCancelled(lesson.status));
  }

  // Create a map of current attendances for quick lookup
  const attendanceMap = new Map(lesson.attendances.map(a => [a.student_id, a]));

  // Perform bulk update in a transaction, handling progress changes
  await prisma.$transaction(async tx => {
    for (const update of updates) {
      const existing = attendanceMap.get(update.studentId);
      if (!existing) {
        continue;
      }

      // Skip if status is not changing
      if (existing.status === update.status) {
        continue;
      }

      // Check if attendance has been signed - cannot change status after signature
      if (existing.signature_id) {
        throw new BadRequestError(serviceMessages.validation.cannotModifySignedAttendance());
      }

      // Check if status is changing FROM PRESENT and progress was counted
      const isChangingFromPresent =
        existing.status === AttendanceStatus.PRESENT && update.status !== AttendanceStatus.PRESENT;

      const shouldReverseProgress = isChangingFromPresent && existing.progress_counted;

      if (shouldReverseProgress) {
        // Reverse progress for this student
        await reverseProgressForRemovedStudent(
          tx,
          existing.student_id,
          existing.id,
          lesson.chapters
        );

        // Update with progress_counted = false
        await tx.lessonAttendance.update({
          where: { id: existing.id },
          data: {
            status: update.status,
            progress_counted: false,
          },
        });
      } else {
        // Simple status update
        await tx.lessonAttendance.update({
          where: { id: existing.id },
          data: {
            status: update.status,
          },
        });
      }
    }
  });

  // Return updated attendances
  return getAttendancesByLessonService(lessonId);
}

/**
 * Count how many students have signed their attendance for a lesson.
 * Used to check if lesson can be deleted/cancelled.
 */
async function countSignedAttendances(lessonId: string): Promise<number> {
  return prisma.lessonAttendance.count({
    where: {
      lesson_id: lessonId,
      deleted_at: null,
      signature_id: { not: null },
    },
  });
}

/**
 * Result of a bulk sign operation
 */
export interface BulkSignResult {
  signed: AttendanceWithRelations[];
  skipped: { studentId: string; reason: string }[];
  totalSigned: number;
  totalSkipped: number;
}

/**
 * Bulk sign attendances for a lesson.
 * Signs multiple students' attendances with the same signature file.
 * Handles progress counting for each student individually.
 *
 * Eligible students: PENDING or PRESENT status, not already signed, not ABSENT/EXCUSED.
 * PENDING students are auto-promoted to PRESENT when signed.
 */
async function bulkSignAttendancesService(
  lessonId: string,
  studentIds: string[],
  signatureId: string
): Promise<BulkSignResult> {
  if (!lessonId) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("lessonId"));
  }

  if (!studentIds || studentIds.length === 0) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("studentIds"));
  }

  if (!signatureId) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("signatureId"));
  }

  // Verify lesson exists with chapters
  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId, deleted_at: null },
    select: {
      id: true,
      start: true,
      end: true,
      status: true,
      chapters: {
        select: {
          id: true,
          classes: { select: { id: true } },
        },
      },
    },
  });

  if (!lesson) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Lesson"));
  }

  // Check if lesson is locked
  if (isLessonLocked(lesson.status)) {
    throw new BadRequestError(serviceMessages.validation.lessonCompletedOrCancelled(lesson.status));
  }

  // Prevent signing before lesson start
  const now = new Date();
  if (now < lesson.start) {
    throw new BadRequestError(serviceMessages.validation.cannotSignBeforeLessonStart());
  }

  // Regulatory: Prevent signing after the signing window expires
  validateSigningWindow(lesson.end);

  // Verify signature file exists
  const signatureFile = await prisma.file.findUnique({
    where: { id: signatureId },
  });

  if (!signatureFile) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Signature file"));
  }

  // Fetch all attendances for the specified students in this lesson
  const attendances = await prisma.lessonAttendance.findMany({
    where: {
      lesson_id: lessonId,
      student_id: { in: studentIds },
      deleted_at: null,
    },
    include: {
      signature: true,
    },
  });

  // Create a map for quick lookup
  const attendanceMap = new Map(attendances.map(a => [a.student_id, a]));

  const signed: AttendanceWithRelations[] = [];
  const skipped: { studentId: string; reason: string }[] = [];

  // Process each student in a transaction
  const result = await prisma.$transaction(async tx => {
    for (const studentId of studentIds) {
      const attendance = attendanceMap.get(studentId);

      // Skip if no attendance record found
      if (!attendance) {
        skipped.push({ studentId, reason: "no_attendance_record" });
        continue;
      }

      // Skip ABSENT/EXCUSED — explicit instructor decisions
      if (
        attendance.status === AttendanceStatus.ABSENT ||
        attendance.status === AttendanceStatus.EXCUSED
      ) {
        skipped.push({ studentId, reason: `status_${attendance.status.toLowerCase()}` });
        continue;
      }

      // Skip if already signed (don't re-sign in bulk)
      if (attendance.signature_id) {
        skipped.push({ studentId, reason: "already_signed" });
        continue;
      }

      // Determine if we need to change status from PENDING to PRESENT
      const needsStatusChange = attendance.status === AttendanceStatus.PENDING;

      // Count progress if not already counted
      const shouldCountProgress = !attendance.progress_counted;

      if (shouldCountProgress) {
        await incrementProgressForStudent(tx, studentId, attendance.id, lesson.chapters);
      }

      // Update attendance with signature
      const updated = await tx.lessonAttendance.update({
        where: { id: attendance.id },
        data: {
          ...(needsStatusChange && { status: AttendanceStatus.PRESENT }),
          signature: { connect: { id: signatureId } },
          signed_at: new Date(),
          progress_counted: true,
        },
        include: attendanceInclude,
      });

      signed.push(updated);
    }

    return { signed, skipped };
  });

  logger.info("Bulk sign completed", {
    lessonId,
    signatureId,
    totalSigned: result.signed.length,
    totalSkipped: result.skipped.length,
    skippedReasons: result.skipped.map(s => ({ studentId: s.studentId, reason: s.reason })),
  });

  return {
    signed: result.signed,
    skipped: result.skipped,
    totalSigned: result.signed.length,
    totalSkipped: result.skipped.length,
  };
}

/**
 * Cascade cleanup when a chapter is soft-deleted.
 * Removes all ChapterCompletion records for the chapter and decrements
 * the corresponding TrainingProgress completed_hours for each affected student/class.
 *
 * Call this function when soft-deleting a chapter to prevent orphaned completion records
 * from inflating student progress.
 */
async function cascadeChapterSoftDelete(
  chapterId: string,
  tx?: Prisma.TransactionClient
): Promise<{ completionsRemoved: number; studentsAffected: number }> {
  const client = tx || prisma;

  // Find all completions for this chapter
  const completions = await client.chapterCompletion.findMany({
    where: { chapter_id: chapterId },
    select: {
      id: true,
      student_id: true,
      class_id: true,
    },
  });

  if (completions.length === 0) {
    logger.info("Chapter soft-delete cascade: no completions to clean up", { chapterId });
    return { completionsRemoved: 0, studentsAffected: 0 };
  }

  logger.info("Chapter soft-delete cascade initiated", {
    chapterId,
    totalCompletions: completions.length,
  });

  // Group completions by student_id + class_id to know hours to decrement
  const hoursPerStudentClass = new Map<
    string,
    { studentId: string; classId: string; count: number }
  >();
  for (const completion of completions) {
    const key = `${completion.student_id}:${completion.class_id}`;
    const existing = hoursPerStudentClass.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      hoursPerStudentClass.set(key, {
        studentId: completion.student_id,
        classId: completion.class_id,
        count: 1,
      });
    }
  }

  // Decrement TrainingProgress for each affected student/class pair
  for (const [, { studentId, classId, count }] of hoursPerStudentClass) {
    const trainingProgress = await client.trainingProgress.findFirst({
      where: {
        student_id: studentId,
        class_id: classId,
        type: "THEORY",
        deleted_at: null,
      },
    });

    if (trainingProgress) {
      const newHours = Math.max(0, trainingProgress.completed_hours - count);
      await client.trainingProgress.update({
        where: { id: trainingProgress.id },
        data: { completed_hours: newHours },
      });

      logger.info("Chapter cascade: training progress decremented", {
        chapterId,
        studentId,
        classId,
        trainingProgressId: trainingProgress.id,
        previousHours: trainingProgress.completed_hours,
        decrementedBy: count,
        newHours,
      });
    }
  }

  // Delete all ChapterCompletion records for this chapter
  const deleted = await client.chapterCompletion.deleteMany({
    where: { chapter_id: chapterId },
  });

  logger.info("Chapter soft-delete cascade completed", {
    chapterId,
    completionsRemoved: deleted.count,
    studentsAffected: hoursPerStudentClass.size,
  });

  return {
    completionsRemoved: deleted.count,
    studentsAffected: hoursPerStudentClass.size,
  };
}

export {
  getAttendancesByLessonService,
  getAttendanceService,
  updateAttendanceService,
  signAttendanceService,
  updateAndSignAttendanceService,
  bulkUpdateAttendancesService,
  bulkSignAttendancesService,
  syncLessonAttendances,
  restoreAttendanceIfExists,
  reverseProgressForRemovedStudent,
  incrementProgressForStudent,
  countSignedAttendances,
  cascadeChapterSoftDelete,
  attendanceInclude,
};
