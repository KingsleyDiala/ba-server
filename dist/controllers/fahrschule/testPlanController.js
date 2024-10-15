import asyncHandler from "express-async-handler";
import { getAllTestPlans, getTestPlan as getSingleTestPlan, createTestPlan, updateTestPlan as patchTestPlan, deleteTestPlans, checkTestPlanExist, } from "../../helper/db/fahrschule/testPlanner.js";
import { generateUniqueAlphanumericID } from "../../helper/db/auxFunctions.js";
// @desc        Get test plans
// route        GET api/v1/test_plans
// @access      Private
const getTestPlans = asyncHandler(async (_, res) => {
    const record = await getAllTestPlans();
    res.status(200).json(record);
});
// @desc        Get test plans
// route        GET api/v1/test_plans/test_plan/id
// @access      Private
const getTestPlan = asyncHandler(async (req, res) => {
    const { id } = req.query;
    const plan = await checkTestPlanExist({ id: id });
    if (plan) {
        const record = await getSingleTestPlan({ id: id });
        res.status(200).json(record[0]);
    }
    else {
        res.status(404).json({ message: "Record not found!" });
    }
});
// @desc        create Plan
// route        POST api/test_plan
// @access      Public
const registerTestPlan = asyncHandler(async (req, res) => {
    // generate new id
    let planId;
    let planExists = true;
    // Generate new id if id already assigned to a plan.
    while (planExists) {
        planId = generateUniqueAlphanumericID(20);
        planExists = await checkTestPlanExist({ id: planId });
    }
    const data = {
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
const updateTestPlan = asyncHandler(async (req, res) => {
    const { id } = req.body;
    const recordExist = await checkTestPlanExist({ id: id });
    // Trow error if plan doesn't exist
    if (!recordExist) {
        res.status(404);
        throw new Error(`Record not found! Cannot update record with id ${id}.`);
    }
    const data = {
        ...req.body,
    };
    // Patch plan with new data
    const updatedTestPlan = await patchTestPlan(data);
    res.status(200).json(updatedTestPlan);
});
// @desc        Delete plan/s. Ids must be sent in array
// route        DELETE api/test_plans
// @access      Public
const deleteTestPlan = asyncHandler(async (req, res) => {
    const idsArray = JSON.parse(req.body.ids);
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
        message: idsArray.length > 1
            ? "Records deleted successfully!"
            : "Record deleted successfully!",
    });
});
export { registerTestPlan, updateTestPlan, deleteTestPlan, getTestPlans, getTestPlan, };
//# sourceMappingURL=testPlanController.js.map