import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "../../../middleware/appError.js";
import prisma from "../../../prismaClient.js";
import { Prisma, Student } from "@prisma/client";
import { validateClasses } from "./classes.js";
import { generateUniqueNumericalID } from "../auxFunctions.js";
import { validateTrainingInstructors } from "./instructors.js";
import { compareArrays } from "../../../utils/compareArrays.js";

// Return all students
async function getAllStudentsService() {
  const record = await prisma.student.findMany({
    where: { deleted_at: null },
    include: {
      tuvs: true,
      payment_methods: true,
      benefactors: true,
      driving_instructors: {
        include: { image: true },
        orderBy: { first_name: "asc" },
      },
      classes: true,
      courses: { where: { deleted_at: null }, orderBy: { start_date: "desc" } },
      tickets: { where: { deleted_at: null }, orderBy: { created_at: "desc" } },
      orders: { where: { deleted_at: null }, orderBy: { created_at: "desc" } },
      invoices: {
        where: { deleted_at: null },
        orderBy: { created_at: "desc" },
      },
      tests: { where: { deleted_at: null }, orderBy: { date: "desc" } },
      credit_transactions: {
        where: { deleted_at: null },
        include: { student: true },
        orderBy: { created_at: "desc" },
      },
      trainings_progress: {
        where: { deleted_at: null },
        orderBy: { created_at: "desc" },
      },
      appointments: {
        where: { deleted_at: null },
        include: {
          student: true,
          payments: true,
          product: true,
          test_info: true,
          instructor: true,
          class: true,
          vehicle: true,
        },
        orderBy: { start: "desc" },
      },
      payments: {
        where: { deleted_at: null },
        orderBy: { created_at: "desc" },
      },
      branch: true,
      image: true,
    },
    orderBy: { first_name: "asc" },
  });
  return record.map((student) => ({
    ...student,
    class: student.classes[0].name,
  }));
}

// Return single student
async function getStudentService({
  id,
  email,
}: {
  id?: string;
  email?: string;
}) {
  const user = await checkStudentExist({ email: email, id: id });

  if (!user) throw new NotFoundError("Student not found");

  const record = await prisma.student.findFirst({
    where: { OR: [{ id: id }, { email: email }], deleted_at: null },
    include: {
      tuvs: true,
      payment_methods: true,
      benefactors: true,
      driving_instructors: {
        include: { image: true },
        orderBy: { first_name: "asc" },
      },
      classes: true,
      courses: { where: { deleted_at: null }, orderBy: { start_date: "desc" } },
      tickets: { where: { deleted_at: null }, orderBy: { created_at: "desc" } },
      orders: { where: { deleted_at: null }, orderBy: { created_at: "desc" } },
      invoices: {
        where: { deleted_at: null },
        orderBy: { created_at: "desc" },
      },
      tests: { where: { deleted_at: null }, orderBy: { date: "desc" } },
      credit_transactions: {
        where: { deleted_at: null },
        include: { student: true },
        orderBy: { created_at: "desc" },
      },
      trainings_progress: {
        where: { deleted_at: null },
        orderBy: { created_at: "desc" },
      },
      appointments: {
        where: { deleted_at: null },
        include: {
          student: true,
          payments: true,
          product: true,
          test_info: true,
          instructor: true,
          class: true,
          vehicle: true,
        },
        orderBy: { start: "desc" },
      },
      payments: {
        where: { deleted_at: null },
        orderBy: { created_at: "desc" },
      },
      branch: true,
      image: true,
    },
  });
  return record;
}

