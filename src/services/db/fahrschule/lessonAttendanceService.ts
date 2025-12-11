import { AttendanceStatus, LessonStatus, Prisma } from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { BadRequestError, NotFoundError } from "@/middleware/appError.js";
import { serviceMessages } from "@/utils/service-translation-helper.js";

// Lesson statuses that don't allow attendance modifications
const LOCKED_LESSON_STATUSES: LessonStatus[] = [LessonStatus.ABGESCHLOSSEN, LessonStatus.ABGESAGT];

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
        status: AttendanceStatus.AUSSTEHEND,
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
  if (chapters.length === 0) return;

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

  if (completions.length === 0) return;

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
        type: "Theorie",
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
    }
  }

  // Delete the chapter completion records
  await client.chapterCompletion.deleteMany({
    where: {
      lesson_attendance_id: attendanceId,
      student_id: studentId,
    },
  });
}

/**
 * Increment progress for a student when attendance is confirmed (ANWESEND + signature).
 * Only counts chapters that haven't been completed before for this student/class.
 * Creates ChapterCompletion records to prevent duplicate counting.
 */
async function incrementProgressForStudent(
  client: Prisma.TransactionClient | typeof prisma,
  studentId: string,
  attendanceId: string,
  chapters: { id: string; classes: { id: string }[] }[]
): Promise<number> {
  if (chapters.length === 0) return 0;

  // Get student's enrolled classes
  const student = await client.student.findUnique({
    where: { id: studentId },
    select: { classes: { select: { id: true } } },
  });

  if (!student) return 0;

  const studentClassIds = new Set(student.classes.map(c => c.id));
  let totalChaptersCountedAcrossClasses = 0;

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
          type: "Theorie",
          deleted_at: null,
        },
      });

      if (trainingProgress) {
        await client.trainingProgress.update({
          where: { id: trainingProgress.id },
          data: { completed_hours: { increment: 1 } },
        });
        totalChaptersCountedAcrossClasses++;
      }
    }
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

  // Check if status is changing FROM ANWESEND to something else
  const isChangingFromAnwesend =
    data.status &&
    existing.status === AttendanceStatus.ANWESEND &&
    data.status !== AttendanceStatus.ANWESEND;

  // If progress was counted and status is changing from ANWESEND, reverse the progress
  if (isChangingFromAnwesend && existing.progress_counted) {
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
// - If status is AUSSTEHEND (pending), auto-change to ANWESEND and sign
// - If status is ANWESEND, just sign
// - If status is ABWESEND or ENTSCHULDIGT, reject (explicit instructor decision)
// - If status becomes ANWESEND + signature and progress hasn't been counted, increment progress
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

  // Check if signing is allowed based on current status
  // ABWESEND (absent) and ENTSCHULDIGT (excused) are explicit instructor decisions - cannot be overridden
  if (
    existing.status === AttendanceStatus.ABWESEND ||
    existing.status === AttendanceStatus.ENTSCHULDIGT
  ) {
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

  // Determine if we need to change status from AUSSTEHEND to ANWESEND
  const needsStatusChange = existing.status === AttendanceStatus.AUSSTEHEND;

  // After signing, status will be ANWESEND - check if we should count progress
  // Don't count again if re-signing
  const shouldCountProgress = !existing.progress_counted && !isResigning;

  // Use transaction to update status (if needed), sign, and count progress
  return prisma.$transaction(async tx => {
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
        ...(needsStatusChange && { status: AttendanceStatus.ANWESEND }),
        signature: { connect: { id: signatureId } },
        signed_at: new Date(),
        progress_counted: true,
      },
      include: attendanceInclude,
    });
  });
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

  // Check if status is changing FROM ANWESEND to something else
  const isChangingFromAnwesend =
    data.status &&
    existing.status === AttendanceStatus.ANWESEND &&
    data.status !== AttendanceStatus.ANWESEND;

  // Check if we should count progress:
  // - Final status is ANWESEND
  // - Signature is being added (or already exists)
  // - Progress not yet counted
  const willHaveSignature = signatureId || existing.signature_id;
  const shouldCountProgress =
    finalStatus === AttendanceStatus.ANWESEND && willHaveSignature && !existing.progress_counted;

  // Check if we should reverse progress:
  // - Status is changing FROM ANWESEND
  // - Progress was counted
  const shouldReverseProgress = isChangingFromAnwesend && existing.progress_counted;

  // Use transaction if we need to update progress
  if (shouldCountProgress || shouldReverseProgress) {
    return prisma.$transaction(async tx => {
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
  }

  return prisma.lessonAttendance.update({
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

// Bulk update attendance statuses for a lesson
// Handles progress reversal when status changes from ANWESEND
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
      if (!existing) continue;

      // Skip if status is not changing
      if (existing.status === update.status) continue;

      // Check if attendance has been signed - cannot change status after signature
      if (existing.signature_id) {
        throw new BadRequestError(serviceMessages.validation.cannotModifySignedAttendance());
      }

      // Check if status is changing FROM ANWESEND and progress was counted
      const isChangingFromAnwesend =
        existing.status === AttendanceStatus.ANWESEND &&
        update.status !== AttendanceStatus.ANWESEND;

      const shouldReverseProgress = isChangingFromAnwesend && existing.progress_counted;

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

export {
  getAttendancesByLessonService,
  getAttendanceService,
  updateAttendanceService,
  signAttendanceService,
  updateAndSignAttendanceService,
  bulkUpdateAttendancesService,
  syncLessonAttendances,
  restoreAttendanceIfExists,
  reverseProgressForRemovedStudent,
  incrementProgressForStudent,
  countSignedAttendances,
  attendanceInclude,
};
