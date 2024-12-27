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
import { TestPlanner } from "@prisma/client";
import {
  DrivingTestPlanStatus,
  TrainingTestType,
} from "../../services/Types/index.js";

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
  id: string;
  type?: string;
  date?: string;
  status?: string;
  test_center?: string;
  archived_at?: string;
  deleted_at?: string;
  notes?: string;
}
const updateTestPlan: RequestHandler<{}, {}, UpdateTestPlanBody> = asyncHandler(
  async (req, res) => {
    try {
      // Check if the test plan exists
      const recordExist = await checkTestPlanExist(req.body.id);
      if (!recordExist) {
        throw new Error(
          `Record not found! Cannot update record with id ${req.body.id}.`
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
      };

      const plan = await patchTestPlan(data);

      // Send a success response with the transaction result
      res.status(200).json(plan);
    } catch (error) {
      // Send the error message in the response
      res.status(400).json({ message: error.message });
    }
  }
);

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
};
