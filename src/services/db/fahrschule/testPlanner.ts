import { Prisma, Student, TrainingAppointment, Tuv } from "@prisma/client";
import { TestPlanner } from "@prisma/client/edge";
import { DrivingTestPlanStatus, TrainingTestType } from "../../Types/index.js";
import prisma from "../../../prismaClient.js";
import {
  BadRequestError,
  NotFoundError,
} from "../../../middleware/appError.js";
import { checkClassExist } from "./classes.js";
import { checkTuvExist } from "./tuvs.js";
import { generateUniqueAlphanumericID } from "../auxFunctions.js";

// Return all test plans
async function getAllTestPlans() {
  const record = await prisma.testPlanner.findMany({
    where: { deleted_at: null },
    include: {
      test_center: true,
      students: true,
      appointment_info: true,
      classes: { where: { deleted_at: null }, orderBy: { name: "asc" } },
    },
    orderBy: { date: "desc" },
  });
  return record;
}

// Return single test plan
async function getTestPlan(id: string) {
  const plan = await checkTestPlanExist(id);

  if (!plan) throw new NotFoundError("Test not found");

  const record = await prisma.testPlanner.findUnique({
    where: { id: id, deleted_at: null },
    include: {
      test_center: true,
      students: true,
      appointment_info: true,
      classes: { where: { deleted_at: null }, orderBy: { name: "asc" } },
    },
  });
  return record;
}

export interface UpdateTestPlanBody {
  type?: string;
  date?: string;
  status?: string;
  test_center?: string;
  archived_at?: string;
  seats_available?: number;
  deleted_at?: string;
  notes?: string;
  students?: string[];
  appointment_info?: string[];
  classes: string[];
}
// Update test plan
async function updateTestPlan(
  id: string,
  data: UpdateTestPlanBody
): Promise<
  TestPlanner & {
    students?: Student[];
    appointment_info?: TrainingAppointment[];
    test_center?: Tuv;
  }
> {
  // Check if the test plan exists
  const recordExist = await checkTestPlanExist(id);

  if (!recordExist) {
    throw new NotFoundError(
      `Test not found! Cannot update test with id ${id}.`
    );
  }

  if (data.classes?.length) {
    await Promise.all(data.classes.map(checkClassExist));
  }

  if (data.test_center) {
    const testCenterExists = await checkTuvExist(data.test_center);
    if (!testCenterExists) {
      throw new NotFoundError(
        `Test center not found! Cannot update center with id ${data.test_center}.`
      );
    }
  }

  if (data.students?.length) {
    const students = (
      await prisma.student.findMany({
        where: { id: { in: data.students } },
        select: { id: true },
      })
    ).map((x) => x.id);
    if (students.length < data.students.length) {
      // Extract invalid ids
      const invalidIds = data.students.filter((x) => !students.includes(x));
      if (invalidIds.length) {
        throw new NotFoundError(
          `Invalid student ids: ${invalidIds.join(", ")}.`
        );
      }
    }
  }

  if (data.appointment_info?.length) {
    const appointments = (
      await prisma.trainingAppointment.findMany({
        where: { id: { in: data.appointment_info } },
        select: { id: true },
      })
    ).map((x) => x.id);
    if (appointments.length < data.appointment_info.length) {
      // Extract invalid ids
      const invalidIds = data.appointment_info.filter(
        (x) => !appointments.includes(x)
      );
      if (invalidIds.length) {
        throw new NotFoundError(
          `Invalid appointment ids: ${invalidIds.join(", ")}.`
        );
      }
    }
  }

  const record = await prisma.testPlanner.update({
    where: { id: id },
    data: {
      ...data,
      ...(data.seats_available && {
        seats_available:
          typeof data.seats_available === "string"
            ? JSON.parse(data.seats_available)
            : data.seats_available,
      }),
      students: { connect: data?.students?.map((x) => ({ id: x })) },
      appointment_info: {
        connect: data?.appointment_info?.map((x) => ({ id: x })),
      },
      ...(data.test_center && {
        test_center: { connect: { id: data.test_center } },
      }),
      ...(data.classes?.length && {
        classes: { set: data.classes.map((id) => ({ id })) },
      }),
    },
    include: {
      students: true,
      appointment_info: true,
      test_center: true,
      classes: { where: { deleted_at: null }, orderBy: { name: "asc" } },
    },
  });

  return record;
}

export interface createTestPlanBody {
  type: TrainingTestType;
  test_center: string;
  date: string;
  classes: string[];
  seats_available: number;
  seats_booked?: number; // Optional
  notes?: string; // Optional
  status?: DrivingTestPlanStatus;
}

// Create new test plan
async function createTestPlan(data: createTestPlanBody): Promise<
  TestPlanner & {
    students: Student[];
    appointment_info: TrainingAppointment[];
    test_center: Tuv;
  }
> {
  if (data.classes?.length) {
    await Promise.all(data.classes.map(checkClassExist));
  }

  if (data.test_center) {
    const testCenterExists = await checkTuvExist(data.test_center);
    if (!testCenterExists) {
      throw new NotFoundError(
        `Test center not found! Cannot update center with id ${data.test_center}.`
      );
    }
  }

  // generate new id
  let planId: string;
  let planExists: boolean = true;

  // Generate new id if id already assigned to a plan.
  while (planExists) {
    planId = generateUniqueAlphanumericID(20);
    planExists = await checkTestPlanExist(planId);
  }

  const record = await prisma.testPlanner.create({
    data: {
      ...data,
      id: planId,
      ...(data.test_center && {
        test_center: { connect: { id: data.test_center } },
      }),
      ...(data.classes?.length && {
        classes: { connect: data.classes.map((id) => ({ id })) },
      }),
    },
    include: {
      students: true,
      appointment_info: true,
      test_center: true,
      classes: { where: { deleted_at: null }, orderBy: { name: "asc" } },
    },
  });

  return record;
}

// Delete test plan
async function deleteTestPlans(ids: string[]): Promise<Prisma.BatchPayload> {
  // Check if 'ids' is provided and is an array
  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    throw new BadRequestError(
      "Invalid or missing IDs. ids must be of type array of string."
    );
  }

  const tests = (
    await prisma.testPlanner.findMany({
      where: { id: { in: ids } },
      select: { id: true },
    })
  ).map((x) => x.id);

  if (tests.length < ids.length) {
    // Extract invalid ids
    const invalidIds = ids.filter((x) => !tests.includes(x));
    if (invalidIds.length) {
      throw new NotFoundError(`Invalid test ids: ${invalidIds.join(", ")}.`);
    }
  }

  // Delete records
  const deletedTests = await prisma.testPlanner.updateMany({
    where: { id: { in: ids } },
    data: { deleted_at: new Date() },
  });

  return deletedTests;
}

// Check test plan exist
async function checkTestPlanExist(id: string): Promise<boolean> {
  try {
    const record = await prisma.testPlanner.findMany({
      where: {
        OR: [{ id: id }],
      },
    });

    return record.length > 0 ? true : false;
  } catch (error) {
    throw new Error("Prisma encountered a problem checking if user exists!");
  }
}

export {
  getAllTestPlans,
  getTestPlan,
  createTestPlan,
  updateTestPlan,
  deleteTestPlans,
  checkTestPlanExist,
};
