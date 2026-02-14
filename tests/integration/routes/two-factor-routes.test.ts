import { jest } from "@jest/globals";
import request from "supertest";
import express from "express";

// Mock express-rate-limit
jest.unstable_mockModule("express-rate-limit", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock rate limiters
jest.unstable_mockModule("../../../src/middleware/rateLimiterMiddlware.js", () => ({
  __esModule: true,
  twoFactorVerifyLimiter: jest.fn((req: any, res: any, next: any) => next()),
  twoFactorEmailLimiter: jest.fn((req: any, res: any, next: any) => next()),
}));

// Mock two-factor controller
jest.unstable_mockModule("../../../src/controllers/two-factor-controller.js", () => ({
  __esModule: true,
  initSetup: jest.fn((req: any, res: any) =>
    res.status(200).json({
      success: true,
      data: {
        qrCode: "data:image/png;base64,xxx",
        secret: "JBSWY3DPEHPK3PXP",
        backupCodes: ["ABC123", "DEF456"],
      },
      controller: "initSetup",
    })
  ),
  verifySetup: jest.fn((req: any, res: any) =>
    res.status(200).json({
      success: true,
      message: "2FA setup complete",
      controller: "verifySetup",
    })
  ),
  verifyCode: jest.fn((req: any, res: any) =>
    res.status(200).json({
      success: true,
      message: "2FA verification successful",
      data: {
        accessToken: "new-access-token",
        refreshToken: "new-refresh-token",
      },
      controller: "verifyCode",
    })
  ),
  verifyBackup: jest.fn((req: any, res: any) =>
    res.status(200).json({
      success: true,
      message: "Backup code verified",
      data: {
        accessToken: "new-access-token",
        refreshToken: "new-refresh-token",
      },
      controller: "verifyBackup",
    })
  ),
  sendEmailCode: jest.fn((req: any, res: any) =>
    res.status(200).json({
      success: true,
      message: "Email code sent",
      controller: "sendEmailCode",
    })
  ),
  verifyEmailCode: jest.fn((req: any, res: any) =>
    res.status(200).json({
      success: true,
      message: "Email code verified",
      controller: "verifyEmailCode",
    })
  ),
  regenerateCodes: jest.fn((req: any, res: any) =>
    res.status(200).json({
      success: true,
      data: { backupCodes: ["NEW123", "NEW456"] },
      controller: "regenerateCodes",
    })
  ),
  disable: jest.fn((req: any, res: any) =>
    res.status(200).json({
      success: true,
      message: "2FA disabled",
      controller: "disable",
    })
  ),
  getStatus: jest.fn((req: any, res: any) =>
    res.status(200).json({
      success: true,
      data: {
        enabled: true,
        method: "TOTP",
        backupCodesRemaining: 5,
      },
      controller: "getStatus",
    })
  ),
}));

// Mock authentication middleware
jest.unstable_mockModule("../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: jest.fn((req: any, res: any, next: any) => {
    req.account = { id: "account-123", email: "user@example.com" };
    req.session = { id: "session-123" };
    next();
  }),
  authenticatePartialToken: jest.fn((req: any, res: any, next: any) => {
    req.account = { id: "account-456", email: "partial@example.com" };
    req.partialToken = true;
    next();
  }),
}));

// Mock validation middleware
jest.unstable_mockModule("../../../src/middleware/validators/two-factor-validation.js", () => ({
  __esModule: true,
  validateTotpCode: jest.fn((req: any, res: any, next: any) => next()),
  validateBackupCode: jest.fn((req: any, res: any, next: any) => next()),
  validateDisableTwoFactor: jest.fn((req: any, res: any, next: any) => next()),
}));

// Import mocked modules
const twoFactorController = (await import(
  "../../../src/controllers/two-factor-controller.js"
)) as any;
const authMiddleware = (await import("../../../src/middleware/account-auth-middleware.js")) as any;
const validators = (await import(
  "../../../src/middleware/validators/two-factor-validation.js"
)) as any;
const rateLimiters = (await import("../../../src/middleware/rateLimiterMiddlware.js")) as any;

