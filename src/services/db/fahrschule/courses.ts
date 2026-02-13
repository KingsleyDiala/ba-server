import {
  AttendanceStatus,
  LessonStatus,
  Prisma,
  TrainingCourse,
  TrainingCourseStatus,
} from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { BadRequestError, ConflictError, NotFoundError } from "@/middleware/appError.js";
import { validateClasses } from "./classes.js";
import { validateStudents } from "./students.js";
import { serviceMessages } from "@/utils/service-translation-helper.js";
import {
  CreateCourseBody,
  generateUniqueCourseId,
  prepareCourseCreateData,
  prepareCourseUpdateData,
  validateCourseDates,
  validateInstructorAvailability,
  validateStudentAvailability,
} from "@/utils/fahrschule/course.js";
import validateLesson from "@/services/utils/course/validate-lesson.js";
import { validateCourseDateNoOverlap } from "@/services/utils/course/validate-course-date-no-overlap.js";
import checkCourseExist from "@/services/utils/course/check-course-exists.js";
import getCurrentMaxParticipants from "@/services/utils/course/get-course-max-participant.js";
import { format } from "date-fns";

// Return all courses
async function getAllCourses() {
  const record = await prisma.trainingCourse.findMany({
    where: { deleted_at: null },
    include: {
      classes: { where: { deleted_at: null } },
      lessons: {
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
              classes: true,
              students: {
                where: { deleted_at: null },
                include: { image: true },
              },
            },
          },
        },
        orderBy: { created_at: "desc" },
      },
      branch: true,
      students: {
        where: { deleted_at: null },
        include: { image: true },
        orderBy: { first_name: "asc" },
      },
    },
    orderBy: { start_date: "desc" },
  });
  return record;
}

// Return single course
async function getCourse(id: string): Promise<TrainingCourse> {
  if (!id) {
    throw new BadRequestError(serviceMessages.validation.idRequired("course"));
  }
  await checkCourseExist(id);

  const record = await prisma.trainingCourse.findUnique({
    where: { id: id },
    include: {
      classes: { where: { deleted_at: null } },
      lessons: {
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
              classes: true,
              students: {
                where: { deleted_at: null },
                include: { image: true },
              },
            },
          },
        },
        orderBy: { created_at: "desc" },
      },
      branch: true,
      students: {
        where: { deleted_at: null },
        include: { image: true },
      },
    },
  });
  return record;
}

interface CreateCourseInput {
  payload: CreateCourseBody;
}

async function createCourse({ payload }: CreateCourseInput) {
  // Validate required fields
  if (!payload.name || !payload.start_date || !payload.end_date || !payload.branch_id) {
    throw new BadRequestError(
      serviceMessages.validation.fieldsRequired("Name, start_date, end_date, and branch_id")
    );
  }

  // Validate dates
  validateCourseDates(payload.start_date, payload.end_date);

  // Validate classes and students
  if (payload.classes?.length) {
    await validateClasses(payload.classes);
  }
  if (payload.students?.length) {
    await validateStudents(payload.students);
  }

  // Validate participant limits
  if (!payload.overbooking && payload.students?.length && payload.max_participants) {
    if (payload.students.length > payload.max_participants) {
      throw new ConflictError(
        "Der ausgewählten Teilnehmer darf die maximale Teilnehmerzahl nicht überschreiten.",
        { title: "Maximale Teilnehmerzahl überschritten" }
      );
    }
  }

  // Ensure at least one class in which the student is enrolled is part of the course
  if (payload.students?.length) {
    for (const studentId of payload.students) {
      const student = await prisma.student.findUnique({
        where: { id: studentId },
        include: { classes: true },
      });

      if (!student) {
        throw new NotFoundError(serviceMessages.validation.recordNotFound("Student"));
      }

      const studentClassIds = student.classes.map(cls => cls.id);
      const courseClassIds = payload.classes || [];

      const hasValidClass = studentClassIds.some(classId => courseClassIds.includes(classId));

      if (!hasValidClass) {
        const studentFullName = [student.first_name, student.middle_name, student.last_name]
          .filter(Boolean)
          .join(" ");

        throw new ConflictError(
          `Der Schüler ${studentFullName} ist in keiner der Klassen des Kurses eingeschrieben.`,
          { title: "Ungültige Schülerklassen" }
        );
      }
    }
  }

  await validateCourseDateNoOverlap({
    branch_id: payload.branch_id,
    class_ids: payload.classes,
    end_date: payload.end_date,
    start_date: payload.start_date,
  });

  // Generate unique course ID
  const courseId = await generateUniqueCourseId();

  // Prepare data for creation
  const courseData = prepareCourseCreateData(courseId, payload);

  // Create course
  const record = await prisma.trainingCourse.create({
    data: courseData,
    include: {
      classes: { where: { deleted_at: null } },
      lessons: {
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
              classes: true,
              students: {
                where: { deleted_at: null },
                include: { image: true },
              },
            },
          },
        },
        orderBy: { created_at: "desc" },
      },
      branch: true,
      students: {
        where: { deleted_at: null },
        include: { image: true },
        orderBy: { first_name: "asc" },
      },
    },
  });

  return record;
}

