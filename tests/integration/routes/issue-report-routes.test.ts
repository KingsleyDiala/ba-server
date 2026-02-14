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

// Mock issue report controller
jest.unstable_mockModule("../../../src/controllers/issue-report-controller.js", () => ({
  __esModule: true,
  createIssueReport: jest.fn((req: any, res: any) =>
    res.status(201).json({
      success: true,
      data: {
        id: "report-1",
        title: req.body.title,
        description: req.body.description,
        category: req.body.category,
        status: "OPEN",
      },
      controller: "createIssueReport",
    })
  ),
  getIssueReports: jest.fn((req: any, res: any) =>
    res.status(200).json({
      success: true,
      data: [
        { id: "report-1", title: "Bug Report", status: "OPEN" },
        { id: "report-2", title: "Feature Request", status: "IN_PROGRESS" },
      ],
      pagination: { page: 1, limit: 10, total: 2 },
      controller: "getIssueReports",
    })
  ),
  getIssueReport: jest.fn((req: any, res: any) =>
    res.status(200).json({
      success: true,
      data: {
        id: req.params.id,
        title: "Bug Report",
        description: "Detailed description",
        category: "BUG",
        status: "OPEN",
      },
      controller: "getIssueReport",
    })
  ),
  deleteIssueReport: jest.fn((req: any, res: any) =>
    res.status(200).json({
      success: true,
      message: "Issue report deleted successfully",
      controller: "deleteIssueReport",
    })
  ),
}));

// Mock authentication middleware
jest.unstable_mockModule("../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: jest.fn((req: any, res: any, next: any) => {
    req.account = { id: "account-1" };
    req.user = { id: "account-1", email: "test@example.com" };
    next();
  }),
}));

// Import mocked modules
const issueReportController = (await import(
  "../../../src/controllers/issue-report-controller.js"
)) as any;
const authMiddleware = (await import(
  "../../../src/middleware/account-auth-middleware.js"
)) as any;

// Import router
const issueReportRouter = await import("../../../src/routes/issue-report-routes.js");

