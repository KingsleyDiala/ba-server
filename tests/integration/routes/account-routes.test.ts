import { jest } from "@jest/globals";
import request from "supertest";
import express from "express";

jest.unstable_mockModule("../../../src/middleware/validators/account-validation.js", () => ({
  __esModule: true,
  changePasswordSchema: { safeParse: jest.fn(() => ({ success: true, data: {} })) },
  registerAccountSchema: {},
  loginAccountSchema: {},
  updateAccountProfileSchema: {},
  requestPasswordResetSchema: {},
  resetPasswordSchema: {},
  createAccountForEntitySchema: {},
  getAccountByEntitySchema: {},
  deleteAccountsSchema: {},
  verifyEmailSchema: {},
  getAllAccountsQuerySchema: {},
  validateAccountRegistration: (req: any, res: any, next: any) => next(),
  validateLogin: (req: any, res: any, next: any) => next(),
  validateProfileUpdate: (req: any, res: any, next: any) => next(),
  validatePasswordUpdateRequest: (req: any, res: any, next: any) => next(),
  validatePasswordUpdate: (req: any, res: any, next: any) => next(),
  validatePasswordResetCode: (req: any, res: any, next: any) => next(),
  validateEmailUpdate: (req: any, res: any, next: any) => next(),
  validateRoleAssignment: (req: any, res: any, next: any) => next(),
  validateBulkRoleAssignment: (req: any, res: any, next: any) => next(),
  validatePushToken: (req: any, res: any, next: any) => next(),
}));

// Mock express-rate-limit to prevent console errors
jest.unstable_mockModule("express-rate-limit", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock account controller
jest.unstable_mockModule("../../../src/controllers/account-controller.js", () => ({
  __esModule: true,
  registerAccount: jest.fn((req: any, res: any) =>
    res.status(201).json({ success: true, message: "Account created" })
  ),
  loginAccount: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, message: "Login successful" })
  ),
  logoutAccount: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, message: "Logged out" })
  ),
  refreshTokens: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, message: "Tokens refreshed" })
  ),
  logoutAllDevices: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, message: "Logged out from all devices" })
  ),
  getAccountProfile: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: { id: "account-1" } })
  ),
  updateAccountProfile: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, message: "Profile updated" })
  ),
  requestPasswordReset: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, message: "Reset email sent" })
  ),
  requestPasswordResetCode: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, message: "Reset code sent" })
  ),
  verifyPasswordResetCode: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, message: "Code verified" })
  ),
  resetPassword: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, message: "Password reset" })
  ),
  verifyEmail: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, message: "Email verified" })
  ),
  getActiveSessions: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: [] })
  ),
  revokeSessionController: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, message: "Session revoked" })
  ),
  createAccountForEntity: jest.fn((req: any, res: any) =>
    res.status(201).json({ success: true, message: "Entity account created" })
  ),
  getAccountByEntity: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: { id: "account-1" } })
  ),
  getAllAccounts: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: [] })
  ),
  deleteAccounts: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, message: "Accounts deleted" })
  ),
  changePassword: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, message: "Password changed" })
  ),
  updatePushToken: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, message: "Push token updated" })
  ),
  validateSession: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, valid: true })
  ),
  // Student onboarding functions
  verifyStudentEmail: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, message: "Email verified" })
  ),
  setInitialPassword: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, message: "Password set" })
  ),
  resendVerificationEmail: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, message: "Verification email sent" })
  ),
  // Trusted device functions
  getTrustedDevices: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: [] })
  ),
  revokeTrustedDevice: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, message: "Trusted device revoked" })
  ),
  revokeAllTrustedDevicesController: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, message: "All trusted devices revoked" })
  ),
  // Account deletion
  requestAccountDeletion: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, message: "Account deletion requested" })
  ),
  getDeletionRequestStatus: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: null })
  ),
  cancelDeletionRequest: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, message: "Deletion request cancelled" })
  ),
  resolveDeletionRequestHandler: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, message: "Deletion request resolved" })
  ),
  requestDataExport: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, message: "Data export requested" })
  ),
  // Onboarding functions
  completeOnboardingWizard: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, message: "Onboarding completed" })
  ),
  dismissOnboardingChecklist: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, message: "Checklist dismissed" })
  ),
  getOnboardingChecklistCounts: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: {} })
  ),
  completeChecklistItem: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, message: "Checklist item completed" })
  ),
}));