// Create new student
async function createStudentService({
  branch_id,
  price_list_id,
  instructors,
  ...data
}: StudentCreateInput) {
  // check that user doesn't exist in database
  if (await checkStudentExist({ email: data.email })) {
    throw new ConflictError(
      "Ein Schüler mit dieser E-Mail-Adresse ist bereits in der Datenbank vorhanden."
    );
  }

  // generate new id
  let userID: string;
  let userExist: boolean = true;

  // Generate new id if id already assigned to a user.
  while (userExist) {
    userID = generateUniqueNumericalID(10);
    userExist = await checkStudentExist({ id: userID });
  }

  data.id = userID;

  // Validate classes
  await validateClasses(data.classes);

  // Validate instructor
  await validateTrainingInstructors(instructors);

  // Prepare data object
  const studentData: Prisma.StudentCreateInput = {
    ...data,
    tuvs: {
      connect: data.tuvs.map((id: string) => ({ id })),
    },
    branch: {
      connect: { id: branch_id },
    },
    price_list: {
      connect: { id: price_list_id },
    },
    payment_methods: {
      connect: data.payment_methods.map((id: string) => ({
        id,
      })),
    },
    benefactors: {
      connect: data.benefactors.map((id: string) => ({
        id,
      })),
    },
    classes: {
      connect: data.classes.map((id: string) => ({ id })),
    },
    ...(data.courses && {
      courses: {
        connect: data.courses.map((id: string) => ({ id })),
      },
    }),
    ...(instructors && {
      driving_instructors: {
        connect: instructors.map((x: string) => ({
          id: x,
        })),
      },
    }),
  };

  // Make sure the class has training hours pre-populated
  for (const id of data.classes) {
    // Query all training hours related to the class
    const records = await prisma.trainingHours.findMany({
      where: {
        class_id: id as string,
        deleted_at: null,
        archived_at: null,
      },
    });

    // Throw error if no training hours are found
    if (!records.length) {
      const record = await prisma.class.findUnique({
        where: { id: id as string },
      });
      throw new NotFoundError(
        `Für die Ausbildungsklasse ${record.name} sind noch keine Ausbildungsstunden festgelegt. Bitte erstelle die Ausbildungsstunden für diese Klasse: ${record.name}`
      );
    }
  }

  // Extract the training details
  const records = await prisma.trainingHours.findMany({
    where: {
      class_id: { in: data.classes },
      deleted_at: null,
      archived_at: null,
    },
  });

  // Append to student object
  studentData.trainings_progress = {
    createMany: {
      data: records.map((x) => ({
        class_id: x.class_id,
        completed_hours: 0,
        mandatory_hours: x.mandatory_hours,
        type: x.type,
      })),
    },
  };

  const record = await prisma.student.create({
    data: studentData,
    include: {
      tuvs: true,
      payment_methods: true,
      benefactors: true,
      driving_instructors: {
        include: { image: true },
        orderBy: { first_name: "asc" },
      },
      classes: true,
      courses: { where: { deleted_at: null }, orderBy: { start_date: "desc" } },
      tickets: { where: { deleted_at: null }, orderBy: { created_at: "desc" } },
      orders: { where: { deleted_at: null }, orderBy: { created_at: "desc" } },
      invoices: {
        where: { deleted_at: null },
        orderBy: { created_at: "desc" },
      },
      tests: { where: { deleted_at: null }, orderBy: { date: "desc" } },
      credit_transactions: {
        where: { deleted_at: null },
        include: { student: true },
        orderBy: { created_at: "desc" },
      },
      trainings_progress: {
        where: { deleted_at: null },
        orderBy: { created_at: "desc" },
      },
      appointments: {
        where: { deleted_at: null },
        include: {
          student: true,
          payments: true,
          product: true,
          test_info: true,
          instructor: true,
          class: true,
          vehicle: true,
        },
        orderBy: { start: "desc" },
      },
      payments: {
        where: { deleted_at: null },
        orderBy: { created_at: "desc" },
      },
      branch: true,
      image: true,
    },
  });

  return record;
}

interface StudentUpdateData extends Partial<Omit<Student, "image_id" | "id">> {
  // Arrays of IDs to set the relation; an empty array ([]) removes all prior connections
  tuvs?: string[];
  payment_methods?: string[];
  benefactors?: string[];
  driving_instructors?: string[];
  classes?: string[];
  courses?: string[];
  tickets?: string[];
  orders?: string[];
  invoices?: string[];
  trainings_progress?: string[];
  appointments?: string[];
  payments?: string[];
}

