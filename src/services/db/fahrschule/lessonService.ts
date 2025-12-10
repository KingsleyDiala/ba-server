import { AttendanceStatus, Lesson, LessonStatus, Prisma } from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { BadRequestError, NotFoundError } from "@/middleware/appError.js";
import {
  LessonBody,
  validateInstructorAvailability,
  validateStudentAvailability,
  validateTrainingCourse,
} from "@/utils/fahrschule/course.js";
import { validateStudents } from "./students.js";
import { serviceMessages } from "@/utils/service-translation-helper.js";
import { validateMultipleStudentsDocumentsForActivity } from "@/utils/document-validation-helper.js";
import i18next from "i18next";

// Return all lessons
async function getAllLessonsService() {
  return prisma.lesson.findMany({
    where: { deleted_at: null },
    include: {
      instructor: true,
      chapters: { where: { deleted_at: null } },
      students: { where: { deleted_at: null }, include: { image: true } },
      training_course: {
        include: {
          classes: { where: { deleted_at: null } },
          students: { where: { deleted_at: null }, include: { image: true } },
        },
      },
    },
    orderBy: { start: "desc" },
  });
}

// Return single lesson
async function getLessonService(id: string): Promise<Lesson> {
  if (!id) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("ID"));
  }
  await checkLessonExist(id);

  return prisma.lesson.findUnique({
    where: { id },
    include: {
      instructor: true,
      chapters: { where: { deleted_at: null } },
      students: { where: { deleted_at: null }, include: { image: true } },
      training_course: {
        include: {
          classes: { where: { deleted_at: null } },
          students: { where: { deleted_at: null }, include: { image: true } },
        },
      },
    },
  });
}

// Validate that chapters belong to classes in the course
async function validateChaptersForCourse(
  chapterIds: string[],
  trainingCourseId: string,
  language: string = "en"
) {
  if (!chapterIds || chapterIds.length === 0) {
    return;
  }

  // Get the course with its classes
  const course = await prisma.trainingCourse.findUnique({
    where: { id: trainingCourseId },
    include: {
      classes: {
        where: { deleted_at: null },
        select: { id: true },
      },
    },
  });

  if (!course) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Training Course"));
  }

  const courseClassIds = course.classes.map(c => c.id);

  // Get the chapters with their class associations (now many-to-many)
  const chapters = await prisma.chapter.findMany({
    where: {
      id: { in: chapterIds },
      deleted_at: null,
    },
    select: {
      id: true,
      name: true,
      classes: {
        select: { id: true },
      },
    },
  });

  // Find chapters that don't belong to ANY of the course's classes
  const invalidChapters = chapters.filter(
    chapter => !chapter.classes.some(c => courseClassIds.includes(c.id))
  );

  if (invalidChapters.length > 0) {
    const invalidChapterNames = invalidChapters.map(ch => ch.name).join(", ");
    const errorMessage = i18next.t("errors:lesson.invalid_chapters_for_course", {
      lng: language,
      chapterNames: invalidChapterNames,
    });
    throw new BadRequestError(errorMessage);
  }
}

// Create lesson
interface CreateLessonInput {
  payload: LessonBody & { training_course_id: string };
  language?: string;
}

async function createLessonService({ payload, language = "en" }: CreateLessonInput) {
  // Validate required fields
  if (!payload.instructor_id) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("instructor_id"));
  }

  // Validate training course
  await validateTrainingCourse(payload.training_course_id);

  // Validate that chapters belong to classes in the course
  if (payload.chapter_id?.length) {
    await validateChaptersForCourse(payload.chapter_id, payload.training_course_id, language);
  }

  // Validate students
  if (payload.students_id?.length) {
    await validateStudents(payload.students_id);
  }

  // Check if all students have required documents signed before assigning to lesson
  if (payload.students_id?.length) {
    await validateMultipleStudentsDocumentsForActivity(payload.students_id, "lesson");
  }

  // Validate availability
  await validateInstructorAvailability(payload);
  if (payload.students_id) {
    await validateStudentAvailability(payload);
  }

  // Create lesson
  const record = await prisma.lesson.create({
    data: {
      training_course_id: payload.training_course_id,
      start: payload.start,
      end: payload.end,
      instructor_id: payload.instructor_id,
      description: payload.description,
      status: payload.status || "GEPLANT",
      chapters: payload.chapter_id?.length
        ? {
            connect: payload.chapter_id.map((id: string) => ({ id })),
          }
        : undefined,
      students: {
        connect: payload.students_id?.map((id: string) => ({ id })) || [],
      },
    },
    include: {
      instructor: true,
      chapters: { where: { deleted_at: null } },
      students: { where: { deleted_at: null }, include: { image: true } },
      training_course: {
        include: {
          classes: { where: { deleted_at: null } },
          students: { where: { deleted_at: null }, include: { image: true } },
        },
      },
    },
  });

  return record;
}

// Update lesson
interface UpdateLessonInput {
  id: string;
  data: Partial<LessonBody>;
  language?: string;
}

