import { jest } from "@jest/globals";
import request from "supertest";
import express from "express";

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

// Mock audit controller
jest.unstable_mockModule("../../../src/controllers/audit-controller.js", () => ({
  __esModule: true,
  getEntityAuditLogsController: jest.fn((req: any, res: any) =>
    res.status(200).json({
      success: true,
      message: "Audit logs retrieved successfully",
      data: [],
      controller: "getEntityAuditLogsController",
    })
  ),
  getAccountAuditLogsController: jest.fn((req: any, res: any) =>
    res.status(200).json({
      success: true,
      message: "Account audit logs retrieved successfully",
      data: { account_id: req.params.account_id, total: 0, logs: [] },
      controller: "getAccountAuditLogsController",
    })
  ),
  getLessonHistoryController: jest.fn((req: any, res: any) =>
    res.status(200).json({
      success: true,
      message: "Lesson history retrieved successfully",
      data: { lesson_id: req.params.lesson_id, total: 0, logs: [] },
      controller: "getLessonHistoryController",
    })
  ),
  getMyAuditLogsController: jest.fn((req: any, res: any) =>
    res.status(200).json({
      success: true,
      message: "My audit logs retrieved successfully",
      data: { total: 0, logs: [] },
      controller: "getMyAuditLogsController",
    })
  ),
}));

// Mock middleware
jest.unstable_mockModule("../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: jest.fn((req: any, res: any, next: any) => {
    req.account = { id: "account-1", email: "test@example.com" };
    next();
  }),
  authorizeAccountPermissions: jest.fn((permissions: string | string[]) => (req: any, res: any, next: any) => {
    const permArray = Array.isArray(permissions) ? permissions : [permissions];
    req.permissions = permArray;
    next();
  }),
}));

// Mock validators
jest.unstable_mockModule("../../../src/middleware/validators/audit-validators.js", () => ({
  __esModule: true,
  validateEntityAuditLogsRequest: jest.fn((req: any, res: any, next: any) => next()),
  validateAccountAuditLogsRequest: jest.fn((req: any, res: any, next: any) => next()),
  validateMyAuditLogsRequest: jest.fn((req: any, res: any, next: any) => next()),
}));

// Import mocked modules
const auditController = (await import("../../../src/controllers/audit-controller.js")) as any;
const authMiddleware = (await import("../../../src/middleware/account-auth-middleware.js")) as any;
const validators = (await import("../../../src/middleware/validators/audit-validators.js")) as any;

// Import the router
const auditRoutes = await import("../../../src/routes/audit-routes.js");

