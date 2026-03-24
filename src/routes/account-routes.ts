import express from "express";
import {
  registerAccount,
  loginAccount,
  logoutAccount,
  refreshTokens,
  logoutAllDevices,
  getAccountProfile,
  updateAccountProfile,
  requestPasswordReset,
  requestPasswordResetCode,
  verifyPasswordResetCode,
  resetPassword,
  changePassword,
  verifyEmail,
  getActiveSessions,
  revokeSessionController,
  getTrustedDevices,
  revokeTrustedDevice,
  revokeAllTrustedDevicesController,
  createAccountForEntity,
  getAccountByEntity,
  getAllAccounts,
  deleteAccounts,
  updatePushToken,
  verifyStudentEmail,
  setInitialPassword,
  resendVerificationEmail,
  requestAccountDeletion,
  getDeletionRequestStatus,
  cancelDeletionRequest,
  resolveDeletionRequestHandler,
  requestDataExport,
  completeOnboardingWizard,
  dismissOnboardingChecklist,
  getOnboardingChecklistCounts,
  completeChecklistItem,
} from "../controllers/account-controller.js";
import {
  getNotificationPreferences,
  updateNotificationPreferences,
} from "../controllers/notification-preference-controller.js";
import {
  authenticate,
  authenticateAccount,
  requireAdmin,
  requireRoles,
} from "../middleware/account-auth-middleware.js";
import {
  passwordResetLimiter,
  refreshTokenLimiter,
  pushTokenLimiter,
  dataExportLimiter,
} from "../middleware/rateLimiterMiddlware.js";
import {
  validateAccountRegistration,
  validateLogin,
  validateProfileUpdate,
  validatePasswordUpdateRequest,
  validatePasswordUpdate,
  validatePasswordResetCode,
  validateEmailUpdate,
  validateRoleAssignment,
  validateBulkRoleAssignment,
  validatePushToken,
} from "../middleware/validators/account-validation.js";

const router = express.Router();

// Public routes (no authentication required)
// Note: authLimiter is already applied at the server level for /api/v1/accounts
router.post("/login", validateLogin, loginAccount);
router.post(
  "/password-reset/request",
  passwordResetLimiter, // Additional stricter limiting for password reset
  validatePasswordUpdateRequest,
  requestPasswordReset
);
router.post(
  "/password-reset/confirm",
  passwordResetLimiter, // Additional stricter limiting for password reset
  validatePasswordUpdate,
  resetPassword
);
// Mobile password reset flow (6-digit code)
router.post(
  "/password-reset/request-code",
  passwordResetLimiter,
  validatePasswordUpdateRequest,
  requestPasswordResetCode
);
router.post(
  "/password-reset/verify-code",
  passwordResetLimiter,
  validatePasswordResetCode,
  verifyPasswordResetCode
);

// Student onboarding routes (PUBLIC - no authentication required)
// These are used for the student registration flow
router.post(
  "/verify-student-email",
  passwordResetLimiter, // Use password reset limiter for security
  verifyStudentEmail
);
router.post(
  "/set-initial-password",
  passwordResetLimiter, // Use password reset limiter for security
  setInitialPassword
);
router.post(
  "/resend-verification",
  passwordResetLimiter, // Use password reset limiter for security
  resendVerificationEmail
);

router.post("/register", authenticateAccount, validateAccountRegistration, registerAccount);
router.post("/logout", logoutAccount); // Device ID automatically extracted from cookies, no auth required for logout
router.post("/logout-all", authenticateAccount, logoutAllDevices);
router.post("/refresh-token", refreshTokenLimiter, refreshTokens); // No auth required, uses refresh token from cookie
// Dynamic import for validateSession to avoid Jest ES module issues
router.get("/validate", async (req, res, next) => {
  try {
    const { validateSession } = await import("../controllers/account-controller.js");
    await validateSession(req, res, next);
  } catch (error) {
    next(error);
  }
}); // No auth required, validates session from cookies
router.get("/profile", authenticate, getAccountProfile);
router.put("/profile", authenticate, validateProfileUpdate, updateAccountProfile);
router.post(
  "/change-password",
  authenticate,
  passwordResetLimiter, // Use same rate limiting as password reset for security
  validatePasswordUpdate,
  changePassword
);
router.post("/verify-email", authenticate, validateEmailUpdate, verifyEmail);
router.get("/sessions", authenticate, getActiveSessions);
router.delete("/sessions/:sessionId", authenticate, revokeSessionController);

// Trusted device management
router.get("/trusted-devices", authenticate, getTrustedDevices);
router.delete("/trusted-devices/:deviceId", authenticate, revokeTrustedDevice);
router.delete("/trusted-devices", authenticate, revokeAllTrustedDevicesController);

// Push notification token management
router.patch("/push-token", authenticate, pushTokenLimiter, validatePushToken, updatePushToken);

// Notification preferences
router.get("/notification-preferences", authenticate, getNotificationPreferences);
router.put("/notification-preferences", authenticate, updateNotificationPreferences);

// Account deletion request (user-initiated)
router.post("/request-deletion", authenticate, requestAccountDeletion);
router.get("/deletion-request-status", authenticate, getDeletionRequestStatus);
router.post("/cancel-deletion-request", authenticate, cancelDeletionRequest);
router.post(
  "/resolve-deletion-request",
  authenticate,
  requireRoles("ADMIN", "SUPER_ADMIN"),
  resolveDeletionRequestHandler
);

// Onboarding
router.patch("/onboarding/complete-wizard", authenticate, completeOnboardingWizard);
router.patch("/onboarding/dismiss-checklist", authenticate, dismissOnboardingChecklist);
router.get("/onboarding/checklist-counts", authenticate, getOnboardingChecklistCounts);
router.patch("/onboarding/checklist-items", authenticate, completeChecklistItem);

// GDPR data export (Art. 15/20)
router.post("/request-data-export", authenticate, dataExportLimiter, requestDataExport);

// Entity-related routes
router.post("/entity", authenticate, validateRoleAssignment, createAccountForEntity);
router.get("/entity/:entity_type/:entity_id", authenticate, getAccountByEntity);

// Admin routes (requires ADMIN role)
router.get("/admin/accounts", authenticate, requireAdmin, getAllAccounts);
router.delete(
  "/admin/accounts",
  authenticate,
  requireAdmin,
  validateBulkRoleAssignment,
  deleteAccounts
);

// Health check
router.get("/health", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Account authentication service is healthy",
    timestamp: new Date().toISOString(),
  });
});

export default router;
