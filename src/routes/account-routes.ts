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
  resetPassword,
  verifyEmail,
  getActiveSessions,
  createAccountForEntity,
  getAccountByEntity,
  getAllAccounts,
  deleteAccounts,
} from "../controllers/account-controller.js";
import {
  authenticate,
  authenticateAccount,
} from "../middleware/account-auth-middleware.js";
import { passwordResetLimiter } from "../middleware/rateLimiterMiddlware.js";
import { validateZod } from "../middleware/validators/zod-validation.js";
import {
  registerAccountSchema,
  loginAccountSchema,
  updateAccountProfileSchema,
  requestPasswordResetSchema,
  resetPasswordSchema,
  createAccountForEntitySchema,
  getAccountByEntitySchema,
  deleteAccountsSchema,
  verifyEmailSchema,
  getAllAccountsQuerySchema,
} from "../middleware/validators/account-validation.js";

const router = express.Router();

// Public routes (no authentication required)
// Note: authLimiter is already applied at the server level for /api/v1/accounts
router.post("/login", validateZod(loginAccountSchema), loginAccount);
router.post(
  "/password-reset/request",
  passwordResetLimiter, // Additional stricter limiting for password reset
  validateZod(requestPasswordResetSchema),
  requestPasswordReset
);
router.post(
  "/password-reset/confirm",
  passwordResetLimiter, // Additional stricter limiting for password reset
  validateZod(resetPasswordSchema),
  resetPassword
);

// Protected routes (authentication required)
// Additional rate limiting can be applied here if needed
router.post(
  "/register",
  authenticateAccount,
  validateZod(registerAccountSchema),
  registerAccount
);
router.post("/logout", authenticateAccount, logoutAccount);
router.post("/logout-all", authenticateAccount, logoutAllDevices);
router.post("/refresh-token", refreshTokens); // No auth required, uses refresh token from cookie
router.get("/profile", authenticate, getAccountProfile);
router.put(
  "/profile",
  authenticate,
  validateZod(updateAccountProfileSchema),
  updateAccountProfile
);
router.post(
  "/verify-email",
  authenticate,
  validateZod(verifyEmailSchema),
  verifyEmail
);
router.get("/sessions", authenticate, getActiveSessions);

// Entity-related routes
router.post(
  "/entity",
  authenticate,
  validateZod(createAccountForEntitySchema),
  createAccountForEntity
);
router.get(
  "/entity/:entity_type/:entity_id",
  authenticate,
  validateZod(getAccountByEntitySchema),
  getAccountByEntity
);

// Admin routes (additional authorization middleware would be needed)
router.get(
  "/admin/accounts",
  authenticate,
  validateZod(getAllAccountsQuerySchema),
  getAllAccounts
);
router.delete(
  "/admin/accounts",
  authenticate,
  validateZod(deleteAccountsSchema),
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
