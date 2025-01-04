import {
  PrismaClient,
  Student,
  TrainingAppointment,
  Tuv,
} from "@prisma/client";
import { TestPlanner } from "@prisma/client/edge";
import { TrainingTestType } from "../../Types/index.js";

const prisma = new PrismaClient();

// Return all test plans
async function getAllTestPlans() {
  try {
    const record = await prisma.testPlanner.findMany({
      where: { deleted_at: null },
      include: {
        test_center: true,
        students: true,
        appointment_info: true,
        class: true,
      },
      orderBy: { date: "asc" },
    });
    return record;
  } catch (error) {
    throw new Error(
      "Prisma encountered a problem while getting records from database!"
    );
  } finally {
    await prisma.$disconnect();
  }
}

// Return single test plan
async function getTestPlan({ id }: { id?: string }) {
  try {
    const record = await prisma.testPlanner.findMany({
      where: { OR: [{ id: id }], deleted_at: null },
      include: {
        test_center: true,
        students: true,
        appointment_info: true,
        class: true,
      },
    });
    return record;
  } catch (error) {
    throw new Error(
      "Prisma encountered a problem while getting record from database!"
    );
  } finally {
    await prisma.$disconnect();
  }
}

// Update test plan
async function updateTestPlan(
  data: Partial<
    Omit<TestPlanner, "class_id" | "test_center_id"> & {
      students?: string[];
      appointment_info?: number[];
      test_center: string;
      class?: string;
    }
  >
): Promise<
  TestPlanner & {
    students?: Student[];
    appointment_info?: TrainingAppointment[];
    test_center?: Tuv;
  }
> {
  try {
    const record = await prisma.testPlanner.update({
      where: { id: data.id },
      data: {
        ...data,
        ...(data.students && {
          students: { connect: data.students.map((x) => ({ id: x })) },
        }),
        ...(data.appointment_info && {
          appointment_info: {
            connect: data.appointment_info.map((x) => ({ id: x })),
          },
        }),
        ...(data.test_center && {
          test_center: { connect: { id: data.test_center } },
        }),
        ...(data.class && {
          class: { connect: { id: data.class } },
        }),
      },
      include: {
        students: true,
        appointment_info: true,
        test_center: true,
        class: true,
      },
    });

    return record;
  } catch (error) {
    throw new Error(
      error.message ||
        "Prisma encountered a problem updating record in database!"
    );
  } finally {
    await prisma.$disconnect();
  }
}

interface ICreateTestPlan {
  type: TrainingTestType;
  date: string;
  test_center: string;
  seats_available: number;
  id: string;
  notes?: string;
  class?: string;
}

// Create new test plan
async function createTestPlan(data: ICreateTestPlan): Promise<
  TestPlanner & {
    students: Student[];
    appointment_info: TrainingAppointment[];
    test_center: Tuv;
  }
> {
  try {
    const record = prisma.testPlanner.create({
      data: {
        ...data,
        ...(data.test_center && {
          test_center: { connect: { id: data.test_center } },
        }),
        ...(data.class && {
          class: { connect: { id: data.class } },
        }),
      },
      include: {
        students: true,
        appointment_info: true,
        test_center: true,
        class: true,
      },
    });

    return record;
  } catch (error) {
    throw new Error(
      error.message ||
        "Prisma encountered a problem creating record in database!"
    );
  } finally {
    await prisma.$disconnect();
  }
}

// Delete test plan
async function deleteTestPlans(ids: string[]): Promise<boolean> {
  try {
    await prisma.testPlanner.deleteMany({
      where: { id: { in: ids } },
    });
    return true;
  } catch (error) {
    throw new Error(
      error.message || "Prisma encountered a problem deleting record!"
    );
  } finally {
    await prisma.$disconnect();
  }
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
  } finally {
    await prisma.$disconnect();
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
