import express from "express";
import {
  createLeaveRequestHandler,
  updateLeaveRequestHandler,
  cancelLeaveRequestHandler,
  deleteLeaveRequestHandler,
  getMyLeaveRequestsHandler,
  getMyLeaveBalanceHandler,
  getLeaveRequestsHandler,
  getLeaveRequestHandler,
  getLeaveRequestConflictsHandler,
  approveLeaveRequestHandler,
  rejectLeaveRequestHandler,
} from "@/controllers/fahrschule/leaveRequestController.js";
import {
  authenticateAccount,
  requirePermissions,
  requireInstructor,
} from "@/middleware/account-auth-middleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const leaveRequestRoutes = express.Router();

// All routes require authentication
leaveRequestRoutes.use(authenticateAccount);

// ============================================================================
// Instructor routes (must come before /:id to avoid matching "my" as an ID)
// ============================================================================

// Get my leave requests
leaveRequestRoutes.get("/my", getMyLeaveRequestsHandler);

// Get my leave balance
leaveRequestRoutes.get("/my/balance", getMyLeaveBalanceHandler);

// Create a new leave request
leaveRequestRoutes.post(
  "/",
  requireInstructor,
  auditLogMiddleware("LeaveRequest"),
  createLeaveRequestHandler
);

// Update a pending leave request
leaveRequestRoutes.patch(
  "/:id/update",
  requireInstructor,
  auditLogMiddleware("LeaveRequest"),
  updateLeaveRequestHandler
);

// Cancel a pending leave request
leaveRequestRoutes.patch(
  "/:id/cancel",
  requireInstructor,
  auditLogMiddleware("LeaveRequest"),
  cancelLeaveRequestHandler
);

// Delete a cancelled leave request (soft delete)
leaveRequestRoutes.delete(
  "/:id",
  requireInstructor,
  auditLogMiddleware("LeaveRequest"),
  deleteLeaveRequestHandler
);

// ============================================================================
// Admin routes (require APPROVE_LEAVE_REQUESTS permission)
// ============================================================================

// Get all leave requests (admin view)
leaveRequestRoutes.get("/", requirePermissions("APPROVE_LEAVE_REQUESTS"), getLeaveRequestsHandler);

// Get a single leave request
leaveRequestRoutes.get(
  "/:id",
  requirePermissions("APPROVE_LEAVE_REQUESTS"),
  getLeaveRequestHandler
);

// Get conflicts for a leave request
leaveRequestRoutes.get(
  "/:id/conflicts",
  requirePermissions("APPROVE_LEAVE_REQUESTS"),
  getLeaveRequestConflictsHandler
);

// Approve a leave request
leaveRequestRoutes.patch(
  "/:id/approve",
  requirePermissions("APPROVE_LEAVE_REQUESTS"),
  auditLogMiddleware("LeaveRequest"),
  approveLeaveRequestHandler
);

// Reject a leave request
leaveRequestRoutes.patch(
  "/:id/reject",
  requirePermissions("APPROVE_LEAVE_REQUESTS"),
  auditLogMiddleware("LeaveRequest"),
  rejectLeaveRequestHandler
);

export default leaveRequestRoutes;
