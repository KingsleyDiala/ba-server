import express, { Request, Response, NextFunction } from "express";
import expressAsyncHandler from "express-async-handler";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";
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
import {
  getAvailableStudents,
  createRequest,
  getIncoming,
  getOutgoing,
  getCounts,
  approve as approveStudentRequest,
  reject as rejectStudentRequest,
  cancel as cancelStudentRequest,
} from "@/controllers/fahrschule/studentInstructorRequestController.js";
import {
  getStudentNotesHandler,
  getStudentNotesCountHandler,
  getNoteByIdHandler,
  createNoteHandler,
  updateNoteHandler,
  deleteNoteHandler,
} from "@/controllers/fahrschule/instructorStudentNoteController.js";
import {
  getMobileSettings,
  updateMobileSettings,
  revokeAllMobileSessions,
  revokeMobileSession,
  getMobileRestrictions,
} from "@/controllers/fahrschule/instructorMobileSettingsController.js";
import { updateBookingSettingsValidatorMiddleware } from "@/middleware/validators/fahrschule/booking-settings-validation-middleware.js";
import {
  createOverrideValidatorMiddleware,
  updateOverrideValidatorMiddleware,
  bulkCreateOverrideValidatorMiddleware,
} from "@/middleware/validators/fahrschule/availability-override-validation-middleware.js";
import {
  authenticateAccount,
  authorizeAccountPermissions,
  requireEntityOwnerOrPermission,
} from "@/middleware/account-auth-middleware.js";
import { hasAccountPermissions } from "@/services/db/auth/role-service.js";
import validateExactFields from "@/middleware/validators/fahrschule/validateExactFields.js";
import {
  createInstructorValidatorMiddleware,
  updateInstructorValidatorMiddleware,
  deleteInstructorValidatorMiddleware,
} from "@/middleware/validators/fahrschule/instructorValidationMiddleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";
import fileUpload from "express-fileupload";

/**
 * Middleware for calendar appointments - returns empty array (silent failure) if no READ_INSTRUCTORS permission.
 * SUPER_ADMIN and ADMIN roles always have access.
 * This is used for calendar view where we want graceful degradation instead of 403 errors.
 */
const requireInstructorViewPermissionSilent = expressAsyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    const account = req.account as any;

    if (!account) {
      // Return empty array to match controller response format
      res.json([]);
      return;
    }

    // SUPER_ADMIN and ADMIN always have access
    const isSuperAdminOrAdmin = account.roles?.some(
      (r: any) => r.role?.name === "SUPER_ADMIN" || r.role?.name === "ADMIN"
    );

    if (isSuperAdminOrAdmin) {
      next();
      return;
    }

    // Check if user has READ_INSTRUCTORS permission
    const canRead = await hasAccountPermissions(account.id, ["READ_INSTRUCTORS"]);
    if (!canRead) {
      // Silent failure - return empty array to match controller response format
      res.json([]);
      return;
    }

    next();
  }
);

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
    authorizeAccountPermissions("DELETE_INSTRUCTORS"),
    deleteInstructorValidatorMiddleware,
    auditLogMiddleware("DrivingInstructor"),
    deleteInstructor
  )
  .get(authenticateAccount, authorizeAccountPermissions("READ_INSTRUCTORS"), getInstructors)
  .post(
    authenticateAccount,
    authorizeAccountPermissions("CREATE_INSTRUCTORS"),
    validateExactFields(allowedCreateFields),
    createInstructorValidatorMiddleware,
    auditLogMiddleware("DrivingInstructor"),
    registerInstructor
  );

instructorRoutes.get(
  "/availability/times/:id",
  authenticateAccount,
  authorizeAccountPermissions("READ_INSTRUCTORS"),
  getAvailabilityController
);
instructorRoutes.get(
  "/availability/days/:id",
  authenticateAccount,
  authorizeAccountPermissions("READ_INSTRUCTORS"),
  getInstructorAvailabilityDaysController
);

instructorRoutes.get(
  "/vehicles/availability/:id",
  authenticateAccount,
  authorizeAccountPermissions("READ_INSTRUCTORS"),
  getAvailableVehicleController
);

// Assign students to instructor
instructorRoutes.post(
  "/:id/assign-students",
  authenticateAccount,
  authorizeAccountPermissions("UPDATE_INSTRUCTORS"),
  auditLogMiddleware("DrivingInstructor"),
  assignStudentsToInstructorController
);

// Unassign student from instructor
instructorRoutes.delete(
  "/:id/unassign-student/:studentId",
  authenticateAccount,
  authorizeAccountPermissions("UPDATE_INSTRUCTORS"),
  auditLogMiddleware("DrivingInstructor"),
  unassignStudentFromInstructorController
);

