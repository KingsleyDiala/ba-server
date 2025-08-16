import express from "express";
import {
  registerTrainingDetailController,
  updateTrainingDetailController,
  deleteTrainingDetailController,
  getTrainingDetailsController,
} from "@/controllers/fahrschule/trainingDetailController.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";
import validateExactFields from "@/middleware/validators/fahrschule/validateExactFields.js";
import {
  createTrainingDetailValidatorMiddleware,
  updateTrainingDetailValidatorMiddleware,
  deleteTrainingDetailValidatorMiddleware,
} from "@/middleware/validators/fahrschule/trainingDetailValidationMiddleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const allowedCreateFields = [
  "class_id",
  "mandatory_hours",
  "type",
  "duplicate_class_details",
  "duplicate_class_id",
  "mins_per_hour",
];

const allowedEditFieldsFields = [...allowedCreateFields, "archived_at", "deleted_at"];

const trainingDetailRoutes = express.Router();

// Route for fetching all training details (or a filtered list) and creating new ones
trainingDetailRoutes
  .route("/")
  .get(authenticateAccount, getTrainingDetailsController) // Handle GET /api/v1/fahrschule/training-details
  .post(
    authenticateAccount,
    validateExactFields(allowedCreateFields),
    createTrainingDetailValidatorMiddleware,
    auditLogMiddleware("TrainingHours"),
    registerTrainingDetailController
  );

// Route for operations on a specific training detail by ID
trainingDetailRoutes
  .route("/:id")
  .delete(
    authenticateAccount,
    deleteTrainingDetailValidatorMiddleware,
    auditLogMiddleware("TrainingHours"),
    deleteTrainingDetailController
  )
  .get(authenticateAccount, getTrainingDetailsController) // Handle GET /api/v1/fahrschule/training-details/:id
  .patch(
    authenticateAccount,
    validateExactFields(allowedEditFieldsFields),
    updateTrainingDetailValidatorMiddleware,
    auditLogMiddleware("TrainingHours"),
    updateTrainingDetailController
  );

export default trainingDetailRoutes;
