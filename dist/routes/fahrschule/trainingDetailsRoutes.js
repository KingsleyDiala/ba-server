import express from "express";
import { registerTrainingDetailController, updateTrainingDetailController, deleteTrainingDetailController, getTrainingDetailsController, } from "../../controllers/fahrschule/trainingDetailController.js";
import { protect } from "../../middleware/authMiddleware.js";
import validateExactFields from "../../middleware/validators/fahrschule/validateExactFields.js";
import { createTrainingDetailValidatorMiddleware, updateTrainingDetailValidatorMiddleware, deleteTrainingDetailValidatorMiddleware, } from "../../middleware/validators/fahrschule/trainingDetailValidationMiddleware.js";
const allowedCreateFields = [
    "class_id",
    "mandatory_hours",
    "type",
    "duplicate_class_details",
    "duplicate_class_id",
];
const allowedEditFieldsFields = [
    ...allowedCreateFields,
    "archived_at",
    "deleted_at",
];
const trainingDetailRoutes = express.Router();
trainingDetailRoutes
    .route("/:id")
    .delete(protect, deleteTrainingDetailValidatorMiddleware, deleteTrainingDetailController)
    .get(protect, getTrainingDetailsController)
    .post(protect, validateExactFields(allowedCreateFields), createTrainingDetailValidatorMiddleware, registerTrainingDetailController);
trainingDetailRoutes
    .route("/:id")
    .patch(protect, validateExactFields(allowedEditFieldsFields), updateTrainingDetailValidatorMiddleware, updateTrainingDetailController);
export default trainingDetailRoutes;
//# sourceMappingURL=trainingDetailsRoutes.js.map