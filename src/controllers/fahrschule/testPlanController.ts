import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getAllTestPlans,
  getTestPlan as getSingleTestPlan,
  createTestPlan,
  updateTestPlan as patchTestPlan,
  deleteTestPlans,
  UpdateTestPlanBody,
  createTestPlanBody,
} from "../../services/db/fahrschule/testPlanner.js";
import { PrismaClient, TestPlanner } from "@prisma/client";
import { ExamStatus } from "../../services/Types/index.js";
import { capitalize } from "../../utils/capitalize.js";
import { checkStudentExist } from "../../services/db/fahrschule/students.js";

const prisma = new PrismaClient();

// @desc        Get test plans
// route        GET api/v1/test_plans
// @access      Private
const getTestPlans: RequestHandler = asyncHandler(async (_, res, next) => {
  try {
    const record = await getAllTestPlans();
    res.status(200).json(record);
  } catch (error) {
    next(error);
  }
});

// @desc        Get test plans
// route        GET api/v1/test_plans/test_plan/id
// @access      Private
const getTestPlan: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id }: { id?: string } = req.query;
    const record = await getSingleTestPlan(id);
    res.status(200).json(record[0]);
  } catch (error) {
    next(error);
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

const registerTestPlan: RequestHandler<{ id: string }, {}, createTestPlanBody> =
  asyncHandler(async (req, res, next) => {
    try {
      const payload = req.body;

      // Create plan with data
      const updatedTestPlan = await createTestPlan(payload);

      res.status(201).json(updatedTestPlan);
    } catch (error) {
      next(error);
    }
  });

// @desc        UPDATE test plan
// route        PATCH api/test_plans/test_plan
// @access      private
const updateTestPlan: RequestHandler<{ id: string }, {}, UpdateTestPlanBody> =
  asyncHandler(async (req, res, next) => {
    try {
      const id = req.params.id;

      const plan = await patchTestPlan(id, req.body);

      res.status(200).json(plan);
    } catch (error) {
      next(error);
    }
  });

// @desc        Delete plan/s. Ids must be sent in array
// route        DELETE api/test_plans
// @access      Public
const deleteTestPlan: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const idsArray: string[] = req.body.ids;

    // Delete Record
    const deletedRecord = await deleteTestPlans(idsArray);

    res.status(200).json({
      deleted: deletedRecord,
      message:
        idsArray.length > 1
          ? "Records deleted successfully!"
          : "Record deleted successfully!",
    });
  } catch (error) {
    next(error);
  }
});

export {
  registerTestPlan,
  updateTestPlan,
  deleteTestPlan,
  getTestPlans,
  getTestPlan,
  getAvailableTestPlans,
};