// Interface for creating or updating a lesson
export interface LessonBody {
  id?: string;
  chapter_id: string[];
  description?: string;
  start: string;
  end: string;
  instructor_id: string;
  students_id?: string[];
  status?: LessonStatus;
  archived_at?: string;
  deleted_at?: string;
}

export interface UpdateCourseInput {
  id: string;
  data: Partial<
    CreateCourseBody & {
      status?: TrainingCourseStatus;
      archived_at?: string;
      deleted_at?: string;
      lesson?: LessonBody;
    }
  >;
}

async function updateCourse({ id, data }: UpdateCourseInput) {
  if (!id) {
    throw new BadRequestError(serviceMessages.validation.idRequired("course"));
  }
  await checkCourseExist(id);

  // Get existing course data for validations
  const existingCourse = await prisma.trainingCourse.findUnique({
    where: { id },
    include: {
      classes: { where: { deleted_at: null }, select: { id: true, name: true } },
      students: {
        where: { deleted_at: null },
        select: { id: true, first_name: true, last_name: true },
      },
      lessons: {
        where: { deleted_at: null },
        select: {
          id: true,
          start: true,
          end: true,
          chapters: {
            select: { id: true, classes: { select: { id: true } } },
          },
        },
      },
    },
  });

  if (!existingCourse) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Training Course"));
  }

  // Status state machine: enforce valid transitions
  if (data.status && data.status !== existingCourse.status) {
    const validTransitions: Record<string, TrainingCourseStatus[]> = {
      [TrainingCourseStatus.UPCOMING]: [
        TrainingCourseStatus.IN_PROGRESS,
        TrainingCourseStatus.ARCHIVED,
      ],
      [TrainingCourseStatus.IN_PROGRESS]: [
        TrainingCourseStatus.COMPLETED,
        TrainingCourseStatus.UPCOMING,
        TrainingCourseStatus.ARCHIVED,
      ],
      [TrainingCourseStatus.COMPLETED]: [TrainingCourseStatus.ARCHIVED],
      [TrainingCourseStatus.ARCHIVED]: [TrainingCourseStatus.UPCOMING],
    };

    const allowed = validTransitions[existingCourse.status] || [];
    if (!allowed.includes(data.status)) {
      throw new BadRequestError(
        serviceMessages.validation.invalidStatusTransition(existingCourse.status, data.status)
      );
    }
  }

  // Protection Rule: Block manual completion if lessons have pending attendances
  if (
    data.status === TrainingCourseStatus.COMPLETED &&
    existingCourse.status !== TrainingCourseStatus.COMPLETED
  ) {
    // Count lessons with AUSSTEHEND (pending) attendance records
    const lessonsWithPendingAttendances = await prisma.lesson.count({
      where: {
        training_course_id: id,
        deleted_at: null,
        attendances: {
          some: {
            status: AttendanceStatus.PENDING,
            deleted_at: null,
          },
        },
      },
    });

    if (lessonsWithPendingAttendances > 0) {
      throw new BadRequestError(
        serviceMessages.validation.cannotCompleteCourseWithPendingAttendances(
          lessonsWithPendingAttendances
        )
      );
    }
  }

  // Protection Rule 1: Validate course date changes don't leave lessons outside
  if (data.start_date || data.end_date) {
    const newStartDate = data.start_date ? new Date(data.start_date) : existingCourse.start_date;
    const newEndDate = data.end_date ? new Date(data.end_date) : existingCourse.end_date;

    // Check if any lessons would fall outside the new date range
    const lessonsOutsideRange = existingCourse.lessons.filter(lesson => {
      const lessonStart = new Date(lesson.start);
      const lessonEnd = new Date(lesson.end);
      return lessonStart < newStartDate || lessonEnd > newEndDate;
    });

    if (lessonsOutsideRange.length > 0) {
      throw new BadRequestError(
        serviceMessages.validation.lessonsOutsideNewCourseDates(
          lessonsOutsideRange.length,
          format(newStartDate, "dd.MM.yyyy"),
          format(newEndDate, "dd.MM.yyyy")
        )
      );
    }
  }

  // Protection Rule 2: Validate class removal doesn't orphan lesson chapters
  if (data.classes !== undefined) {
    const existingClassIds = new Set(existingCourse.classes.map(c => c.id));
    const newClassIds = new Set(data.classes || []);

    // Find classes being removed
    const removedClassIds = [...existingClassIds].filter(id => !newClassIds.has(id));

    if (removedClassIds.length > 0) {
      // Check if any lessons have chapters that belong to removed classes
      for (const classId of removedClassIds) {
        const className = existingCourse.classes.find(c => c.id === classId)?.name || "Unknown";

        // Count lessons that have chapters belonging to this class
        const affectedLessons = existingCourse.lessons.filter(lesson =>
          lesson.chapters.some(chapter => chapter.classes.some(c => c.id === classId))
        );

        if (affectedLessons.length > 0) {
          throw new BadRequestError(
            serviceMessages.validation.cannotRemoveClassWithLessonChapters(
              className,
              affectedLessons.length
            )
          );
        }
      }
    }
  }

  // Protection Rule 3: Validate student removal doesn't orphan progress or signatures
  if (data.students !== undefined) {
    const existingStudentIds = new Set(existingCourse.students.map(s => s.id));
    const newStudentIds = new Set(data.students || []);

    // Find students being removed
    const removedStudentIds = [...existingStudentIds].filter(id => !newStudentIds.has(id));

    if (removedStudentIds.length > 0) {
      const courseClassIds = existingCourse.classes.map(c => c.id);

      for (const studentId of removedStudentIds) {
        const student = existingCourse.students.find(s => s.id === studentId);
        const studentName = student ? `${student.first_name} ${student.last_name}` : "Unknown";

        // Check for signed attendance in course lessons
        const signedAttendanceCount = await prisma.lessonAttendance.count({
          where: {
            student_id: studentId,
            deleted_at: null,
            signature_id: { not: null },
            lesson: {
              training_course_id: id,
              deleted_at: null,
            },
          },
        });

        if (signedAttendanceCount > 0) {
          throw new BadRequestError(
            serviceMessages.validation.cannotRemoveStudentWithSignatures(
              studentName,
              signedAttendanceCount
            )
          );
        }

        // Check for chapter completions in course classes
        if (courseClassIds.length > 0) {
          const chapterCompletionCount = await prisma.chapterCompletion.count({
            where: {
              student_id: studentId,
              class_id: { in: courseClassIds },
            },
          });

          if (chapterCompletionCount > 0) {
            throw new BadRequestError(
              serviceMessages.validation.cannotRemoveStudentWithProgress(
                studentName,
                chapterCompletionCount
              )
            );
          }
        }
      }
    }
  }

  // Validate inputs
  if (data.classes?.length) {
    await validateClasses(data.classes);
  }
  if (data.students) {
    await validateStudents(data.students);
  }
  if (data.lesson) {
    if (data.lesson.id) {
      await validateLesson(data.lesson.id);
    } else if (
      !data.lesson.start ||
      !data.lesson.end ||
      !data.lesson.instructor_id ||
      !data.lesson.chapter_id
    ) {
      throw new BadRequestError(
        "All fields must be provided to create a lesson: start, end, chapter_id, instructor_id"
      );
    }
  }

  // Validate participant limits
  if (!data.overbooking && data.students) {
    const maxParticipants = data.max_participants ?? (await getCurrentMaxParticipants(id));
    if (data.students.length > maxParticipants) {
      throw new ConflictError(
        "Der ausgewählten Teilnehmer darf die maximale Teilnehmerzahl nicht überschreiten.",
        { title: "Maximale Teilnehmerzahl überschritten" }
      );
    }
  }

  // Validate lesson availability
  if (
    data.lesson &&
    (data.lesson.start || !data.lesson.end || data.lesson.instructor_id || data.lesson.students_id)
  ) {
    const existingLesson = data.lesson.id
      ? await prisma.lesson.findUnique({
          where: { id: data.lesson.id },
          include: { students: true, instructor: true },
        })
      : undefined;

    await validateInstructorAvailability(data.lesson, existingLesson);
    await validateStudentAvailability(data.lesson, existingLesson);
  }

  // Validate no course overlapping
  if (data.start_date || data.end_date) {
    await validateCourseDateNoOverlap({
      id,
      branch_id: data.branch_id,
      class_ids: data.classes,
      end_date: data.end_date,
      start_date: data.start_date,
    });
  }

  // Prepare update data
  const courseData = await prepareCourseUpdateData(id, data);

  // If archiving the course, also archive all its lessons
  if (data.archived_at) {
    await prisma.lesson.updateMany({
      where: {
        training_course_id: id,
        deleted_at: null,
        archived_at: null,
      },
      data: {
        archived_at: new Date(data.archived_at),
      },
    });
  }

  // Update course
  const record = await prisma.trainingCourse.update({
    where: { id },
    data: courseData,
    include: {
      classes: { where: { deleted_at: null } },
      branch: true,
      lessons: {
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
              classes: true,
              students: {
                where: { deleted_at: null },
                include: { image: true },
              },
            },
          },
        },
        orderBy: { created_at: "desc" },
      },
      students: {
        where: { deleted_at: null },
        include: { image: true },
        orderBy: { first_name: "asc" },
      },
    },
  });

  return record;
}

