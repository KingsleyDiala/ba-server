import { Prisma, TrainingCourse } from "@prisma/client";
import prisma from "../../../prismaClient.js";
import {
  BadRequestError,
  NotFoundError,
} from "../../../middleware/appError.js";
import { generateUniqueNumericalID } from "../auxFunctions.js";
import { checkClassExist } from "./classes.js";

// Return all courses
async function getAllCourses() {
  const record = await prisma.trainingCourse.findMany({
    where: { deleted_at: null },
    include: {
      classes: { where: { deleted_at: null } },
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

// Update course
async function updateCourse({
  id,
  data,
}: {
  id: string;
  data: Partial<
    CreateCourseBody & {
      status: string;
      archived_at: string;
      deleted_at: string;
    }
  >;
}) {
  if (!id) throw new BadRequestError("Course id is required!");

  await checkCourseExist(id);

  // Validate classes
  if (data?.classes?.length) {
    await checkClassExist(data.classes);
  }

  const record = await prisma.trainingCourse.update({
    where: { id: id },
    data: {
      ...data,
      classes: {
        connect: data?.classes?.map((classId: string) => ({ id: classId })),
      },
    },
    include: {
      classes: { where: { deleted_at: null } },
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

export {
  getAllCourses,
  getCourse,
  createCourse,
  updateCourse,
  deleteCourses,
  checkCourseExist,
};
