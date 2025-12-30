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
  getInstructorSuccessRateController,
} from "@/controllers/fahrschule/instructorController.js";
import {
  getBookingSettings,
  patchBookingSettings,
} from "@/controllers/fahrschule/bookingSettingsController.js";
import {
  getAvailabilityOverrides,
  getAvailabilityOverride,
  createAvailabilityOverride,
  createBulkAvailabilityOverrides,
  patchAvailabilityOverride,
  deleteAvailabilityOverride,
  checkAvailabilityConflicts,
} from "@/controllers/fahrschule/availabilityOverrideController.js";
import { getAvailableSlots } from "@/controllers/fahrschule/availableSlotsController.js";
import {
  getInstructorCancellationRequestsHandler,
  approveCancellationRequestHandler,
  rejectCancellationRequestHandler,
} from "@/controllers/fahrschule/studentLessonsController.js";
import { updateBookingSettingsValidatorMiddleware } from "@/middleware/validators/fahrschule/booking-settings-validation-middleware.js";
import {
  createOverrideValidatorMiddleware,
  updateOverrideValidatorMiddleware,
  bulkCreateOverrideValidatorMiddleware,
} from "@/middleware/validators/fahrschule/availability-override-validation-middleware.js";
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

// Booking settings routes
instructorRoutes
  .route("/:instructorId/booking-settings")
  .get(authenticateAccount, getBookingSettings)
  .patch(
    authenticateAccount,
    updateBookingSettingsValidatorMiddleware,
    auditLogMiddleware("InstructorBookingSettings"),
    patchBookingSettings
  );

// Availability override routes
instructorRoutes
  .route("/:instructorId/availability-overrides")
  .get(authenticateAccount, getAvailabilityOverrides)
  .post(
    authenticateAccount,
    createOverrideValidatorMiddleware,
    auditLogMiddleware("AvailabilityOverride"),
    createAvailabilityOverride
  );

// Bulk create overrides (must come before :overrideId route)
instructorRoutes.post(
  "/:instructorId/availability-overrides/bulk",
  authenticateAccount,
  bulkCreateOverrideValidatorMiddleware,
  auditLogMiddleware("AvailabilityOverride"),
  createBulkAvailabilityOverrides
);

// Check for conflicts before blocking (must come before :overrideId route)
instructorRoutes.post(
  "/:instructorId/availability-overrides/check-conflicts",
  authenticateAccount,
  checkAvailabilityConflicts
);

instructorRoutes
  .route("/:instructorId/availability-overrides/:overrideId")
  .get(authenticateAccount, getAvailabilityOverride)
  .patch(
    authenticateAccount,
    updateOverrideValidatorMiddleware,
    auditLogMiddleware("AvailabilityOverride"),
    patchAvailabilityOverride
  )
  .delete(
    authenticateAccount,
    auditLogMiddleware("AvailabilityOverride"),
    deleteAvailabilityOverride
  );

// Available slots route (enhanced with overrides)
instructorRoutes.get("/:instructorId/available-slots", authenticateAccount, getAvailableSlots);

// Cancellation requests routes for instructor
instructorRoutes.get(
  "/:instructorId/cancellation-requests",
  authenticateAccount,
  getInstructorCancellationRequestsHandler
);

instructorRoutes.patch(
  "/:instructorId/cancellation-requests/:requestId/approve",
  authenticateAccount,
  auditLogMiddleware("CancellationRequest"),
  approveCancellationRequestHandler
);

instructorRoutes.patch(
  "/:instructorId/cancellation-requests/:requestId/reject",
  authenticateAccount,
  auditLogMiddleware("CancellationRequest"),
  rejectCancellationRequestHandler
);

// Success rate route (must come before /:id to prevent matching)
instructorRoutes.get("/:id/success-rate", authenticateAccount, getInstructorSuccessRateController);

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