// Delete course
async function deleteCourses(ids: string[]): Promise<Prisma.BatchPayload> {
  // Check if 'ids' is provided and is an array
  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    throw new BadRequestError(serviceMessages.validation.idsRequired("course"));
  }

  // Validate courses
  await checkCourseExist(ids);

  // Protection Rule 1: Check if any course has lessons with signed attendances
  const lessonsWithSignatures = await prisma.lesson.count({
    where: {
      training_course_id: { in: ids },
      deleted_at: null,
      attendances: {
        some: {
          signature_id: { not: null },
        },
      },
    },
  });

  if (lessonsWithSignatures > 0) {
    throw new BadRequestError(
      serviceMessages.validation.cannotDeleteCourseWithSignatures(lessonsWithSignatures)
    );
  }

  // Protection Rule 2: Check if any course is completed (status = ABGESCHLOSSEN)
  const completedCourses = await prisma.trainingCourse.findFirst({
    where: {
      id: { in: ids },
      status: TrainingCourseStatus.COMPLETED,
      deleted_at: null,
    },
    select: { id: true },
  });

  if (completedCourses) {
    throw new BadRequestError(serviceMessages.validation.cannotDeleteCompletedCourse());
  }

  // Protection Rule 3: Check if any student has progress (ChapterCompletion records)
  // Scope to lesson chapters that belong to these specific courses
  const courseLessons = await prisma.lesson.findMany({
    where: {
      training_course_id: { in: ids },
      deleted_at: null,
    },
    select: {
      chapters: {
        select: { id: true },
      },
    },
  });

  const courseChapterIds = [...new Set(courseLessons.flatMap(l => l.chapters.map(ch => ch.id)))];

  if (courseChapterIds.length > 0) {
    // Only check completions for chapters that are part of these courses' lessons
    const studentsWithProgress = await prisma.chapterCompletion.groupBy({
      by: ["student_id"],
      where: {
        chapter_id: { in: courseChapterIds },
      },
    });

    if (studentsWithProgress.length > 0) {
      throw new BadRequestError(
        serviceMessages.validation.cannotDeleteCourseWithProgress(studentsWithProgress.length)
      );
    }
  }

  const now = new Date();

  // Cascade soft-delete to lessons
  await prisma.lesson.updateMany({
    where: {
      training_course_id: { in: ids },
      deleted_at: null,
    },
    data: { deleted_at: now },
  });

  const deletedCourses = await prisma.trainingCourse.updateMany({
    where: { id: { in: ids } },
    data: { deleted_at: now },
  });
  return deletedCourses;
}

