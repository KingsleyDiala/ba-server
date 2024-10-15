import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getAllTestPlans,
  getTestPlan as getSingleTestPlan,
  createTestPlan,
  updateTestPlan as patchTestPlan,
  deleteTestPlans,
  checkTestPlanExist,
} from "../../helper/db/fahrschule/testPlanner.js";
import { generateUniqueAlphanumericID } from "../../helper/db/auxFunctions.js";
import { TestPlanner } from "@prisma/client";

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

  const plan = await checkTestPlanExist({ id: id });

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
const registerTestPlan: RequestHandler = asyncHandler(async (req, res) => {
  // generate new id
  let planId: string;
  let planExists: boolean = true;

  // Generate new id if id already assigned to a plan.
  while (planExists) {
    planId = generateUniqueAlphanumericID(20);
    planExists = await checkTestPlanExist({ id: planId });
  }

  const data: Omit<TestPlanner, "test_center_id"> & {
    students: string[];
    appointment_info: string[];
    test_center?: string;
  } = {
    ...req.body,
    id: planId,
    status: "Aktiv",
  };

  // Create instructor with data
  const updatedTestPlan = await createTestPlan(data);

  res.status(201).json(updatedTestPlan);
});

// @desc        UPDATE test plan
// route        PATCH api/test_plans/test_plan
// @access      private
const updateTestPlan: RequestHandler = asyncHandler(async (req, res) => {
  const { id } = req.body;

  const recordExist = await checkTestPlanExist({ id: id });

  // Trow error if plan doesn't exist
  if (!recordExist) {
    res.status(404);
    throw new Error(`Record not found! Cannot update record with id ${id}.`);
  }

  const data: Partial<
    Omit<TestPlanner, "test_center_id"> & {
      students?: string[];
      appointment_info?: string[];
      test_center: string;
    }
  > = {
    ...req.body,
  };
  // Patch plan with new data
  const updatedTestPlan = await patchTestPlan(data);

  res.status(200).json(updatedTestPlan);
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
    const recordExist = await checkTestPlanExist({ id: id });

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