// Import the router
const twoFactorRouter = await import("../../../src/routes/two-factor-routes.js");

describe("Two-Factor Routes Structure Tests", () => {
  let app: express.Application;

  beforeEach(() => {
    jest.clearAllMocks();

    app = express();
    app.use(express.json());
    app.use("/api/v1/2fa", twoFactorRouter.default);
  });

  describe("Setup Routes (Full Authentication)", () => {
    it("should route POST /api/v1/2fa/setup/init to initSetup controller", async () => {
      const response = await request(app).post("/api/v1/2fa/setup/init").expect(200);

      expect(response.body.controller).toBe("initSetup");
      expect(twoFactorController.initSetup).toHaveBeenCalledTimes(1);
    });

    it("should apply authenticateAccount middleware to setup/init", async () => {
      await request(app).post("/api/v1/2fa/setup/init");

      expect(authMiddleware.authenticateAccount).toHaveBeenCalledTimes(1);
    });

    it("should route POST /api/v1/2fa/setup/verify to verifySetup controller", async () => {
      const response = await request(app)
        .post("/api/v1/2fa/setup/verify")
        .send({ code: "123456" })
        .expect(200);

      expect(response.body.controller).toBe("verifySetup");
      expect(twoFactorController.verifySetup).toHaveBeenCalledTimes(1);
    });

    it("should apply validateTotpCode middleware to setup/verify", async () => {
      await request(app).post("/api/v1/2fa/setup/verify").send({ code: "123456" });

      expect(validators.validateTotpCode).toHaveBeenCalledTimes(1);
    });
  });

  describe("Verification Routes (Partial Token Authentication)", () => {
    it("should route POST /api/v1/2fa/verify to verifyCode controller", async () => {
      const response = await request(app)
        .post("/api/v1/2fa/verify")
        .send({ code: "123456" })
        .expect(200);

      expect(response.body.controller).toBe("verifyCode");
      expect(twoFactorController.verifyCode).toHaveBeenCalledTimes(1);
    });

    it("should apply authenticatePartialToken middleware to verify", async () => {
      await request(app).post("/api/v1/2fa/verify").send({ code: "123456" });

      expect(authMiddleware.authenticatePartialToken).toHaveBeenCalledTimes(1);
    });

    it("should apply rate limiter to verify", async () => {
      await request(app).post("/api/v1/2fa/verify").send({ code: "123456" });

      expect(rateLimiters.twoFactorVerifyLimiter).toHaveBeenCalledTimes(1);
    });

    it("should apply validateTotpCode middleware to verify", async () => {
      await request(app).post("/api/v1/2fa/verify").send({ code: "123456" });

      expect(validators.validateTotpCode).toHaveBeenCalledTimes(1);
    });

    it("should route POST /api/v1/2fa/backup/verify to verifyBackup controller", async () => {
      const response = await request(app)
        .post("/api/v1/2fa/backup/verify")
        .send({ code: "ABCD1234" })
        .expect(200);

      expect(response.body.controller).toBe("verifyBackup");
      expect(twoFactorController.verifyBackup).toHaveBeenCalledTimes(1);
    });

    it("should apply validateBackupCode middleware to backup/verify", async () => {
      await request(app).post("/api/v1/2fa/backup/verify").send({ code: "ABCD1234" });

      expect(validators.validateBackupCode).toHaveBeenCalledTimes(1);
    });
  });

  describe("Email 2FA Routes", () => {
    it("should route POST /api/v1/2fa/email/send to sendEmailCode controller", async () => {
      const response = await request(app).post("/api/v1/2fa/email/send").expect(200);

      expect(response.body.controller).toBe("sendEmailCode");
      expect(twoFactorController.sendEmailCode).toHaveBeenCalledTimes(1);
    });

    it("should apply email rate limiter to email/send", async () => {
      await request(app).post("/api/v1/2fa/email/send");

      expect(rateLimiters.twoFactorEmailLimiter).toHaveBeenCalledTimes(1);
    });

    it("should apply authenticatePartialToken to email/send", async () => {
      await request(app).post("/api/v1/2fa/email/send");

      expect(authMiddleware.authenticatePartialToken).toHaveBeenCalledTimes(1);
    });

    it("should route POST /api/v1/2fa/email/verify to verifyEmailCode controller", async () => {
      const response = await request(app)
        .post("/api/v1/2fa/email/verify")
        .send({ code: "123456" })
        .expect(200);

      expect(response.body.controller).toBe("verifyEmailCode");
      expect(twoFactorController.verifyEmailCode).toHaveBeenCalledTimes(1);
    });

    it("should apply verify rate limiter to email/verify", async () => {
      await request(app).post("/api/v1/2fa/email/verify").send({ code: "123456" });

      expect(rateLimiters.twoFactorVerifyLimiter).toHaveBeenCalledTimes(1);
    });

    it("should apply validateTotpCode to email/verify (same 6-digit format)", async () => {
      await request(app).post("/api/v1/2fa/email/verify").send({ code: "123456" });

      expect(validators.validateTotpCode).toHaveBeenCalledTimes(1);
    });
  });

  describe("Management Routes (Full Authentication)", () => {
    it("should route POST /api/v1/2fa/backup/regenerate to regenerateCodes controller", async () => {
      const response = await request(app)
        .post("/api/v1/2fa/backup/regenerate")
        .send({ code: "123456" })
        .expect(200);

      expect(response.body.controller).toBe("regenerateCodes");
      expect(twoFactorController.regenerateCodes).toHaveBeenCalledTimes(1);
    });

    it("should apply authenticateAccount to backup/regenerate", async () => {
      await request(app).post("/api/v1/2fa/backup/regenerate").send({ code: "123456" });

      expect(authMiddleware.authenticateAccount).toHaveBeenCalledTimes(1);
    });

    it("should apply validateTotpCode to backup/regenerate", async () => {
      await request(app).post("/api/v1/2fa/backup/regenerate").send({ code: "123456" });

      expect(validators.validateTotpCode).toHaveBeenCalledTimes(1);
    });

    it("should route POST /api/v1/2fa/disable to disable controller", async () => {
      const response = await request(app)
        .post("/api/v1/2fa/disable")
        .send({ password: "MyPassword123!", code: "123456" })
        .expect(200);

      expect(response.body.controller).toBe("disable");
      expect(twoFactorController.disable).toHaveBeenCalledTimes(1);
    });

    it("should apply authenticateAccount to disable", async () => {
      await request(app)
        .post("/api/v1/2fa/disable")
        .send({ password: "MyPassword123!", code: "123456" });

      expect(authMiddleware.authenticateAccount).toHaveBeenCalledTimes(1);
    });

    it("should apply validateDisableTwoFactor to disable", async () => {
      await request(app)
        .post("/api/v1/2fa/disable")
        .send({ password: "MyPassword123!", code: "123456" });

      expect(validators.validateDisableTwoFactor).toHaveBeenCalledTimes(1);
    });

    it("should route GET /api/v1/2fa/status to getStatus controller", async () => {
      const response = await request(app).get("/api/v1/2fa/status").expect(200);

      expect(response.body.controller).toBe("getStatus");
      expect(twoFactorController.getStatus).toHaveBeenCalledTimes(1);
    });

    it("should apply authenticateAccount to status", async () => {
      await request(app).get("/api/v1/2fa/status");

      expect(authMiddleware.authenticateAccount).toHaveBeenCalledTimes(1);
    });
  });

  describe("Request Data Flow", () => {
    it("should pass account from full auth to setup controllers", async () => {
      await request(app).post("/api/v1/2fa/setup/init");

      const call = twoFactorController.initSetup.mock.calls[0];
      const req = call[0];

      expect(req.account).toEqual({ id: "account-123", email: "user@example.com" });
      expect(req.session).toEqual({ id: "session-123" });
    });

    it("should pass partial token account to verify controllers", async () => {
      await request(app).post("/api/v1/2fa/verify").send({ code: "123456" });

      const call = twoFactorController.verifyCode.mock.calls[0];
      const req = call[0];

      expect(req.account).toEqual({ id: "account-456", email: "partial@example.com" });
      expect(req.partialToken).toBe(true);
    });

    it("should pass request body to disable controller", async () => {
      const disableData = {
        password: "MySecurePassword123!",
        code: "123456",
      };

      await request(app).post("/api/v1/2fa/disable").send(disableData);

      const call = twoFactorController.disable.mock.calls[0];
      const req = call[0];

      expect(req.body).toEqual(disableData);
    });
  });

  describe("HTTP Methods", () => {
    it("should only accept POST for setup/init", async () => {
      await request(app).get("/api/v1/2fa/setup/init").expect(404);
      await request(app).put("/api/v1/2fa/setup/init").expect(404);
      await request(app).delete("/api/v1/2fa/setup/init").expect(404);
      await request(app).post("/api/v1/2fa/setup/init").expect(200);
    });

    it("should only accept POST for verify", async () => {
      await request(app).get("/api/v1/2fa/verify").expect(404);
      await request(app).post("/api/v1/2fa/verify").send({ code: "123456" }).expect(200);
    });

    it("should only accept GET for status", async () => {
      await request(app).post("/api/v1/2fa/status").expect(404);
      await request(app).put("/api/v1/2fa/status").expect(404);
      await request(app).get("/api/v1/2fa/status").expect(200);
    });
  });

  describe("Response Data", () => {
    it("should return QR code and backup codes from initSetup", async () => {
      const response = await request(app).post("/api/v1/2fa/setup/init").expect(200);

      expect(response.body.data.qrCode).toBeDefined();
      expect(response.body.data.secret).toBeDefined();
      expect(response.body.data.backupCodes).toBeInstanceOf(Array);
    });

    it("should return tokens after successful verification", async () => {
      const response = await request(app)
        .post("/api/v1/2fa/verify")
        .send({ code: "123456" })
        .expect(200);

      expect(response.body.data.accessToken).toBeDefined();
      expect(response.body.data.refreshToken).toBeDefined();
    });

    it("should return 2FA status information", async () => {
      const response = await request(app).get("/api/v1/2fa/status").expect(200);

      expect(response.body.data.enabled).toBeDefined();
      expect(response.body.data.method).toBeDefined();
      expect(response.body.data.backupCodesRemaining).toBeDefined();
    });

    it("should return new backup codes after regeneration", async () => {
      const response = await request(app)
        .post("/api/v1/2fa/backup/regenerate")
        .send({ code: "123456" })
        .expect(200);

      expect(response.body.data.backupCodes).toBeInstanceOf(Array);
    });
  });

  describe("Middleware Order Verification", () => {
    it("should apply rate limiter before authentication for verify", async () => {
      jest.clearAllMocks();
      let callOrder: string[] = [];

      (rateLimiters.twoFactorVerifyLimiter as jest.MockedFunction<any>).mockImplementation(
        (req: any, res: any, next: any) => {
          callOrder.push("rateLimiter");
          next();
        }
      );

      (authMiddleware.authenticatePartialToken as jest.MockedFunction<any>).mockImplementation(
        (req: any, res: any, next: any) => {
          callOrder.push("auth");
          req.account = { id: "test" };
          next();
        }
      );

      (validators.validateTotpCode as jest.MockedFunction<any>).mockImplementation(
        (req: any, res: any, next: any) => {
          callOrder.push("validator");
          next();
        }
      );

      await request(app).post("/api/v1/2fa/verify").send({ code: "123456" });

      expect(callOrder).toEqual(["rateLimiter", "auth", "validator"]);
    });
  });
});
