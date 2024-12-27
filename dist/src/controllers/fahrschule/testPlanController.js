import asyncHandler from "express-async-handler";
import { getAllTestPlans, getTestPlan as getSingleTestPlan, createTestPlan, updateTestPlan as patchTestPlan, deleteTestPlans, checkTestPlanExist, } from "../../services/db/fahrschule/testPlanner.js";
import { generateUniqueAlphanumericID } from "../../services/db/auxFunctions.js";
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
    const plan = await checkTestPlanExist(id);
    if (plan) {
        const record = await getSingleTestPlan({ id: id });
        res.status(200).json(record[0]);
    }
    else {
        res.status(404).json({ message: "Record not found!" });
    }
});
const registerTestPlan = asyncHandler(async (req, res) => {
    const payload = req.body;
    // generate new id
    let planId;
    let planExists = true;
    // Generate new id if id already assigned to a plan.
    while (planExists) {
        planId = generateUniqueAlphanumericID(20);
        planExists = await checkTestPlanExist(planId);
    }
    const data = { ...payload, id: planId };
    // Create plan with data
    const updatedTestPlan = await createTestPlan(data);
    res.status(201).json(updatedTestPlan);
});
const updateTestPlan = asyncHandler(async (req, res) => {
    try {
        // Check if the test plan exists
        const recordExist = await checkTestPlanExist(req.body.id);
        if (!recordExist) {
            throw new Error(`Record not found! Cannot update record with id ${req.body.id}.`);
        }
        const deleted_at = req.body.deleted_at && new Date(req.body.deleted_at);
        const archived_at = req.body.archived_at && new Date(req.body.archived_at);
        const data = {
            ...req.body,
            ...(deleted_at && { deleted_at }),
            ...(archived_at && { archived_at }),
        };
        const plan = await patchTestPlan(data);
        // Send a success response with the transaction result
        res.status(200).json(plan);
    }
    catch (error) {
        // Send the error message in the response
        res.status(400).json({ message: error.message });
    }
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
        message: idsArray.length > 1
            ? "Records deleted successfully!"
            : "Record deleted successfully!",
    });
});
export { registerTestPlan, updateTestPlan, deleteTestPlan, getTestPlans, getTestPlan, };
//# sourceMappingURL=testPlanController.js.map