// Assign vehicles to instructor
instructorRoutes.post(
  "/:id/assign-vehicles",
  authenticateAccount,
  authorizeAccountPermissions("UPDATE_INSTRUCTORS"),
  auditLogMiddleware("DrivingInstructor"),
  assignVehiclesToInstructorController
);

// Unassign vehicle from instructor
instructorRoutes.delete(
  "/:id/unassign-vehicle/:vehicleId",
  authenticateAccount,
  authorizeAccountPermissions("UPDATE_INSTRUCTORS"),
  auditLogMiddleware("DrivingInstructor"),
  unassignVehicleFromInstructorController
);

// Calendar appointments - uses silent failure middleware for graceful degradation
instructorRoutes.get(
  "/appointments/:id",
  authenticateAccount,
  requireInstructorViewPermissionSilent,
  getInstructorAppointmentsController
);

// Booking settings routes
instructorRoutes
  .route("/:instructorId/booking-settings")
  .get(authenticateAccount, authorizeAccountPermissions("READ_INSTRUCTORS"), getBookingSettings)
  .patch(
    authenticateAccount,
    authorizeAccountPermissions("MANAGE_SCHEDULE"),
    updateBookingSettingsValidatorMiddleware,
    auditLogMiddleware("InstructorBookingSettings"),
    patchBookingSettings
  );

// Availability override routes
instructorRoutes
  .route("/:instructorId/availability-overrides")
  .get(
    authenticateAccount,
    authorizeAccountPermissions("MANAGE_SCHEDULE"),
    getAvailabilityOverrides
  )
  .post(
    authenticateAccount,
    authorizeAccountPermissions("MANAGE_SCHEDULE"),
    createOverrideValidatorMiddleware,
    auditLogMiddleware("AvailabilityOverride"),
    createAvailabilityOverride
  );

// Bulk create overrides (must come before :overrideId route)
instructorRoutes.post(
  "/:instructorId/availability-overrides/bulk",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_SCHEDULE"),
  bulkCreateOverrideValidatorMiddleware,
  auditLogMiddleware("AvailabilityOverride"),
  createBulkAvailabilityOverrides
);

// Check for conflicts before blocking (must come before :overrideId route)
instructorRoutes.post(
  "/:instructorId/availability-overrides/check-conflicts",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_SCHEDULE"),
  checkAvailabilityConflicts
);

instructorRoutes
  .route("/:instructorId/availability-overrides/:overrideId")
  .get(authenticateAccount, authorizeAccountPermissions("MANAGE_SCHEDULE"), getAvailabilityOverride)
  .patch(
    authenticateAccount,
    authorizeAccountPermissions("MANAGE_SCHEDULE"),
    updateOverrideValidatorMiddleware,
    auditLogMiddleware("AvailabilityOverride"),
    patchAvailabilityOverride
  )
  .delete(
    authenticateAccount,
    authorizeAccountPermissions("MANAGE_SCHEDULE"),
    auditLogMiddleware("AvailabilityOverride"),
    deleteAvailabilityOverride
  );

// Available slots route (enhanced with overrides)
// Note: BOOK_LESSONS allows students to see availability for booking
instructorRoutes.get(
  "/:instructorId/available-slots",
  authenticateAccount,
  authorizeAccountPermissions("BOOK_LESSONS"),
  getAvailableSlots
);

// Cancellation requests routes for instructor
instructorRoutes.get(
  "/:instructorId/cancellation-requests",
  authenticateAccount,
  authorizeAccountPermissions("CANCEL_LESSONS"),
  getInstructorCancellationRequestsHandler
);

instructorRoutes.patch(
  "/:instructorId/cancellation-requests/:requestId/approve",
  authenticateAccount,
  authorizeAccountPermissions("CANCEL_LESSONS"),
  auditLogMiddleware("CancellationRequest"),
  approveCancellationRequestHandler
);

instructorRoutes.patch(
  "/:instructorId/cancellation-requests/:requestId/reject",
  authenticateAccount,
  authorizeAccountPermissions("CANCEL_LESSONS"),
  auditLogMiddleware("CancellationRequest"),
  rejectCancellationRequestHandler
);

// Success rate route (must come before /:id to prevent matching)
instructorRoutes.get(
  "/:id/success-rate",
  authenticateAccount,
  authorizeAccountPermissions("READ_INSTRUCTORS"),
  getInstructorSuccessRateController
);

// ============================================================
// Student Request Routes (instructor-to-instructor transfers)
// ============================================================

