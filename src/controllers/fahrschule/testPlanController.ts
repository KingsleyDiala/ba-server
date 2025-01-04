import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getAllTestPlans,
  getTestPlan as getSingleTestPlan,
  createTestPlan,
  updateTestPlan as patchTestPlan,
  deleteTestPlans,
  checkTestPlanExist,
} from "../../services/db/fahrschule/testPlanner.js";
import { generateUniqueAlphanumericID } from "../../services/db/auxFunctions.js";
import { PrismaClient, TestPlanner } from "@prisma/client";
import {
  DrivingTestPlanStatus,
  ExamStatus,
  TrainingTestType,
} from "../../services/Types/index.js";
import { capitalize } from "../../utils/capitalize.js";
import { checkStudentExist } from "../../services/db/fahrschule/students.js";

const prisma = new PrismaClient();

// @desc        Get test plans
// route        GET api/v1/test_plans
// @access      Private
const getTestPlans: RequestHandler = asyncHandler(async (_, res) => {
  const record = await getAllTestPlans();
  res.status(200).json(record);
});

// @desc        Get test plans
// route        GET api/v1/test_plans/test_plan/id
// @access      Private
const getTestPlan: RequestHandler = asyncHandler(async (req, res) => {
  const { id }: { id?: string } = req.query;

  const plan = await checkTestPlanExist(id);

  if (plan) {
    const record = await getSingleTestPlan({ id: id });
    res.status(200).json(record[0]);
  } else {
    res.status(404).json({ message: "Record not found!" });
  }
});

interface IQuery {
  type?: string;
  id?: string;
  student_id?: string;
}
// @desc        Get available test that can be booked.
// route        GET api/v1/test-plans/available-plans
// @access      Private
const getAvailableTestPlans: RequestHandler<{}, TestPlanner[], {}, IQuery> =
  asyncHandler(async (req, res) => {
    const queries = req.query;
    // const today = new Date().toISOString().split("T")[0]; // Get today's date in ISO format (YYYY-MM-DD)

    const studentExists = await checkStudentExist({ id: queries.student_id });
    const student =
      studentExists &&
      (await prisma.student.findUnique({
        where: { id: queries.student_id },
        select: { classes: true, tuvs: true },
      }));

    const availableTests = await prisma.testPlanner.findMany({
      where: {
        deleted_at: null,
        archived_at: null,
        // date: { gte: today }, // Ensures data falls in the present or future
        status: { in: [ExamStatus.SCHEDULED, ExamStatus.POSTPONED] }, // Ensures status matches either value
        seats_booked: {
          lt: prisma.testPlanner.fields.seats_available, // Ensures only tests with available seats are retrieved.
        },
        ...(studentExists && {
          class_id: { in: student.classes.map((x) => x.id) }, // Ensures only test with class_id values are retrieved
        }),
        ...(studentExists && {
          test_center_id: { in: student.tuvs.map((x) => x.id) }, // Ensures only test with test_center_id values are retrieved
        }),
        ...(queries.type && { type: capitalize(queries.type) }),
        ...(queries.id && { id: queries.id }),
      },
    });
    res.status(200).json(availableTests);
  });

// @desc        create Plan
// route        POST api/test_plan
// @access      Public
export interface ITestPlannerBody {
  type: TrainingTestType;
  test_center: string;
  date: string;
  seats_available: number;
  seats_booked?: number; // Optional
  notes?: string; // Optional
  created_at?: Date; // Optional, defaults to now()
  deleted_at?: Date | null; // Optional
  archived_at?: Date | null; // Optional
  status?: DrivingTestPlanStatus;
}

const registerTestPlan: RequestHandler<{}, {}, ITestPlannerBody> = asyncHandler(
  async (req, res) => {
    const payload = req.body;
    // generate new id
    let planId: string;
    let planExists: boolean = true;

    // Generate new id if id already assigned to a plan.
    while (planExists) {
      planId = generateUniqueAlphanumericID(20);
      planExists = await checkTestPlanExist(planId);
    }

    const data = { ...payload, id: planId };

    // Create plan with data
    const updatedTestPlan = await createTestPlan(data);

    res.status(201).json(updatedTestPlan);
  }
);

// @desc        UPDATE test plan
// route        PATCH api/test_plans/test_plan
// @access      private
interface UpdateTestPlanBody {
  type?: string;
  date?: string;
  status?: string;
  test_center?: string;
  archived_at?: string;
  deleted_at?: string;
  notes?: string;
}
const updateTestPlan: RequestHandler<{ id: string }, {}, UpdateTestPlanBody> =
  asyncHandler(async (req, res) => {
    try {
      const id = req.params.id;

      // Check if the test plan exists
      const recordExist = await checkTestPlanExist(id);
      if (!recordExist) {
        throw new Error(
          `Record not found! Cannot update record with id ${id}.`
        );
      }

      const deleted_at: Date | undefined =
        req.body.deleted_at && new Date(req.body.deleted_at);
      const archived_at: Date | undefined =
        req.body.archived_at && new Date(req.body.archived_at);

      const data: Partial<
        Omit<TestPlanner, "test_center_id"> & {
          appointment_info?: number[];
          test_center: string;
        }
      > = {
        ...req.body,
        ...(deleted_at && { deleted_at }),
        ...(archived_at && { archived_at }),
        id: id,
      };

      const plan = await patchTestPlan(data);

      // Send a success response with the transaction result
      res.status(200).json(plan);
    } catch (error) {
      // Send the error message in the response
      res.status(400).json({ message: error.message });
    }
  });

// @desc        Delete plan/s. Ids must be sent in array
// route        DELETE api/test_plans
// @access      Public
const deleteTestPlan: RequestHandler = asyncHandler(async (req, res) => {
  const idsArray: string[] = JSON.parse(req.body.ids);

  // Check if 'ids' is provided and is an array
  if (!idsArray || !Array.isArray(idsArray) || idsArray.length === 0) {
    res.status(400);
    throw new Error("Invalid or missing IDs.");
  }

  for (const id of idsArray) {
    const recordExist = await checkTestPlanExist(id);

    // Return error if id doesn't exist
    if (!recordExist) {
      res.status(404);
      throw new Error(`Record not found! Cannot delete record with ID ${id}.`);
    }
  }
  // Delete Record
  const deletedRecord = await deleteTestPlans(idsArray);

  res.status(200).json({
    deleted: deletedRecord,
    message:
      idsArray.length > 1
        ? "Records deleted successfully!"
        : "Record deleted successfully!",
  });
});

export {
  registerTestPlan,
  updateTestPlan,
  deleteTestPlan,
  getTestPlans,
  getTestPlan,
  getAvailableTestPlans,
};
