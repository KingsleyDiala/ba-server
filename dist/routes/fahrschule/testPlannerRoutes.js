import express from "express";
import { registerTestPlan, updateTestPlan, deleteTestPlan, getTestPlan, getTestPlans, } from "../../controllers/fahrschule/testPlanController.js";
import { protect } from "../../middleware/authMiddleware.js";
import { createTestPlannerValidatorMiddleware as validateCreateBody, updateTestPlannerValidatorMiddleware as validateUpdateBody, } from "../../middleware/validators/fahrschule/testPlannerMiddleware.js";
import validateExactFields from "../../middleware/validators/fahrschule/validateExactFields.js";
const testPlannerRoutes = express.Router();
const allowedFields = [
    "id",
    "type",
    "test_center",
    "date",
    "seats_available",
    "seats_booked",
    "notes",
    "deleted_at",
    "archived_at",
    "status",
];
testPlannerRoutes
    .route("/")
    .delete(protect, deleteTestPlan)
    .get(protect, getTestPlans)
    .post(protect, validateExactFields(allowedFields), validateCreateBody, registerTestPlan);
testPlannerRoutes
    .route("/test_plan")
    .get(protect, getTestPlan)
    .patch(protect, validateExactFields(allowedFields), validateUpdateBody, updateTestPlan);
export default testPlannerRoutes;
//# sourceMappingURL=testPlannerRoutes.js.map