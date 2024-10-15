import express from "express";
import { registerTestPlan, updateTestPlan, deleteTestPlan, getTestPlan, getTestPlans, } from "../../controllers/fahrschule/testPlanController.js";
import { protect } from "../../middleware/authMiddleware.js";
const testPlannerRoutes = express.Router();
testPlannerRoutes
    .route("/")
    .delete(protect, deleteTestPlan)
    .get(protect, getTestPlans)
    .post(protect, registerTestPlan);
testPlannerRoutes
    .route("/test_plan")
    .get(protect, getTestPlan)
    .patch(protect, updateTestPlan);
export default testPlannerRoutes;
//# sourceMappingURL=testPlannerRoutes.js.map