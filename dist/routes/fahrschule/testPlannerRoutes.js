import express from "express";
import { registerTestPlan, updateTestPlan, deleteTestPlan, getTestPlan, getTestPlans, getAvailableTestPlans, } from "../../controllers/fahrschule/testPlanController.js";
import { protect } from "../../middleware/account-auth-middleware.js";
import { createTestPlannerValidatorMiddleware as validateCreateBody, updateTestPlannerValidatorMiddleware as validateUpdateBody, } from "../../middleware/validators/fahrschule/testPlannerMiddleware.js";
import validateExactFields, { validateExactQueryFields, } from "../../middleware/validators/fahrschule/validateExactFields.js";
import auditLogMiddleware from "../../middleware/auditLogMiddleware.js";
const testPlannerRoutes = express.Router();
const availableTestPlansRoutes = express.Router();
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
    "classes",
];
testPlannerRoutes
    .route("/")
    .delete(protect, auditLogMiddleware("TestPlanner"), deleteTestPlan)
    .get(protect, getTestPlans)
    .post(protect, validateExactFields(allowedFields), validateCreateBody, auditLogMiddleware("TestPlanner"), registerTestPlan);
testPlannerRoutes
    .route("/:id")
    .get(protect, getTestPlan)
    .patch(protect, validateExactFields(allowedFields), validateUpdateBody, auditLogMiddleware("TestPlanner"), updateTestPlan);
const allowed = ["student_id", "type", "id"];
availableTestPlansRoutes.get("/", protect, validateExactQueryFields(allowed), getAvailableTestPlans);
export default testPlannerRoutes;
export { availableTestPlansRoutes };
//# sourceMappingURL=testPlannerRoutes.js.map