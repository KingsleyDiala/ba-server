import express from "express";
import {
  registerInstructor,
  updateInstructor,
  deleteInstructor,
  getInstructors,
  getInstructor,
  getAvailableVehicleController,
  getAvailabilityController,
  getInstructorAvailabilityDaysController,
  getInstructorAppointmentsController,
} from "../../controllers/fahrschule/instructorController.js";
import { protect } from "../../middleware/authMiddleware.js";
import validateExactFields from "../../middleware/validators/fahrschule/validateExactFields.js";
import {
  createInstructorValidatorMiddleware,
  updateInstructorValidatorMiddleware,
  deleteInstructorValidatorMiddleware,
} from "../../middleware/validators/fahrschule/instructorValidationMiddleware.js";
import auditLogMiddleware from "../../../src/middleware/auditLogMiddleware.js";
import fileUpload from "express-fileupload";

const allowedCreateFields = [
  "first_name",
  "last_name",
  "gender",
  "birthday",
  "email",
  "telephone",
  "address",
  "city",
  "postcode",
  "salutation",
  "language",
  "additional_info",
  "country",
  "image_id",
  "branch_id",
  "classes",
  "middle_name",
  "vehicles",
];

const allowedEditFieldsFields = [
  ...allowedCreateFields,
  "archived_at",
  "deleted_at",
  "availability",
  "status",
];

const instructorRoutes = express.Router();

// Enable file upload middleware
instructorRoutes.use(fileUpload());

instructorRoutes
  .route("/")
  .delete(
    protect,
    deleteInstructorValidatorMiddleware,
    auditLogMiddleware("DrivingInstructor"),
    deleteInstructor
  )
  .get(protect, getInstructors)
  .post(
    protect,
    validateExactFields(allowedCreateFields),
    createInstructorValidatorMiddleware,
    auditLogMiddleware("DrivingInstructor"),
    registerInstructor
  );

instructorRoutes.get(
  "/availability/times/:id",
  protect,
  getAvailabilityController
);
instructorRoutes.get(
  "/availability/days/:id",
  protect,
  getInstructorAvailabilityDaysController
);

instructorRoutes.get(
  "/vehicles/availability/:id",
  protect,
  getAvailableVehicleController
);

instructorRoutes
  .route("/:id")
  .get(protect, getInstructor)
  .patch(
    protect,
    validateExactFields(allowedEditFieldsFields),
    updateInstructorValidatorMiddleware,
    auditLogMiddleware("DrivingInstructor"),
    updateInstructor
  );

instructorRoutes.get(
  "/appointments/:id",
  protect,
  getInstructorAppointmentsController
);

export default instructorRoutes;