// Return chapters for lessons, optionally filtered by class IDs
async function getLessonChaptersService(props: { class_id: string[]; duplicate: boolean }) {
  // Prepare where clause
  const whereClause: Prisma.ChapterWhereInput = {
    deleted_at: null,
  };

  // Filter chapters that belong to any of the specified classes (many-to-many)
  if (props.class_id && props.class_id.length) {
    whereClause.classes = {
      some: {
        id: { in: props.class_id },
        deleted_at: null,
      },
    };
  }

  const chapters = await prisma.chapter.findMany({
    where: whereClause,
    include: {
      lessons: {
        where: { deleted_at: null },
        include: {
          chapters: { where: { deleted_at: null } },
          students: { where: { deleted_at: null }, include: { image: true } },
          attendances: {
            where: { deleted_at: null },
            include: {
              student: { include: { image: true } },
              signature: true,
            },
          },
        },
      },
      classes: {
        where: { deleted_at: null },
        select: { id: true, name: true },
      },
    },
  });

  // Return unique chapters with aggregated class names if duplicate is false
  if (!props.duplicate) {
    const uniqueMap = new Map<string, { chapter: (typeof chapters)[0]; classNames: Set<string> }>();
    for (const chapter of chapters) {
      const key = `${chapter.name}_${chapter.description || ""}`;
      const existing = uniqueMap.get(key);
      // Collect all class names from the chapter's classes array
      const chapterClassNames = chapter.classes.map(c => c.name);
      if (!existing || chapter.updated_at > existing.chapter.updated_at) {
        const newClassNames = new Set(existing?.classNames || []);
        chapterClassNames.forEach(name => newClassNames.add(name));
        uniqueMap.set(key, {
          chapter,
          classNames: newClassNames,
        });
      } else {
        chapterClassNames.forEach(name => existing.classNames.add(name));
      }
    }
    return Array.from(uniqueMap.values()).map(({ chapter, classNames }) => ({
      ...chapter,
      // Keep classes array for frontend, add aggregated string for backward compatibility
      classNames: Array.from(classNames).sort().join(", "),
    }));
  }

  return chapters;
}

export {
  getLessonChaptersService,
  getAllCourses,
  getCourse,
  createCourse,
  updateCourse,
  deleteCourses,
};