describe("Issue Report Routes Tests", () => {
  let app: express.Application;

  beforeEach(() => {
    jest.clearAllMocks();

    app = express();
    app.use(express.json());
    app.use("/api/issue-reports", issueReportRouter.default);
  });

  describe("Route Structure", () => {
    describe("POST /api/issue-reports", () => {
      it("should route to createIssueReport controller", async () => {
        const reportData = {
          title: "Bug in login",
          description: "Cannot login with valid credentials",
          category: "BUG",
          priority: "HIGH",
          device_info: { platform: "web", browser: "Chrome" },
        };

        const response = await request(app)
          .post("/api/issue-reports")
          .send(reportData)
          .expect(201);

        expect(response.body.controller).toBe("createIssueReport");
        expect(issueReportController.createIssueReport).toHaveBeenCalledTimes(1);
      });

      it("should pass request body to controller", async () => {
        const reportData = {
          title: "Feature Request",
          description: "Add dark mode",
          category: "FEATURE",
        };

        await request(app).post("/api/issue-reports").send(reportData).expect(201);

        const call = issueReportController.createIssueReport.mock.calls[0];
        expect(call[0].body.title).toBe("Feature Request");
        expect(call[0].body.category).toBe("FEATURE");
      });

      it("should require authentication", async () => {
        jest.clearAllMocks();
        await request(app).post("/api/issue-reports").send({});

        expect(authMiddleware.authenticateAccount).toHaveBeenCalledTimes(1);
      });
    });

    describe("GET /api/issue-reports", () => {
      it("should route to getIssueReports controller", async () => {
        const response = await request(app).get("/api/issue-reports").expect(200);

        expect(response.body.controller).toBe("getIssueReports");
        expect(issueReportController.getIssueReports).toHaveBeenCalledTimes(1);
      });

      it("should support pagination query parameters", async () => {
        await request(app)
          .get("/api/issue-reports")
          .query({ page: 2, limit: 20 })
          .expect(200);

        const call = issueReportController.getIssueReports.mock.calls[0];
        expect(call[0].query.page).toBe("2");
        expect(call[0].query.limit).toBe("20");
      });

      it("should return list of reports with pagination", async () => {
        const response = await request(app).get("/api/issue-reports").expect(200);

        expect(response.body.success).toBe(true);
        expect(Array.isArray(response.body.data)).toBe(true);
        expect(response.body.pagination).toBeDefined();
      });
    });

    describe("GET /api/issue-reports/:id", () => {
      it("should route to getIssueReport controller", async () => {
        const response = await request(app)
          .get("/api/issue-reports/report-123")
          .expect(200);

        expect(response.body.controller).toBe("getIssueReport");
        expect(issueReportController.getIssueReport).toHaveBeenCalledTimes(1);
      });

      it("should pass report ID to controller", async () => {
        await request(app).get("/api/issue-reports/report-456").expect(200);

        const call = issueReportController.getIssueReport.mock.calls[0];
        expect(call[0].params.id).toBe("report-456");
      });

      it("should return single report details", async () => {
        const response = await request(app)
          .get("/api/issue-reports/report-1")
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.data.id).toBe("report-1");
        expect(response.body.data).toHaveProperty("title");
        expect(response.body.data).toHaveProperty("description");
      });
    });

    describe("DELETE /api/issue-reports/:id", () => {
      it("should route to deleteIssueReport controller", async () => {
        const response = await request(app)
          .delete("/api/issue-reports/report-123")
          .expect(200);

        expect(response.body.controller).toBe("deleteIssueReport");
        expect(issueReportController.deleteIssueReport).toHaveBeenCalledTimes(1);
      });

      it("should pass report ID to controller", async () => {
        await request(app).delete("/api/issue-reports/report-789").expect(200);

        const call = issueReportController.deleteIssueReport.mock.calls[0];
        expect(call[0].params.id).toBe("report-789");
      });

      it("should return success message on deletion", async () => {
        const response = await request(app)
          .delete("/api/issue-reports/report-1")
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.message).toBe("Issue report deleted successfully");
      });
    });
  });

  describe("Middleware Application", () => {
    it("should apply authentication to all routes", async () => {
      jest.clearAllMocks();

      await request(app).post("/api/issue-reports").send({});
      await request(app).get("/api/issue-reports");
      await request(app).get("/api/issue-reports/report-1");
      await request(app).delete("/api/issue-reports/report-1");

      expect(authMiddleware.authenticateAccount).toHaveBeenCalledTimes(4);
    });

    it("should pass authenticated account to controllers", async () => {
      await request(app).post("/api/issue-reports").send({ title: "Test" });

      const call = issueReportController.createIssueReport.mock.calls[0];
      expect(call[0].account).toEqual({ id: "account-1" });
    });
  });

  describe("HTTP Methods", () => {
    it("should accept POST for creating reports", async () => {
      await request(app).post("/api/issue-reports").send({}).expect(201);
    });

    it("should accept GET for listing reports", async () => {
      await request(app).get("/api/issue-reports").expect(200);
    });

    it("should accept GET for single report", async () => {
      await request(app).get("/api/issue-reports/report-1").expect(200);
    });

    it("should accept DELETE for removing reports", async () => {
      await request(app).delete("/api/issue-reports/report-1").expect(200);
    });

    it("should reject PUT for base route", async () => {
      await request(app).put("/api/issue-reports").send({}).expect(404);
    });

    it("should reject PATCH for base route", async () => {
      await request(app).patch("/api/issue-reports").send({}).expect(404);
    });
  });

  describe("Request Data Flow", () => {
    it("should pass device_info in request body", async () => {
      const reportData = {
        title: "Mobile Bug",
        device_info: {
          platform: "ios",
          os_version: "17.0",
          app_version: "1.2.3",
        },
      };

      await request(app).post("/api/issue-reports").send(reportData).expect(201);

      const call = issueReportController.createIssueReport.mock.calls[0];
      expect(call[0].body.device_info).toEqual(reportData.device_info);
    });

    it("should pass user_context in request body", async () => {
      const reportData = {
        title: "Context Bug",
        user_context: {
          current_page: "/dashboard",
          last_action: "clicked button",
        },
      };

      await request(app).post("/api/issue-reports").send(reportData).expect(201);

      const call = issueReportController.createIssueReport.mock.calls[0];
      expect(call[0].body.user_context).toEqual(reportData.user_context);
    });
  });
});