async function updateLessonService({ id, data, language = "en" }: UpdateLessonInput) {
  if (!id) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("Lesson ID"));
  }
  await checkLessonExist(id);

  // Get the lesson with full details for status change detection
  const existingLesson = await prisma.lesson.findUnique({
    where: { id },
    select: {
      training_course_id: true,
      start: true,
      end: true,
      status: true,
      progress_counted: true,
      chapters: { select: { id: true, classes: { select: { id: true } } } },
      attendances: {
        where: { deleted_at: null },
        select: { id: true, student_id: true, status: true, progress_counted: true },
      },
    },
  });

  if (!existingLesson) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Lesson"));
  }

  // Validate that chapters belong to classes in the course
  if (data.chapter_id?.length) {
    await validateChaptersForCourse(data.chapter_id, existingLesson.training_course_id, language);
  }

  // Validate inputs
  if (data.students_id?.length) {
    await validateStudents(data.students_id);
  }

  // Check if all students have required documents signed before assigning to lesson
  if (data.students_id?.length) {
    await validateMultipleStudentsDocumentsForActivity(data.students_id, "lesson");
  }

  // Validate availability
  if (data.start || data.end || data.instructor_id || data.students_id) {
    const lessonForAvailability = await prisma.lesson.findUnique({
      where: { id },
      include: { students: true, instructor: true },
    });

    await validateInstructorAvailability({ ...data, id: id }, lessonForAvailability);
    await validateStudentAvailability({ ...data, id: id }, lessonForAvailability);
  }

  // Check if date/time has changed - if so, set status to VERSCHOBEN
  let statusUpdate: {
    status?: LessonStatus;
    prev_start?: Date;
    prev_end?: Date;
    progress_counted?: boolean;
  } = {};
  const startChanged =
    data.start && new Date(data.start).getTime() !== existingLesson.start.getTime();
  const endChanged = data.end && new Date(data.end).getTime() !== existingLesson.end.getTime();

  if (startChanged || endChanged) {
    statusUpdate = {
      status: LessonStatus.VERSCHOBEN,
      prev_start: existingLesson.start,
      prev_end: existingLesson.end,
    };
  }

  // Prepare update data - remove relation fields that will be handled separately
  const { chapter_id, students_id, ...updateData } = data;

  // Use a transaction for the update and progress tracking
  const record = await prisma.$transaction(async tx => {
    // --- Handle lesson completion: Update student progress ---
    const isBeingCompleted =
      data.status === LessonStatus.ABGESCHLOSSEN &&
      existingLesson.status !== LessonStatus.ABGESCHLOSSEN;

    if (isBeingCompleted && !existingLesson.progress_counted) {
      await updateStudentProgressOnCompletion(tx, existingLesson);
      statusUpdate.progress_counted = true;
    }

    // --- Handle undo: Reverse progress if lesson is being un-completed ---
    const isBeingUncompleted =
      data.status &&
      data.status !== LessonStatus.ABGESCHLOSSEN &&
      existingLesson.status === LessonStatus.ABGESCHLOSSEN &&
      existingLesson.progress_counted;

    if (isBeingUncompleted) {
      await reverseStudentProgressOnUndo(tx, existingLesson);
      statusUpdate.progress_counted = false;
    }

    // Update lesson
    return tx.lesson.update({
      where: { id },
      data: {
        ...updateData,
        ...statusUpdate,
        chapters: chapter_id ? { set: chapter_id.map((id: string) => ({ id })) } : undefined,
        students: students_id ? { set: students_id.map((id: string) => ({ id })) } : undefined,
      },
      include: {
        instructor: true,
        chapters: {
          where: { deleted_at: null },
          include: { classes: { select: { id: true, name: true } } },
        },
        students: { where: { deleted_at: null }, include: { image: true } },
        attendances: { where: { deleted_at: null } },
        training_course: {
          include: {
            classes: { where: { deleted_at: null } },
            students: { where: { deleted_at: null }, include: { image: true } },
          },
        },
      },
    });
  });

  return record;
}

/**
 * Update student progress when a lesson is marked as complete.
 * For each student who attended (ANWESEND), increment their TrainingProgress
 * for all classes that have the lesson's chapters.
 */
