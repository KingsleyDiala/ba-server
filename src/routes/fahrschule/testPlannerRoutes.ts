import express from "express";
import {
  registerTestPlan,
  updateTestPlan,
  deleteTestPlan,
  getTestPlan,
  getTestPlans,
  getAvailableTestPlans,
} from "@/controllers/fahrschule/testPlanController.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";
import {
  createTestPlannerValidatorMiddleware as validateCreateBody,
  updateTestPlannerValidatorMiddleware as validateUpdateBody,
} from "@/middleware/validators/fahrschule/testPlannerMiddleware.js";
import validateExactFields, {
  validateExactQueryFields,
} from "@/middleware/validators/fahrschule/validateExactFields.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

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
  .delete(authenticateAccount, auditLogMiddleware("TestPlanner"), deleteTestPlan)
  .get(authenticateAccount, getTestPlans)
  .post(
    authenticateAccount,
    validateExactFields(allowedFields),
    validateCreateBody,
    auditLogMiddleware("TestPlanner"),
    registerTestPlan
  );

// Available test plans route - must come BEFORE /:id to avoid "available" being matched as an ID
const allowedQueryFields = ["student_id", "type", "id", "include_eligibility"];
testPlannerRoutes.get(
  "/available",
  authenticateAccount,
  validateExactQueryFields(allowedQueryFields),
  getAvailableTestPlans
);

testPlannerRoutes
  .route("/:id")
  .get(authenticateAccount, getTestPlan)
  .patch(
    authenticateAccount,
    validateExactFields(allowedFields),
    validateUpdateBody,
    auditLogMiddleware("TestPlanner"),
    updateTestPlan
  );

const allowed = ["student_id", "type", "id", "include_eligibility"];
availableTestPlansRoutes.get(
  "/",
  authenticateAccount,
  validateExactQueryFields(allowed),
  getAvailableTestPlans
);

export default testPlannerRoutes;
export { availableTestPlansRoutes };
