import { Lesson, Prisma } from "@prisma/client";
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

  // Get the chapters with their class associations
  const chapters = await prisma.chapter.findMany({
    where: {
      id: { in: chapterIds },
      deleted_at: null,
    },
    select: {
      id: true,
      name: true,
      class_id: true,
    },
  });

  // Find chapters that don't belong to any of the course's classes
  const invalidChapters = chapters.filter(chapter => !courseClassIds.includes(chapter.class_id));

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

  // Get the lesson to find its training_course_id
  const existingLesson = await prisma.lesson.findUnique({
    where: { id },
    select: { training_course_id: true },
  });

  // Validate that chapters belong to classes in the course
  if (data.chapter_id?.length && existingLesson) {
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
    const existingLesson = await prisma.lesson.findUnique({
      where: { id },
      include: { students: true, instructor: true },
    });

    await validateInstructorAvailability({ ...data, id: id }, existingLesson);
    await validateStudentAvailability({ ...data, id: id }, existingLesson);
  }

  // Prepare update data - remove relation fields that will be handled separately
  const { chapter_id, students_id, ...updateData } = data;

  // Update lesson
  const record = await prisma.lesson.update({
    where: { id },
    data: {
      ...updateData,
      chapters: chapter_id ? { set: chapter_id.map((id: string) => ({ id })) } : undefined,
      students: students_id ? { set: students_id.map((id: string) => ({ id })) } : undefined,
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