async function updateStudentProgressOnCompletion(
  tx: Prisma.TransactionClient,
  existingLesson: {
    chapters: { id: string; classes: { id: string }[] }[];
    attendances: {
      id: string;
      student_id: string;
      status: AttendanceStatus;
      progress_counted: boolean;
    }[];
  }
) {
  // Get chapters with their class associations
  const chapterCount = existingLesson.chapters.length;
  if (chapterCount === 0) return;

  // Get all class IDs that have these chapters
  const classIdsWithChapters = new Set<string>();
  for (const chapter of existingLesson.chapters) {
    for (const cls of chapter.classes) {
      classIdsWithChapters.add(cls.id);
    }
  }

  // For each student who attended (ANWESEND) and hasn't been counted yet
  for (const attendance of existingLesson.attendances) {
    if (attendance.status !== AttendanceStatus.ANWESEND || attendance.progress_counted) {
      continue;
    }

    // Get student's enrolled classes
    const student = await tx.student.findUnique({
      where: { id: attendance.student_id },
      select: { classes: { select: { id: true } } },
    });

    if (!student) continue;

    // Find intersection of student's classes and chapter's classes
    const studentClassIds = student.classes.map(c => c.id);
    const classesToUpdate = studentClassIds.filter(classId => classIdsWithChapters.has(classId));

    // Update progress for each matching class
    for (const classId of classesToUpdate) {
      // Find or create training progress for "Theorie" type
      let trainingProgress = await tx.trainingProgress.findFirst({
        where: {
          student_id: attendance.student_id,
          class_id: classId,
          type: "Theorie",
          deleted_at: null,
        },
      });

      if (trainingProgress) {
        // Increment completed hours by number of chapters (1 chapter = 1 hour)
        await tx.trainingProgress.update({
          where: { id: trainingProgress.id },
          data: { completed_hours: { increment: chapterCount } },
        });
      }
      // Note: If no training progress exists, we skip - it should be created when student enrolls
    }

    // Mark attendance as progress counted
    await tx.lessonAttendance.update({
      where: { id: attendance.id },
      data: { progress_counted: true },
    });
  }
}

/**
 * Reverse student progress when a lesson is unmarked as complete (undo).
 * For each student whose progress was counted, decrement their TrainingProgress.
 */
async function reverseStudentProgressOnUndo(
  tx: Prisma.TransactionClient,
  existingLesson: {
    chapters: { id: string; classes: { id: string }[] }[];
    attendances: {
      id: string;
      student_id: string;
      status: AttendanceStatus;
      progress_counted: boolean;
    }[];
  }
) {
  const chapterCount = existingLesson.chapters.length;
  if (chapterCount === 0) return;

  // Get all class IDs that have these chapters
  const classIdsWithChapters = new Set<string>();
  for (const chapter of existingLesson.chapters) {
    for (const cls of chapter.classes) {
      classIdsWithChapters.add(cls.id);
    }
  }

  // For each student whose progress was counted
  for (const attendance of existingLesson.attendances) {
    if (!attendance.progress_counted) {
      continue;
    }

    // Get student's enrolled classes
    const student = await tx.student.findUnique({
      where: { id: attendance.student_id },
      select: { classes: { select: { id: true } } },
    });

    if (!student) continue;

    // Find intersection of student's classes and chapter's classes
    const studentClassIds = student.classes.map(c => c.id);
    const classesToUpdate = studentClassIds.filter(classId => classIdsWithChapters.has(classId));

    // Decrement progress for each matching class
    for (const classId of classesToUpdate) {
      const trainingProgress = await tx.trainingProgress.findFirst({
        where: {
          student_id: attendance.student_id,
          class_id: classId,
          type: "Theorie",
          deleted_at: null,
        },
      });

      if (trainingProgress) {
        // Decrement completed hours (don't go below 0)
        const newHours = Math.max(0, trainingProgress.completed_hours - chapterCount);
        await tx.trainingProgress.update({
          where: { id: trainingProgress.id },
          data: { completed_hours: newHours },
        });
      }
    }

    // Reset attendance progress_counted flag
    await tx.lessonAttendance.update({
      where: { id: attendance.id },
      data: { progress_counted: false },
    });
  }
}

// Delete lessons
async function deleteLessonsService(ids: string[]): Promise<Prisma.BatchPayload> {
  if (!ids || !Array.isArray(ids) || !ids.length) {
    throw new BadRequestError(serviceMessages.validation.idsRequired("lesson"));
  }

  await checkLessonExist(ids);

  return prisma.lesson.updateMany({
    where: { id: { in: ids } },
    data: { deleted_at: new Date() },
  });
}

// Check lesson exists
async function checkLessonExist(id: string | string[]): Promise<boolean> {
  if (typeof id === "string") {
    if (!id) {
      throw new BadRequestError(serviceMessages.validation.idRequired("lesson"));
    }
    const record = await prisma.lesson.findUnique({
      where: { id, deleted_at: null },
    });
    if (!record) {
      throw new NotFoundError(serviceMessages.validation.recordNotFound("Lesson"));
    }
    return true;
  } else {
    if (!id.length) {
      throw new BadRequestError(serviceMessages.validation.idsRequired("lesson"));
    }
    const lessons = await prisma.lesson.findMany({
      where: { id: { in: id }, deleted_at: null },
      select: { id: true },
    });
    const foundIds = lessons.map(x => x.id);
    if (foundIds.length < id.length) {
      const invalidIds = id.filter(id => !foundIds.includes(id));
      throw new NotFoundError(
        serviceMessages.validation.invalidIds("lesson", invalidIds.join(", "))
      );
    }
    return true;
  }
}

export {
  getAllLessonsService,
  getLessonService,
  createLessonService,
  updateLessonService,
  deleteLessonsService,
  checkLessonExist,
};