async function updateStudentService(id: string, data: StudentUpdateData) {
  // Check if the student exists
  const recordExists = await checkStudentExist({ id });
  if (!recordExists) {
    throw new NotFoundError(
      `Eintrag nicht gefunden! Eintrag mit id ${id} kann nicht aktualisiert werden.`
    );
  }

  // Validate classes
  if (data.classes) {
    await validateClasses(data.classes);
  }

  // Validate instructors
  if (data.driving_instructors) {
    await validateTrainingInstructors(data.driving_instructors);
  }

  // Helper function to map IDs to Prisma format; returns [] for empty array to remove all connections
  const mapIds = (ids?: string[]) => ids?.map((id) => ({ id })) || [];

  // Prepare the update data
  const studentData: Prisma.StudentUpdateInput = {
    ...data,
    ...(data.tuvs !== undefined && { tuvs: { set: mapIds(data.tuvs) } }),
    ...(data.payment_methods !== undefined && {
      payment_methods: { set: mapIds(data.payment_methods) },
    }),
    ...(data.benefactors !== undefined && {
      benefactors: { set: mapIds(data.benefactors) },
    }),
    ...(data.driving_instructors !== undefined && {
      driving_instructors: { set: mapIds(data.driving_instructors) },
    }),
    ...(data.classes !== undefined && {
      classes: { set: mapIds(data.classes) },
    }),
    ...(data.courses !== undefined && {
      courses: { set: mapIds(data.courses) },
    }),
    ...(data.tickets !== undefined && {
      tickets: { set: mapIds(data.tickets) },
    }),
    ...(data.orders !== undefined && { orders: { set: mapIds(data.orders) } }),
    ...(data.invoices !== undefined && {
      invoices: { set: mapIds(data.invoices) },
    }),
    ...(data.trainings_progress !== undefined && {
      trainings_progress: { set: mapIds(data.trainings_progress) },
    }),
    ...(data.appointments !== undefined && {
      appointments: { set: mapIds(data.appointments) },
    }),
    ...(data.payments !== undefined && {
      payments: { set: mapIds(data.payments) },
    }),
  };

  // Create or archive training hours accordingly
  if (data.classes) {
    const currentClasses = (
      await prisma.student.findUnique({
        where: { id: id },
        select: { classes: true },
      })
    ).classes.map((x) => x.id);

    // Compare both arrays
    const { added, removed } = compareArrays(currentClasses, data.classes);

    // Create new training hours for the new classes
    if (added.length > 0) {
      // Check if class progress exists else create new
      const trainingProgressClassId = (
        await prisma.student.findUnique({
          where: { id },
          select: { trainings_progress: true },
        })
      ).trainings_progress.map((x) => x.class_id);

      if (added.some((x) => trainingProgressClassId.includes(x as string))) {
        await prisma.student.update({
          where: { id },
          data: {
            trainings_progress: {
              updateMany: {
                where: { class_id: { in: added as string[] } },
                data: { archived_at: null },
              },
            },
          },
        });
      } else {
        // Make sure the class has training hours pre-populated
        for (const id of added) {
          // Query all training hours related to the class
          const records = await prisma.trainingHours.findMany({
            where: {
              class_id: id as string,
              deleted_at: null,
              archived_at: null,
            },
          });

          // Throw error if no training hours are found
          if (!records.length) {
            const record = await prisma.class.findUnique({
              where: { id: id as string },
            });
            throw new NotFoundError(
              `Für die Ausbildungsklasse ${record.name} sind noch keine Ausbildungsstunden festgelegt. Bitte erstelle die Ausbildungsstunden für diese Klasse: ${record.name}`
            );
          }
        }

        // Extract the training details
        const records = await prisma.trainingHours.findMany({
          where: {
            class_id: { in: added as string[] },
            deleted_at: null,
            archived_at: null,
          },
        });

        // Append to student object
        studentData.trainings_progress = {
          createMany: {
            data: records.map((x) => ({
              class_id: x.class_id,
              completed_hours: 0,
              mandatory_hours: x.mandatory_hours,
              type: x.type,
            })),
          },
        };
      }
    }

    // Archive training progress of removed classes
    if (removed.length > 0) {
      // Extract the training details
      await prisma.trainingHours.updateMany({
        where: {
          class_id: { in: removed as string[] },
        },
        data: {
          archived_at: new Date().toISOString(),
        },
      });
    }
  }

  // Perform the update
  const record = await prisma.student.update({
    where: { id },
    data: studentData,
    include: {
      tuvs: true,
      payment_methods: true,
      benefactors: true,
      driving_instructors: {
        include: { image: true },
        orderBy: { first_name: "asc" },
      },
      classes: true,
      courses: { where: { deleted_at: null }, orderBy: { start_date: "desc" } },
      tickets: { where: { deleted_at: null }, orderBy: { created_at: "desc" } },
      orders: { where: { deleted_at: null }, orderBy: { created_at: "desc" } },
      invoices: {
        where: { deleted_at: null },
        orderBy: { created_at: "desc" },
      },
      tests: { where: { deleted_at: null }, orderBy: { date: "desc" } },
      credit_transactions: {
        where: { deleted_at: null },
        include: { student: true },
        orderBy: { created_at: "desc" },
      },
      trainings_progress: {
        where: { deleted_at: null },
        orderBy: { created_at: "desc" },
      },
      appointments: {
        where: { deleted_at: null },
        include: {
          student: true,
          payments: true,
          product: true,
          test_info: true,
          instructor: true,
          class: true,
          vehicle: true,
        },
        orderBy: { start: "desc" },
      },
      payments: {
        where: { deleted_at: null },
        orderBy: { created_at: "desc" },
      },
      branch: true,
      image: true,
    },
  });

  return record;
}

