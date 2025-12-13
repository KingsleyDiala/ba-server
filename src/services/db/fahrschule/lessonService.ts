import { Lesson, LessonStatus, Prisma } from "@prisma/client";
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
import { syncLessonAttendances, countSignedAttendances } from "./lessonAttendanceService.js";
import i18next from "i18next";
import { format } from "date-fns";

// Return all lessons
async function getAllLessonsService() {
  return prisma.lesson.findMany({
    where: { deleted_at: null },
    include: {
      instructor: true,
      chapters: { where: { deleted_at: null } },
      students: { where: { deleted_at: null }, include: { image: true } },
      attendances: {
        where: { deleted_at: null },
        include: {
          student: { include: { image: true } },
          signature: true,
        },
      },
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
      attendances: {
        where: { deleted_at: null },
        include: {
          student: { include: { image: true } },
          signature: true,
        },
      },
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

/**
 * Validate that lesson dates fall within the course period
 */
async function validateLessonDatesWithinCourse(
  trainingCourseId: string,
  lessonStart: string | Date,
  lessonEnd: string | Date
): Promise<void> {
  const course = await prisma.trainingCourse.findUnique({
    where: { id: trainingCourseId },
    select: { start_date: true, end_date: true },
  });

  if (!course || !course.start_date || !course.end_date) {
    // If course doesn't have dates, skip validation
    return;
  }

  const lessonStartDate = new Date(lessonStart);
  const lessonEndDate = new Date(lessonEnd);
  const courseStartDate = new Date(course.start_date);
  const courseEndDate = new Date(course.end_date);

  // Check if lesson falls within course dates
  if (lessonStartDate < courseStartDate || lessonEndDate > courseEndDate) {
    const courseStart = format(courseStartDate, "dd.MM.yyyy");
    const courseEnd = format(courseEndDate, "dd.MM.yyyy");
    throw new BadRequestError(
      serviceMessages.validation.lessonOutsideCourseDates(courseStart, courseEnd)
    );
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

  // Validate that lesson dates fall within course dates
  if (payload.start && payload.end) {
    await validateLessonDatesWithinCourse(payload.training_course_id, payload.start, payload.end);
  }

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
      status: payload.status || LessonStatus.SCHEDULED,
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
      attendances: { where: { deleted_at: null } },
      training_course: {
        include: {
          classes: { where: { deleted_at: null } },
          students: { where: { deleted_at: null }, include: { image: true } },
        },
      },
    },
  });

  // Sync attendance records for students assigned to the lesson
  if (payload.students_id?.length) {
    await syncLessonAttendances(record.id);
  }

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
      instructor_id: true,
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

  // Check if trying to cancel lesson with signed attendances
  if (data.status === LessonStatus.CANCELLED && existingLesson.status !== LessonStatus.CANCELLED) {
    const signedCount = await countSignedAttendances(id);
    if (signedCount > 0) {
      throw new BadRequestError(
        serviceMessages.validation.cannotCancelLessonWithSignatures(signedCount)
      );
    }
  }

  // Check for signed attendances to apply selective protection rules
  const signedCount = await countSignedAttendances(id);
  if (signedCount > 0) {
    // Rule 1: Cannot remove chapters (but can add new ones)
    if (data.chapter_id !== undefined) {
      const existingChapterIds = existingLesson.chapters.map(ch => ch.id);
      const newChapterIds = data.chapter_id || [];

      // Check if any existing chapters are being removed
      const removedChapters = existingChapterIds.filter(id => !newChapterIds.includes(id));
      if (removedChapters.length > 0) {
        throw new BadRequestError(
          serviceMessages.validation.cannotRemoveChaptersWithSignatures(signedCount)
        );
      }
    }

    // Rule 2: Cannot add students (but removing unsigned students is handled by syncLessonAttendances)
    if (data.students_id !== undefined) {
      const existingStudentIds = existingLesson.attendances.map(att => att.student_id);
      const newStudentIds = data.students_id || [];

      // Check if any new students are being added
      const addedStudents = newStudentIds.filter(id => !existingStudentIds.includes(id));
      if (addedStudents.length > 0) {
        throw new BadRequestError(
          serviceMessages.validation.cannotAddStudentsWithSignatures(signedCount)
        );
      }
    }

    // Rule 3: Cannot change instructor
    if (data.instructor_id && data.instructor_id !== existingLesson.instructor_id) {
      throw new BadRequestError(
        serviceMessages.validation.cannotChangeInstructorWithSignatures(signedCount)
      );
    }

    // Rule 4: Cannot change date/time
    const dateTimeChanged =
      (data.start && new Date(data.start).getTime() !== existingLesson.start.getTime()) ||
      (data.end && new Date(data.end).getTime() !== existingLesson.end.getTime());

    if (dateTimeChanged) {
      throw new BadRequestError(
        serviceMessages.validation.cannotChangeDatetimeWithSignatures(signedCount)
      );
    }
  }

  // Validate that lesson dates fall within course dates (if dates are being changed)
  if (data.start || data.end) {
    const newStart = data.start || existingLesson.start;
    const newEnd = data.end || existingLesson.end;
    await validateLessonDatesWithinCourse(existingLesson.training_course_id, newStart, newEnd);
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

  // Check if date/time has changed - if so, set status to RESCHEDULED
  let statusUpdate: {
    status?: LessonStatus;
    prev_start?: Date;
    prev_end?: Date;
  } = {};
  const startChanged =
    data.start && new Date(data.start).getTime() !== existingLesson.start.getTime();
  const endChanged = data.end && new Date(data.end).getTime() !== existingLesson.end.getTime();

  if (startChanged || endChanged) {
    statusUpdate = {
      status: LessonStatus.RESCHEDULED,
      prev_start: existingLesson.start,
      prev_end: existingLesson.end,
    };
  }

  // Prepare update data - remove relation fields that will be handled separately
  const { chapter_id, students_id, ...updateData } = data;

  // Use a transaction for the update and progress tracking
  const record = await prisma.$transaction(async tx => {
    // Note: Progress tracking is now handled by the attendance service
    // when a student's attendance status is PRESENT and they sign.
    // Lesson completion status no longer affects progress.

    // Update lesson
    const updatedLesson = await tx.lesson.update({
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

    // --- Sync attendances if students were modified ---
    // This handles both adding new students and removing students
    // If a student was removed and had progress counted, it will be reversed
    if (students_id !== undefined) {
      await syncLessonAttendances(id, tx);
    }

    return updatedLesson;
  });

  return record;
}

// Delete lessons
async function deleteLessonsService(ids: string[]): Promise<Prisma.BatchPayload> {
  if (!ids || !Array.isArray(ids) || !ids.length) {
    throw new BadRequestError(serviceMessages.validation.idsRequired("lesson"));
  }

  await checkLessonExist(ids);

  // Check each lesson for signed attendances
  for (const lessonId of ids) {
    const signedCount = await countSignedAttendances(lessonId);
    if (signedCount > 0) {
      throw new BadRequestError(
        serviceMessages.validation.cannotDeleteLessonWithSignatures(signedCount)
      );
    }
  }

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
