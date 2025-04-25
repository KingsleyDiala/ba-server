import { LessonStatus, Prisma, TrainingCourse } from "@prisma/client";
import prisma from "../../../prismaClient.js";
import {
  BadRequestError,
  NotFoundError,
} from "../../../middleware/appError.js";
import { generateUniqueNumericalID } from "../auxFunctions.js";
import { checkClassExist } from "./classes.js";
import { validateTrainingInstructors } from "./instructors.js";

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
    throw new BadRequestError("ID is required to get course!");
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

export interface CreateCourseBody {
  name: string;
  description?: string;
  start_date: Date;
  end_date: Date;
  max_participants: number;
  overbooking: boolean;
  bookable_online: boolean;
  classes: string[];
  branch_id: string;
}
// Create new course
async function createCourse(payload: CreateCourseBody) {
  // Validate classes
  await checkClassExist(payload.classes);

  // generate new id
  let courseID: string;
  let courseIdExists: boolean = true;

  // Generate new id if id already assigned to a user.
  while (courseIdExists) {
    courseID = generateUniqueNumericalID(10);
    const course = await prisma.trainingCourse.findUnique({
      where: { id: courseID },
    });
    courseIdExists = !course ? false : true;
  }

  // Create new course object to be saved in database
  const data = {
    ...payload,
    id: courseID,
  };

  const record = prisma.trainingCourse.create({
    data: {
      ...data,
      classes: { connect: data.classes.map((x) => ({ id: x })) },
    },
    include: {
      classes: { where: { deleted_at: null } },
      lessons: {
        where: { deleted_at: null },
        include: {
          instructor: true,
          chapters: { where: { deleted_at: null } },
          students: { where: { deleted_at: null }, include: { image: true } },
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
  start: Date;
  end: Date;
  instructor_id: string;
  students_id?: string[];
  status?: LessonStatus;
  archived_at?: string;
  deleted_at?: string;
}

async function updateCourse({
  id,
  data,
}: {
  id: string;
  data: Partial<
    CreateCourseBody & {
      status?: string;
      archived_at?: string;
      deleted_at?: string;
      lesson?: LessonBody;
    }
  >;
}) {
  if (!id) throw new BadRequestError("Course id is required!");

  await checkCourseExist(id);

  // Validate classes
  if (data?.classes?.length) {
    await checkClassExist(data.classes);
  }

  // Validate lesson
  if (data.lesson) {
    if (data.lesson.id) {
      await validateLesson(data.lesson.id);
    } else {
      if (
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
  }

  // Prepare data object
  const courseData: Prisma.TrainingCourseUpdateInput = {
    ...data,
    classes: data?.classes?.length
      ? { connect: data.classes.map((classId: string) => ({ id: classId })) }
      : undefined,
  };

  // Append lesson if present in payload
  // Append lesson if present in payload
  if (data.lesson) {
    // Validate instructor
    if (data.lesson.instructor_id)
      await validateTrainingInstructors(data.lesson.instructor_id);

    // Update record if id exist else create new record
    if (data.lesson.id) {
      const lesson = await prisma.lesson.findUnique({
        where: { id: data.lesson.id },
      });
      courseData.lessons = {
        update: {
          where: { id: data.lesson.id },
          data: {
            ...(data.lesson.instructor_id && {
              instructor: { connect: { id: data.lesson.instructor_id } },
            }),
            ...(data.lesson.chapter_id && {
              chapters: { set: data.lesson.chapter_id.map((id) => ({ id })) },
            }),
            ...(data.lesson.students_id && {
              students: {
                set: data.lesson.students_id.map((id) => ({ id })),
              },
            }),
            ...(data.lesson.description && {
              description: data.lesson.description,
            }),
            ...(data.lesson.start && data.lesson.end
              ? {
                  prev_start: lesson.start,
                  prev_end: lesson.end,
                  start: data.lesson.start,
                  end: data.lesson.end,
                  status: "VERSCHOBEN",
                }
              : data.lesson.end
              ? {
                  end: data.lesson.end,
                  prev_end: lesson.end,
                  prev_start: lesson.start,
                  status: "VERSCHOBEN",
                }
              : data.lesson.start && {
                  start: data.lesson.start,
                  prev_end: lesson.end,
                  prev_start: lesson.start,
                  status: "VERSCHOBEN",
                }),
            ...(data.lesson.end && {
              end: data.lesson.end,
              prev_end: lesson.end,
              prev_start: lesson.start,
              status: "VERSCHOBEN",
            }),
            ...(data.lesson.status && { status: data.lesson.status }),
            ...(data.lesson.archived_at !== undefined && {
              archived_at: data.lesson.archived_at,
            }),
            ...(data.lesson.deleted_at !== undefined && {
              deleted_at: data.lesson.deleted_at,
            }),
          },
        },
      };
    } else {
      courseData.lessons = {
        create: {
          instructor_id: data.lesson.instructor_id,
          end: data.lesson.end,
          start: data.lesson.start,
          chapters: {
            connect: data.lesson.chapter_id.map((id) => ({ id })),
          },
          ...(data.lesson.students_id && {
            students: {
              connect: data.lesson.students_id.map((id) => ({ id })),
            },
          }),
          ...(data.lesson.description && {
            description: data.lesson.description,
          }),
        },
      };
    }
  }

  // Delete lesson to avoid invocation error
  // @ts-ignore
  delete courseData?.lesson;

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
    throw new BadRequestError("Invalid or missing course IDs.");
  }

  // Validate courses
  await checkCourseExist(ids);

  const deletedCourses = await prisma.trainingCourse.deleteMany({
    where: { id: { in: ids } },
  });
  return deletedCourses;
}

// Check course exist
async function checkCourseExist(id: string | string[]): Promise<boolean> {
  if (typeof id === "string") {
    if (!id) {
      throw new Error("ID is required to check if course exists!");
    }
    const record = await prisma.trainingCourse.findUnique({
      where: {
        id: id,
        deleted_at: null,
      },
    });

    if (!record) throw new NotFoundError(`Invalid class id: ${id}.`);

    return true;
  } else {
    if (!id.length) throw new BadRequestError("No course id provided.");

    const classes = (
      await prisma.class.findMany({
        where: { id: { in: id } },
        select: { id: true },
      })
    ).map((x) => x.id);

    if (classes.length < id.length) {
      // Extract missing ids
      const invalidIds = id.filter((id) => !classes.includes(id));
      if (invalidIds.length) {
        throw new NotFoundError(`Invalid class ids: ${invalidIds}.`);
      }
    }

    return true;
  }
}

// Check lesson exists
async function validateLesson(id: string | string[]): Promise<boolean> {
  if (typeof id === "string") {
    if (!id) {
      throw new BadRequestError("ID is required to check if lesson exists!");
    }
    const record = await prisma.lesson.findUnique({
      where: { id, deleted_at: null },
    });

    if (!record) throw new NotFoundError(`Invalid lesson id: ${id}.`);

    return true;
  } else {
    if (!id.length) throw new BadRequestError("No lesson IDs provided.");

    const lessons = (
      await prisma.lesson.findMany({
        where: { id: { in: id }, deleted_at: null },
        select: { id: true },
      })
    ).map((x) => x.id);

    if (lessons.length < id.length) {
      const invalidIds = id.filter((id) => !lessons.includes(id));
      throw new NotFoundError(`Invalid lesson IDs: ${invalidIds.join(", ")}.`);
    }

    return true;
  }
}

// Return all courses
async function getLessonChaptersService(props: {
  class_id: string[];
  duplicate: boolean;
}) {
  // Prepare where clause
  let whereClause: Prisma.ChapterWhereInput = {
    deleted_at: null,
  };

  // Append class ids if present
  if (props.class_id && props.class_id.length) {
    whereClause.class = { id: { in: props.class_id }, deleted_at: null };
  }

  const chapters = await prisma.chapter.findMany({
    where: whereClause,
    include: {
      lessons: {
        where: { deleted_at: null },
        include: {
          chapters: { where: { deleted_at: null } },
          students: { where: { deleted_at: null }, include: { image: true } },
        },
      },
      class: true,
    },
  });

  // Return unique chapters with aggregated class names if duplicate is false
  if (!props.duplicate) {
    const uniqueMap = new Map<
      string,
      { chapter: (typeof chapters)[0]; classNames: Set<string> }
    >();
    for (const chapter of chapters) {
      const key = `${chapter.name}_${chapter.description || ""}`;
      const existing = uniqueMap.get(key);
      if (!existing || chapter.updated_at > existing.chapter.updated_at) {
        uniqueMap.set(key, {
          chapter,
          classNames: new Set(existing?.classNames || []).add(
            chapter.class.name
          ),
        });
      } else {
        existing.classNames.add(chapter.class.name);
      }
    }
    return Array.from(uniqueMap.values()).map(({ chapter, classNames }) => ({
      ...chapter,
      classes: Array.from(classNames).sort().join(", "),
    }));
  }

  return chapters;
}

export {
  getLessonChaptersService,
  validateLesson,
  getAllCourses,
  getCourse,
  createCourse,
  updateCourse,
  deleteCourses,
  checkCourseExist,
};