// Mock notification preference controller
jest.unstable_mockModule("../../../src/controllers/notification-preference-controller.js", () => ({
  __esModule: true,
  getNotificationPreferences: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: {} })
  ),
  updateNotificationPreferences: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, message: "Preferences updated" })
  ),
}));

// Mock middleware
jest.unstable_mockModule("../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticate: jest.fn((req: any, res: any, next: any) => {
    req.user = { id: "user-1", accountId: "account-1" };
    next();
  }),
  authenticateAccount: jest.fn((req: any, res: any, next: any) => {
    req.account = { id: "account-1" };
    next();
  }),
  requireAdmin: jest.fn((req: any, res: any, next: any) => next()),
  requireRoles: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

jest.unstable_mockModule("../../../src/middleware/rateLimiterMiddlware.js", () => ({
  __esModule: true,
  passwordResetLimiter: jest.fn((req: any, res: any, next: any) => next()),
  refreshTokenLimiter: jest.fn((req: any, res: any, next: any) => next()),
  pushTokenLimiter: jest.fn((req: any, res: any, next: any) => next()),
  dataExportLimiter: jest.fn((req: any, res: any, next: any) => next()),
}));

jest.unstable_mockModule("../../../src/middleware/validators/zod-validation.js", () => ({
  __esModule: true,
  validateZod: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

jest.unstable_mockModule("../../../src/middleware/validators/account-validation.js", () => ({
  __esModule: true,
  validateAccountRegistration: jest.fn((req: any, res: any, next: any) => next()),
  validateLogin: jest.fn((req: any, res: any, next: any) => next()),
  validateProfileUpdate: jest.fn((req: any, res: any, next: any) => next()),
  validatePasswordUpdateRequest: jest.fn((req: any, res: any, next: any) => next()),
  validatePasswordUpdate: jest.fn((req: any, res: any, next: any) => next()),
  validatePasswordResetCode: jest.fn((req: any, res: any, next: any) => next()),
  validateEmailUpdate: jest.fn((req: any, res: any, next: any) => next()),
  validateRoleAssignment: jest.fn((req: any, res: any, next: any) => next()),
  validateBulkRoleAssignment: jest.fn((req: any, res: any, next: any) => next()),
  validateEntityDeletion: jest.fn((req: any, res: any, next: any) => next()),
  validatePushToken: jest.fn((req: any, res: any, next: any) => next()),
}));

// Import mocked controllers
const accountController = (await import("../../../src/controllers/account-controller.js")) as any;
const authMiddleware = (await import("../../../src/middleware/account-auth-middleware.js")) as any;

// Import the router
const accountRouter = await import("../../../src/routes/account-routes.js");

describe("Account Routes Tests", () => {
  let app: express.Application;

  beforeEach(() => {
    jest.clearAllMocks();

    app = express();
    app.use(express.json());
    app.use("/api/v1/accounts", accountRouter.default);
  });

  describe("Public Routes", () => {
    describe("POST /api/v1/accounts/login", () => {
      it("should handle login request", async () => {
        const loginData = {
          email: "test@example.com",
          password: "password123",
        };

        const response = await request(app)
          .post("/api/v1/accounts/login")
          .send(loginData)
          .expect(200);

        expect(response.body).toEqual({
          success: true,
          message: "Login successful",
        });

        expect(accountController.loginAccount).toHaveBeenCalledTimes(1);
      });
    });

    describe("POST /api/v1/accounts/password-reset/request", () => {
      it("should handle password reset request", async () => {
        const resetData = {
          email: "test@example.com",
        };

        const response = await request(app)
          .post("/api/v1/accounts/password-reset/request")
          .send(resetData)
          .expect(200);

        expect(response.body).toEqual({
          success: true,
          message: "Reset email sent",
        });

        expect(accountController.requestPasswordReset).toHaveBeenCalledTimes(1);
      });
    });

    describe("POST /api/v1/accounts/password-reset/confirm", () => {
      it("should handle password reset confirmation", async () => {
        const confirmData = {
          token: "reset-token",
          new_password: "newpassword123",
        };

        const response = await request(app)
          .post("/api/v1/accounts/password-reset/confirm")
          .send(confirmData)
          .expect(200);

        expect(response.body).toEqual({
          success: true,
          message: "Password reset",
        });

        expect(accountController.resetPassword).toHaveBeenCalledTimes(1);
      });
    });

    describe("POST /api/v1/accounts/refresh-token", () => {
      it("should handle token refresh", async () => {
        const response = await request(app).post("/api/v1/accounts/refresh-token").expect(200);

        expect(response.body).toEqual({
          success: true,
          message: "Tokens refreshed",
        });

        expect(accountController.refreshTokens).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe("Protected Routes", () => {
    describe("POST /api/v1/accounts/register", () => {
      it("should handle account registration", async () => {
        const registerData = {
          email: "test@example.com",
          password: "password123",
          entity_type: "USER",
          entity_id: "user-1",
        };

        const response = await request(app)
          .post("/api/v1/accounts/register")
          .send(registerData)
          .expect(201);

        expect(response.body).toEqual({
          success: true,
          message: "Account created",
        });

        expect(authMiddleware.authenticateAccount).toHaveBeenCalled();
        expect(accountController.registerAccount).toHaveBeenCalledTimes(1);
      });
    });

    describe("POST /api/v1/accounts/logout", () => {
      it("should handle logout", async () => {
        const response = await request(app).post("/api/v1/accounts/logout").expect(200);

        expect(response.body).toEqual({
          success: true,
          message: "Logged out",
        });

        // Logout route does not require authentication anymore (idempotent logout)
        expect(authMiddleware.authenticateAccount).not.toHaveBeenCalled();
        expect(accountController.logoutAccount).toHaveBeenCalledTimes(1);
      });
    });

    describe("POST /api/v1/accounts/logout-all", () => {
      it("should handle logout from all devices", async () => {
        const response = await request(app).post("/api/v1/accounts/logout-all").expect(200);

        expect(response.body).toEqual({
          success: true,
          message: "Logged out from all devices",
        });

        expect(authMiddleware.authenticateAccount).toHaveBeenCalled();
        expect(accountController.logoutAllDevices).toHaveBeenCalledTimes(1);
      });
    });

    describe("GET /api/v1/accounts/profile", () => {
      it("should get account profile", async () => {
        const response = await request(app).get("/api/v1/accounts/profile").expect(200);

        expect(response.body).toEqual({
          success: true,
          data: { id: "account-1" },
        });

        expect(authMiddleware.authenticate).toHaveBeenCalled();
        expect(accountController.getAccountProfile).toHaveBeenCalledTimes(1);
      });
    });

    describe("PUT /api/v1/accounts/profile", () => {
      it("should update account profile", async () => {
        const updateData = {
          email: "updated@example.com",
        };

        const response = await request(app)
          .put("/api/v1/accounts/profile")
          .send(updateData)
          .expect(200);

        expect(response.body).toEqual({
          success: true,
          message: "Profile updated",
        });

        expect(authMiddleware.authenticate).toHaveBeenCalled();
        expect(accountController.updateAccountProfile).toHaveBeenCalledTimes(1);
      });
    });

    describe("POST /api/v1/accounts/verify-email", () => {
      it("should verify email", async () => {
        const verifyData = {
          token: "verification-token",
        };

        const response = await request(app)
          .post("/api/v1/accounts/verify-email")
          .send(verifyData)
          .expect(200);

        expect(response.body).toEqual({
          success: true,
          message: "Email verified",
        });

        expect(authMiddleware.authenticate).toHaveBeenCalled();
        expect(accountController.verifyEmail).toHaveBeenCalledTimes(1);
      });
    });

    describe("GET /api/v1/accounts/sessions", () => {
      it("should get active sessions", async () => {
        const response = await request(app).get("/api/v1/accounts/sessions").expect(200);

        expect(response.body).toEqual({
          success: true,
          data: [],
        });

        expect(authMiddleware.authenticate).toHaveBeenCalled();
        expect(accountController.getActiveSessions).toHaveBeenCalledTimes(1);
      });
    });

    describe("POST /api/v1/accounts/entity", () => {
      it("should create account for entity", async () => {
        const entityData = {
          entity_type: "USER",
          entity_id: "user-1",
          email: "entity@example.com",
          password: "password123",
        };

        const response = await request(app)
          .post("/api/v1/accounts/entity")
          .send(entityData)
          .expect(201);

        expect(response.body).toEqual({
          success: true,
          message: "Entity account created",
        });

        expect(authMiddleware.authenticate).toHaveBeenCalled();
        expect(accountController.createAccountForEntity).toHaveBeenCalledTimes(1);
      });
    });

    describe("GET /api/v1/accounts/entity/:entity_type/:entity_id", () => {
      it("should get account by entity", async () => {
        const response = await request(app).get("/api/v1/accounts/entity/USER/user-1").expect(200);

        expect(response.body).toEqual({
          success: true,
          data: { id: "account-1" },
        });

        expect(authMiddleware.authenticate).toHaveBeenCalled();
        expect(accountController.getAccountByEntity).toHaveBeenCalledTimes(1);
      });
    });

    describe("GET /api/v1/accounts/admin/accounts", () => {
      it("should get all accounts (admin)", async () => {
        const response = await request(app).get("/api/v1/accounts/admin/accounts").expect(200);

        expect(response.body).toEqual({
          success: true,
          data: [],
        });

        expect(authMiddleware.authenticate).toHaveBeenCalled();
        expect(accountController.getAllAccounts).toHaveBeenCalledTimes(1);
      });
    });

    describe("DELETE /api/v1/accounts/admin/accounts", () => {
      it("should delete accounts (admin)", async () => {
        const deleteData = {
          account_ids: ["account-1", "account-2"],
        };

        const response = await request(app)
          .delete("/api/v1/accounts/admin/accounts")
          .send(deleteData)
          .expect(200);

        expect(response.body).toEqual({
          success: true,
          message: "Accounts deleted",
        });

        expect(authMiddleware.authenticate).toHaveBeenCalled();
        expect(accountController.deleteAccounts).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe("Health Check", () => {
    describe("GET /api/v1/accounts/health", () => {
      it("should return health status", async () => {
        const response = await request(app).get("/api/v1/accounts/health").expect(200);

        expect(response.body).toMatchObject({
          success: true,
          message: "Account authentication service is healthy",
          timestamp: expect.any(String),
        });

        // Verify that controllers are not called for health check
        expect(accountController.getAccountProfile).not.toHaveBeenCalled();
      });
    });
  });

  describe("Route Parameter Validation", () => {
    it("should handle routes with parameters correctly", async () => {
      const response = await request(app)
        .get("/api/v1/accounts/entity/INSTRUCTOR/instructor-123")
        .expect(200);

      expect(accountController.getAccountByEntity).toHaveBeenCalledTimes(1);

      // Check that the route parameters are properly passed
      const call = accountController.getAccountByEntity.mock.calls[0];
      const req = call[0];
      expect(req.params.entity_type).toBe("INSTRUCTOR");
      expect(req.params.entity_id).toBe("instructor-123");
    });
  });

  describe("Middleware Integration", () => {
    it("should apply authentication middleware to protected routes", async () => {
      await request(app).get("/api/v1/accounts/profile");
      expect(authMiddleware.authenticate).toHaveBeenCalled();
    });

    it("should apply account authentication middleware to account-specific routes", async () => {
      // Use a route that actually requires authentication (not logout)
      await request(app).post("/api/v1/accounts/logout-all");
      expect(authMiddleware.authenticateAccount).toHaveBeenCalled();
    });

    it("should not apply authentication to public routes", async () => {
      jest.clearAllMocks();

      await request(app).post("/api/v1/accounts/login").send({
        email: "test@example.com",
        password: "password123",
      });

      // Health check should not require authentication
      await request(app).get("/api/v1/accounts/health");

      // Verify auth middleware wasn't called for public routes
      expect(authMiddleware.authenticate).not.toHaveBeenCalled();
      expect(authMiddleware.authenticateAccount).not.toHaveBeenCalled();
    });
  });
});