describe("Audit Routes Integration Tests", () => {
  let app: express.Application;

  beforeEach(() => {
    jest.clearAllMocks();

    app = express();
    app.use(express.json());
    app.use("/api/v1/audit", auditRoutes.default);
  });

  describe("Route Structure and Controller Mapping", () => {
    describe("GET /api/v1/audit/entity/:entity/:entity_id", () => {
      it("should route to getEntityAuditLogsController", async () => {
        const response = await request(app)
          .get("/api/v1/audit/entity/Student/student-123")
          .expect(200);

        expect(response.body.controller).toBe("getEntityAuditLogsController");
        expect(auditController.getEntityAuditLogsController).toHaveBeenCalledTimes(1);
      });

      it("should pass entity and entity_id params correctly", async () => {
        await request(app).get("/api/v1/audit/entity/Lesson/lesson-456").expect(200);

        const call = auditController.getEntityAuditLogsController.mock.calls[0];
        const req = call[0];
        expect(req.params.entity).toBe("Lesson");
        expect(req.params.entity_id).toBe("lesson-456");
      });

      it("should handle various entity types", async () => {
        const entities = ["Student", "Instructor", "Invoice", "LessonAttendance"];

        for (const entity of entities) {
          jest.clearAllMocks();
          await request(app).get(`/api/v1/audit/entity/${entity}/id-123`).expect(200);

          const call = auditController.getEntityAuditLogsController.mock.calls[0];
          expect(call[0].params.entity).toBe(entity);
        }
      });

      it("should pass limit query parameter", async () => {
        await request(app).get("/api/v1/audit/entity/Student/student-123?limit=50").expect(200);

        const call = auditController.getEntityAuditLogsController.mock.calls[0];
        expect(call[0].query.limit).toBe("50");
      });
    });

    describe("GET /api/v1/audit/account/:account_id", () => {
      it("should route to getAccountAuditLogsController", async () => {
        const response = await request(app).get("/api/v1/audit/account/account-123").expect(200);

        expect(response.body.controller).toBe("getAccountAuditLogsController");
        expect(auditController.getAccountAuditLogsController).toHaveBeenCalledTimes(1);
      });

      it("should pass account_id param correctly", async () => {
        await request(app).get("/api/v1/audit/account/acc-789").expect(200);

        const call = auditController.getAccountAuditLogsController.mock.calls[0];
        expect(call[0].params.account_id).toBe("acc-789");
      });

      it("should pass limit query parameter", async () => {
        await request(app).get("/api/v1/audit/account/account-123?limit=100").expect(200);

        const call = auditController.getAccountAuditLogsController.mock.calls[0];
        expect(call[0].query.limit).toBe("100");
      });
    });

    describe("GET /api/v1/audit/lesson/:lesson_id/history", () => {
      it("should route to getLessonHistoryController", async () => {
        const response = await request(app)
          .get("/api/v1/audit/lesson/lesson-123/history")
          .expect(200);

        expect(response.body.controller).toBe("getLessonHistoryController");
        expect(auditController.getLessonHistoryController).toHaveBeenCalledTimes(1);
      });

      it("should pass lesson_id param correctly", async () => {
        await request(app).get("/api/v1/audit/lesson/lesson-456/history").expect(200);

        const call = auditController.getLessonHistoryController.mock.calls[0];
        expect(call[0].params.lesson_id).toBe("lesson-456");
      });

      it("should pass limit query parameter", async () => {
        await request(app).get("/api/v1/audit/lesson/lesson-123/history?limit=200").expect(200);

        const call = auditController.getLessonHistoryController.mock.calls[0];
        expect(call[0].query.limit).toBe("200");
      });
    });
  });

  describe("Middleware Application", () => {
    it("should apply authentication middleware to all routes", async () => {
      jest.clearAllMocks();

      await request(app).get("/api/v1/audit/entity/Student/student-1");
      await request(app).get("/api/v1/audit/account/account-1");
      await request(app).get("/api/v1/audit/lesson/lesson-1/history");

      expect(authMiddleware.authenticateAccount).toHaveBeenCalledTimes(3);
    });

    it("should apply authorization middleware with READ_AUDIT_LOGS permission", async () => {
      await request(app).get("/api/v1/audit/entity/Student/student-1");

      // The permissions are set by the middleware on the request object
      const call = auditController.getEntityAuditLogsController.mock.calls[0];
      expect(call[0].permissions).toEqual(["READ_AUDIT_LOGS"]);
    });

    it("should apply validators to entity audit logs route", async () => {
      jest.clearAllMocks();

      await request(app).get("/api/v1/audit/entity/Student/student-1");

      expect(validators.validateEntityAuditLogsRequest).toHaveBeenCalledTimes(1);
    });

    it("should apply validators to account audit logs route", async () => {
      jest.clearAllMocks();

      await request(app).get("/api/v1/audit/account/account-1");

      expect(validators.validateAccountAuditLogsRequest).toHaveBeenCalledTimes(1);
    });
  });

  describe("HTTP Methods", () => {
    it("should only accept GET requests for entity audit logs", async () => {
      await request(app).get("/api/v1/audit/entity/Student/student-1").expect(200);
      await request(app).post("/api/v1/audit/entity/Student/student-1").expect(404);
      await request(app).put("/api/v1/audit/entity/Student/student-1").expect(404);
      await request(app).delete("/api/v1/audit/entity/Student/student-1").expect(404);
    });

    it("should only accept GET requests for account audit logs", async () => {
      await request(app).get("/api/v1/audit/account/account-1").expect(200);
      await request(app).post("/api/v1/audit/account/account-1").expect(404);
      await request(app).put("/api/v1/audit/account/account-1").expect(404);
      await request(app).delete("/api/v1/audit/account/account-1").expect(404);
    });

    it("should only accept GET requests for lesson history", async () => {
      await request(app).get("/api/v1/audit/lesson/lesson-1/history").expect(200);
      await request(app).post("/api/v1/audit/lesson/lesson-1/history").expect(404);
      await request(app).put("/api/v1/audit/lesson/lesson-1/history").expect(404);
      await request(app).delete("/api/v1/audit/lesson/lesson-1/history").expect(404);
    });
  });

  describe("Response Structure", () => {
    it("should return proper structure for entity audit logs", async () => {
      const response = await request(app)
        .get("/api/v1/audit/entity/Student/student-123")
        .expect(200);

      expect(response.body).toHaveProperty("success", true);
      expect(response.body).toHaveProperty("message");
      expect(response.body).toHaveProperty("data");
    });

    it("should return proper structure for account audit logs", async () => {
      const response = await request(app).get("/api/v1/audit/account/account-123").expect(200);

      expect(response.body).toHaveProperty("success", true);
      expect(response.body).toHaveProperty("message");
      expect(response.body.data).toHaveProperty("account_id", "account-123");
      expect(response.body.data).toHaveProperty("total");
      expect(response.body.data).toHaveProperty("logs");
    });

    it("should return proper structure for lesson history", async () => {
      const response = await request(app)
        .get("/api/v1/audit/lesson/lesson-123/history")
        .expect(200);

      expect(response.body).toHaveProperty("success", true);
      expect(response.body).toHaveProperty("message");
      expect(response.body.data).toHaveProperty("lesson_id", "lesson-123");
      expect(response.body.data).toHaveProperty("total");
      expect(response.body.data).toHaveProperty("logs");
    });
  });

  describe("Request Data Flow", () => {
    it("should pass authenticated account to controllers", async () => {
      await request(app).get("/api/v1/audit/entity/Student/student-1");

      const call = auditController.getEntityAuditLogsController.mock.calls[0];
      expect(call[0].account).toEqual({ id: "account-1", email: "test@example.com" });
    });

    it("should pass permission information to controllers", async () => {
      await request(app).get("/api/v1/audit/account/account-1");

      const call = auditController.getAccountAuditLogsController.mock.calls[0];
      expect(call[0].permissions).toEqual(["READ_AUDIT_LOGS"]);
    });
  });
});