// Delete student
async function deleteStudentsService(ids: string[]): Promise<boolean> {
  // Check if 'ids' is provided and is an array
  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    throw new BadRequestError("Invalid or missing student IDs.");
  }

  for (const id of ids) {
    const recordExist = await checkStudentExist({ id: id });

    // Return error if id doesn't exist
    if (!recordExist) {
      throw new NotFoundError(
        `Eintrag nicht gefunden! Eintrag mit ID: ${id} kann nicht gelöscht werden.`
      );
    }
  }

  await prisma.student.updateMany({
    where: { id: { in: ids } },
    data: { deleted_at: new Date() },
  });
  return true;
}

// Check student exist
async function checkStudentExist({
  id,
  email,
}: {
  id?: string;
  email?: string;
}): Promise<boolean> {
  const record = await prisma.student.findMany({
    where: {
      OR: [{ id: id }, { email: email }],
    },
  });

  return record.length > 0 ? true : false;
}
async function validateStudents(ids: string | string[]): Promise<void> {
  if (!ids) throw new BadRequestError("Provide a student's id.");

  if (Array.isArray(ids)) {
    const records = await prisma.student.findMany({
      where: {
        id: { in: ids },
        deleted_at: null,
      },
      select: { id: true },
    });

    // Check that all ids are valid
    if (records.length < ids.length) {
      // Extract missing ids
      const student = records.map((x) => x.id);
      const invalidIds = ids.filter((id) => !student.includes(id));

      if (invalidIds.length > 0) {
        throw new NotFoundError(
          `Invalid student ids: ${invalidIds.join(", ")}`
        );
      }
    }
  } else {
    const record = await prisma.student.findUnique({
      where: { id: ids },
    });

    if (!record) throw new NotFoundError(`Invalid student id: ${ids}`);
  }
}

async function getStudentInstructorsService(
  id: string,
  options: { start?: string; end?: string }
) {
  // Validate student id
  validateStudents(id);

  // Convert start and end to Date objects if provided
  const startDate = options.start ? new Date(options.start) : undefined;
  const endDate = options.end ? new Date(options.end) : undefined;

  const student = await prisma.student.findUnique({
    where: { id: id },
    select: {
      driving_instructors: {
        where: {
          deleted_at: null,
          // Filter instructors based on availability if date range is provided
          ...(startDate && endDate
            ? {
                // Ensure instructor has no conflicting training appointments in the range
                training_appointments: {
                  none: {
                    OR: [
                      {
                        deleted_at: null,
                        start: { lt: endDate },
                        end: { gt: startDate },
                      },
                    ],
                  },
                },
              }
            : {}),
        },
        // Include relevant instructor fields
        include: {
          classes: { where: { deleted_at: null } },
          vehicles: { where: { deleted_at: null } },
          image: true,
        },
      },
    },
  });

  return student.driving_instructors;
}

export {
  getAllStudentsService,
  getStudentService,
  createStudentService,
  updateStudentService,
  deleteStudentsService,
  checkStudentExist,
  validateStudents,
  getStudentInstructorsService,
};

export type StudentCreateInput = {
  id: string;
  first_name: string;
  last_name: string;
  middle_name?: string;
  gender: string;
  birthday: string;
  email: string;
  telephone: string;
  address: string;
  city: string;
  postcode: string;
  registered_at?: string | null;
  salutation?: string;
  issue_type?: string;
  language?: string;
  citizenship?: string;
  visual_aid?: boolean;
  deleted_at?: string | null;
  application_date?: string | null;
  archived_at?: string | null;
  extra_personal_info?: string | null;
  extra_training_info?: string | null;
  place_of_birth?: string;
  return_number?: string | null;
  test_center?: string;
  title?: string | null;
  balance?: number | string | null;
  paid?: number | string | null;
  country?: string;
  expiration_date?: string | null;
  total?: number | string | null;
  registration_date?: string | null;
  status?: string | null;
  branch_id?: string;
  image_id?: string;
  price_list_id?: string;
  benefactors?: string[];
  classes?: string[];
  instructors?: string[];
  payment_methods?: string[];
  courses?: string[];
  tuvs?: string[];
};
