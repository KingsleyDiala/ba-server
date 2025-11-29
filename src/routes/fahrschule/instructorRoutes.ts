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
  assignStudentsToInstructorController,
  unassignStudentFromInstructorController,
  assignVehiclesToInstructorController,
  unassignVehicleFromInstructorController,
} from "@/controllers/fahrschule/instructorController.js";
import {
  authenticateAccount,
  authorizeAccountPermissions,
} from "@/middleware/account-auth-middleware.js";
import validateExactFields from "@/middleware/validators/fahrschule/validateExactFields.js";
import {
  createInstructorValidatorMiddleware,
  updateInstructorValidatorMiddleware,
  deleteInstructorValidatorMiddleware,
} from "@/middleware/validators/fahrschule/instructorValidationMiddleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";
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
    authenticateAccount,
    deleteInstructorValidatorMiddleware,
    auditLogMiddleware("DrivingInstructor"),
    deleteInstructor
  )
  .get(authenticateAccount, getInstructors)
  .post(
    authenticateAccount,
    validateExactFields(allowedCreateFields),
    createInstructorValidatorMiddleware,
    auditLogMiddleware("DrivingInstructor"),
    registerInstructor
  );

instructorRoutes.get("/availability/times/:id", authenticateAccount, getAvailabilityController);
instructorRoutes.get(
  "/availability/days/:id",
  authenticateAccount,
  getInstructorAvailabilityDaysController
);

instructorRoutes.get(
  "/vehicles/availability/:id",
  authenticateAccount,
  getAvailableVehicleController
);

// Assign students to instructor
instructorRoutes.post(
  "/:id/assign-students",
  authenticateAccount,
  authorizeAccountPermissions("WRITE_USERS"),
  auditLogMiddleware("DrivingInstructor"),
  assignStudentsToInstructorController
);

// Unassign student from instructor
instructorRoutes.delete(
  "/:id/unassign-student/:studentId",
  authenticateAccount,
  authorizeAccountPermissions("WRITE_USERS"),
  auditLogMiddleware("DrivingInstructor"),
  unassignStudentFromInstructorController
);

// Assign vehicles to instructor
instructorRoutes.post(
  "/:id/assign-vehicles",
  authenticateAccount,
  authorizeAccountPermissions("WRITE_USERS"),
  auditLogMiddleware("DrivingInstructor"),
  assignVehiclesToInstructorController
);

// Unassign vehicle from instructor
instructorRoutes.delete(
  "/:id/unassign-vehicle/:vehicleId",
  authenticateAccount,
  authorizeAccountPermissions("WRITE_USERS"),
  auditLogMiddleware("DrivingInstructor"),
  unassignVehicleFromInstructorController
);

instructorRoutes.get("/appointments/:id", authenticateAccount, getInstructorAppointmentsController);

instructorRoutes
  .route("/:id")
  .get(authenticateAccount, getInstructor)
  .patch(
    authenticateAccount,
    validateExactFields(allowedEditFieldsFields),
    updateInstructorValidatorMiddleware,
    auditLogMiddleware("DrivingInstructor"),
    updateInstructor
  );

export default instructorRoutes;
