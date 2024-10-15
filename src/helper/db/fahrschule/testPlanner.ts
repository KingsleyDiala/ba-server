import {
  PrismaClient,
  Student,
  TrainingAppointment,
  Tuv,
} from "@prisma/client";
import { TestPlanner } from "@prisma/client/edge";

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
      },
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
    Omit<TestPlanner, "test_center_id"> & {
      students?: string[];
      appointment_info?: string[];
      test_center: string;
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
        ...{
          ...(data.students && {
            students: { connect: data.students.map((x) => ({ id: x })) },
          }),
        },
        ...{
          ...(data.appointment_info && {
            appointment_info: {
              connect: data.appointment_info.map((x) => ({ id: x })),
            },
          }),
        },
        ...{
          ...(data.test_center && {
            test_center: { connect: { id: data.test_center } },
          }),
        },
      },
      include: {
        students: true,
        appointment_info: true,
        test_center: true,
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

// Create new test plan
async function createTestPlan(
  data: Omit<TestPlanner, "test_center_id"> & {
    students: string[];
    appointment_info: string[];
    test_center?: string;
  }
): Promise<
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
        students: { connect: data.students.map((x) => ({ id: x })) },
        appointment_info: {
          connect: data.appointment_info.map((x) => ({ id: x })),
        },
        ...{
          ...(data.test_center && {
            test_center: { connect: { id: data.test_center } },
          }),
        },
      },
      include: {
        students: true,
        appointment_info: true,
        test_center: true,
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
async function checkTestPlanExist({ id }: { id?: string }): Promise<boolean> {
  try {
    const record = await prisma.drivingInstructor.findMany({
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