// Get available students for instructor to request
instructorRoutes.get(
  "/:instructorId/available-students",
  authenticateAccount,
  getAvailableStudents
);

// Get student request counts (for badges)
instructorRoutes.get("/:instructorId/student-requests/counts", authenticateAccount, getCounts);

// Get incoming student requests (as current instructor)
instructorRoutes.get("/:instructorId/student-requests/incoming", authenticateAccount, getIncoming);

// Get outgoing student requests (made by instructor)
instructorRoutes.get("/:instructorId/student-requests/outgoing", authenticateAccount, getOutgoing);

// Create a student request
instructorRoutes.post(
  "/:instructorId/student-requests",
  authenticateAccount,
  auditLogMiddleware("StudentInstructorRequest"),
  createRequest
);

// Approve a student request (as current instructor)
instructorRoutes.post(
  "/:instructorId/student-requests/:requestId/approve",
  authenticateAccount,
  auditLogMiddleware("StudentInstructorRequest"),
  approveStudentRequest
);

// Reject a student request (as current instructor)
instructorRoutes.post(
  "/:instructorId/student-requests/:requestId/reject",
  authenticateAccount,
  auditLogMiddleware("StudentInstructorRequest"),
  rejectStudentRequest
);

// Cancel a student request (as requesting instructor)
instructorRoutes.post(
  "/:instructorId/student-requests/:requestId/cancel",
  authenticateAccount,
  auditLogMiddleware("StudentInstructorRequest"),
  cancelStudentRequest
);

// ============================================================
// Instructor Student Notes Routes
// ============================================================

// Get all notes for a student
instructorRoutes.get(
  "/:instructorId/students/:studentId/notes",
  authenticateAccount,
  getStudentNotesHandler
);

// Get notes count for a student
instructorRoutes.get(
  "/:instructorId/students/:studentId/notes/count",
  authenticateAccount,
  getStudentNotesCountHandler
);

// Create a new note for a student
instructorRoutes.post(
  "/:instructorId/students/:studentId/notes",
  authenticateAccount,
  auditLogMiddleware("InstructorStudentNote"),
  createNoteHandler
);

// Get a specific note
instructorRoutes.get(
  "/:instructorId/students/:studentId/notes/:noteId",
  authenticateAccount,
  getNoteByIdHandler
);

// Update a note
instructorRoutes.patch(
  "/:instructorId/students/:studentId/notes/:noteId",
  authenticateAccount,
  auditLogMiddleware("InstructorStudentNote"),
  updateNoteHandler
);

// Delete a note
instructorRoutes.delete(
  "/:instructorId/students/:studentId/notes/:noteId",
  authenticateAccount,
  auditLogMiddleware("InstructorStudentNote"),
  deleteNoteHandler
);

// ============================================================
// Mobile Settings Routes
// ============================================================

instructorRoutes
  .route("/:instructorId/mobile-settings")
  .get(
    authenticateAccount,
    authorizeAccountPermissions("MANAGE_INSTRUCTOR_MOBILE_ACCESS"),
    getMobileSettings
  )
  .patch(
    authenticateAccount,
    authorizeAccountPermissions("MANAGE_INSTRUCTOR_MOBILE_ACCESS"),
    updateMobileSettings
  );

instructorRoutes.post(
  "/:instructorId/mobile-settings/revoke-all-sessions",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_INSTRUCTOR_MOBILE_ACCESS"),
  revokeAllMobileSessions
);

instructorRoutes.delete(
  "/:instructorId/mobile-settings/sessions/:sessionId",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_INSTRUCTOR_MOBILE_ACCESS"),
  revokeMobileSession
);

// Self-access endpoint for mobile client (instructor can only access their own restrictions)
instructorRoutes.get(
  "/:instructorId/mobile-restrictions",
  authenticateAccount,
  expressAsyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const account = req.account;
    if (!account || account.entity_id !== req.params.instructorId) {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);
      res.status(403).json({ success: false, message: rm.error.auth.accessDenied() });
      return;
    }
    next();
  }),
  getMobileRestrictions
);

instructorRoutes
  .route("/:id")
  .get(authenticateAccount, authorizeAccountPermissions("READ_INSTRUCTORS"), getInstructor)
  .patch(
    authenticateAccount,
    requireEntityOwnerOrPermission("id", "UPDATE_INSTRUCTORS"),
    validateExactFields(allowedEditFieldsFields),
    updateInstructorValidatorMiddleware,
    auditLogMiddleware("DrivingInstructor"),
    updateInstructor
  );

export default instructorRoutes;
