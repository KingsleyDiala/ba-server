import { jest } from "@jest/globals";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock issue report service
jest.unstable_mockModule("../../../src/services/db/fahrschule/issueReportService.js", () => ({
  __esModule: true,
  createIssueReportService: jest.fn(),
  getIssueReportByIdService: jest.fn(),
  getAccountIssueReportsService: jest.fn(),
  getRecentReportCountService: jest.fn(),
  updateIssueReportStatusByJiraKeyService: jest.fn(),
  deleteIssueReportService: jest.fn(),
}));

// Mock logger
jest.unstable_mockModule("../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    debug: jest.fn(),
    error: jest.fn(),
  },
}));

// Mock appError
jest.unstable_mockModule("../../../src/middleware/appError.js", () => {
  class BadRequestError extends Error {
    statusCode: number;
    constructor(message: string) {
      super(message);
      this.name = "BadRequestError";
      this.statusCode = 400;
    }
  }
  class NotFoundError extends Error {
    statusCode: number;
    constructor(message: string) {
      super(message);
      this.name = "NotFoundError";
      this.statusCode = 404;
    }
  }
  return {
    __esModule: true,
    BadRequestError,
    NotFoundError,
  };
});

// Mock translation helper
jest.unstable_mockModule("../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn(() => "en"),
  createTranslationHelpers: jest.fn(() => ({
    tError: (key: string) => `Error: ${key}`,
    tSuccess: (key: string) => `Success: ${key}`,
  })),
}));

// Import mocked services
const issueReportService = (await import(
  "../../../src/services/db/fahrschule/issueReportService.js"
)) as any;

// Import controller functions
const {
  createIssueReport,
  getIssueReport,
  getIssueReports,
  deleteIssueReport,
  handleJiraWebhook,
} = await import("../../../src/controllers/issue-report-controller.js");

describe("Issue Report Controller Tests", () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  const mockDeviceInfo = {
    platform: "ios",
    version: "17.0",
    model: "iPhone 15",
    manufacturer: "Apple",
  };

  beforeEach(() => {
    jest.clearAllMocks();

    // Reset environment
    delete process.env.JIRA_WEBHOOK_SECRET;

    mockReq = {
      body: {},
      params: {},
      query: {},
      headers: {
        "accept-language": "en",
      },
      user: {
        id: "account-1",
        email: "user@example.com",
        entity_type: "student",
        entity_id: "student-1",
      },
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    mockNext = jest.fn();
  });

  describe("createIssueReport", () => {
    const validReportData = {
      title: "App crashes on login",
      description: "The app crashes when I try to login with my credentials",
      category: "BUG",
      priority: "HIGH",
      device_info: mockDeviceInfo,
    };

    it("should create issue report successfully", async () => {
      mockReq.body = validReportData;
      issueReportService.getRecentReportCountService.mockResolvedValue(0);
      issueReportService.createIssueReportService.mockResolvedValue({
        report: { id: "report-1", created_at: new Date() },
        jira_ticket_key: "BABM-123",
      });

      await createIssueReport(mockReq, mockRes, mockNext);

      expect(issueReportService.getRecentReportCountService).toHaveBeenCalledWith("account-1", 60);
      expect(issueReportService.createIssueReportService).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "App crashes on login",
          description: "The app crashes when I try to login with my credentials",
          category: "BUG",
          priority: "HIGH",
          device_info: mockDeviceInfo,
          account_id: "account-1",
        })
      );
      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Success: issueReport.created",
        data: {
          id: "report-1",
          jira_ticket_key: "BABM-123",
          created_at: expect.any(Date),
        },
      });
    });

    it("should throw error when user is not authenticated", async () => {
      mockReq.user = undefined;
      mockReq.body = validReportData;

      await expect(createIssueReport(mockReq, mockRes, mockNext)).rejects.toThrow(
        "Error: issueReport.accountRequired"
      );
    });

    it("should throw error when rate limit exceeded", async () => {
      mockReq.body = validReportData;
      issueReportService.getRecentReportCountService.mockResolvedValue(5);

      await expect(createIssueReport(mockReq, mockRes, mockNext)).rejects.toThrow(
        "Error: issueReport.rateLimitExceeded"
      );
    });

    it("should throw error when title is missing", async () => {
      mockReq.body = { ...validReportData, title: "" };
      issueReportService.getRecentReportCountService.mockResolvedValue(0);

      await expect(createIssueReport(mockReq, mockRes, mockNext)).rejects.toThrow(
        "Error: issueReport.titleRequired"
      );
    });

    it("should throw error when title is too long", async () => {
      mockReq.body = { ...validReportData, title: "a".repeat(201) };
      issueReportService.getRecentReportCountService.mockResolvedValue(0);

      await expect(createIssueReport(mockReq, mockRes, mockNext)).rejects.toThrow(
        "Error: issueReport.titleTooLong"
      );
    });

    it("should throw error when description is missing", async () => {
      mockReq.body = { ...validReportData, description: "" };
      issueReportService.getRecentReportCountService.mockResolvedValue(0);

      await expect(createIssueReport(mockReq, mockRes, mockNext)).rejects.toThrow(
        "Error: issueReport.descriptionRequired"
      );
    });

    it("should throw error when category is invalid", async () => {
      mockReq.body = { ...validReportData, category: "INVALID" };
      issueReportService.getRecentReportCountService.mockResolvedValue(0);

      await expect(createIssueReport(mockReq, mockRes, mockNext)).rejects.toThrow(
        "Error: issueReport.invalidCategory"
      );
    });

    it("should throw error when priority is invalid", async () => {
      mockReq.body = { ...validReportData, priority: "CRITICAL" };
      issueReportService.getRecentReportCountService.mockResolvedValue(0);

      await expect(createIssueReport(mockReq, mockRes, mockNext)).rejects.toThrow(
        "Error: issueReport.invalidPriority"
      );
    });

    it("should throw error when device_info is missing", async () => {
      mockReq.body = { ...validReportData, device_info: undefined };
      issueReportService.getRecentReportCountService.mockResolvedValue(0);

      await expect(createIssueReport(mockReq, mockRes, mockNext)).rejects.toThrow(
        "Error: issueReport.deviceInfoRequired"
      );
    });

    it("should handle screenshots correctly", async () => {
      mockReq.body = {
        ...validReportData,
        screenshots: [
          { base64: "data:image/png;base64,...", filename: "screenshot1.png" },
          { base64: "data:image/png;base64,...", filename: "screenshot2.png" },
        ],
      };
      issueReportService.getRecentReportCountService.mockResolvedValue(0);
      issueReportService.createIssueReportService.mockResolvedValue({
        report: { id: "report-1", created_at: new Date() },
        jira_ticket_key: "BABM-123",
      });

      await createIssueReport(mockReq, mockRes, mockNext);

      expect(issueReportService.createIssueReportService).toHaveBeenCalledWith(
        expect.objectContaining({
          screenshots: [
            { base64: "data:image/png;base64,...", filename: "screenshot1.png" },
            { base64: "data:image/png;base64,...", filename: "screenshot2.png" },
          ],
        })
      );
    });

    it("should limit screenshots to 5 maximum", async () => {
      const manyScreenshots = Array(10)
        .fill(null)
        .map((_, i) => ({ base64: `base64-${i}`, filename: `screenshot${i}.png` }));

      mockReq.body = { ...validReportData, screenshots: manyScreenshots };
      issueReportService.getRecentReportCountService.mockResolvedValue(0);
      issueReportService.createIssueReportService.mockResolvedValue({
        report: { id: "report-1", created_at: new Date() },
        jira_ticket_key: null,
      });

      await createIssueReport(mockReq, mockRes, mockNext);

      const call = issueReportService.createIssueReportService.mock.calls[0][0];
      expect(call.screenshots.length).toBe(5);
    });

    it("should handle recent_logs correctly", async () => {
      mockReq.body = {
        ...validReportData,
        recent_logs: ["Log 1", "Log 2", "Log 3"],
      };
      issueReportService.getRecentReportCountService.mockResolvedValue(0);
      issueReportService.createIssueReportService.mockResolvedValue({
        report: { id: "report-1", created_at: new Date() },
        jira_ticket_key: null,
      });

      await createIssueReport(mockReq, mockRes, mockNext);

      expect(issueReportService.createIssueReportService).toHaveBeenCalledWith(
        expect.objectContaining({
          recent_logs: ["Log 1", "Log 2", "Log 3"],
        })
      );
    });

    it("should limit recent_logs to 50 entries", async () => {
      const manyLogs = Array(100)
        .fill(null)
        .map((_, i) => `Log ${i}`);

      mockReq.body = { ...validReportData, recent_logs: manyLogs };
      issueReportService.getRecentReportCountService.mockResolvedValue(0);
      issueReportService.createIssueReportService.mockResolvedValue({
        report: { id: "report-1", created_at: new Date() },
        jira_ticket_key: null,
      });

      await createIssueReport(mockReq, mockRes, mockNext);

      const call = issueReportService.createIssueReportService.mock.calls[0][0];
      expect(call.recent_logs.length).toBe(50);
    });

    it("should accept all valid categories", async () => {
      const categories = ["BUG", "FEATURE_REQUEST", "UI_UX", "PERFORMANCE"];

      for (const category of categories) {
        mockReq.body = { ...validReportData, category };
        issueReportService.getRecentReportCountService.mockResolvedValue(0);
        issueReportService.createIssueReportService.mockResolvedValue({
          report: { id: "report-1", created_at: new Date() },
          jira_ticket_key: null,
        });

        await createIssueReport(mockReq, mockRes, mockNext);

        expect(issueReportService.createIssueReportService).toHaveBeenCalledWith(
          expect.objectContaining({ category })
        );

        jest.clearAllMocks();
      }
    });

    it("should accept all valid priorities", async () => {
      const priorities = ["LOW", "MEDIUM", "HIGH"];

      for (const priority of priorities) {
        mockReq.body = { ...validReportData, priority };
        issueReportService.getRecentReportCountService.mockResolvedValue(0);
        issueReportService.createIssueReportService.mockResolvedValue({
          report: { id: "report-1", created_at: new Date() },
          jira_ticket_key: null,
        });

        await createIssueReport(mockReq, mockRes, mockNext);

        expect(issueReportService.createIssueReportService).toHaveBeenCalledWith(
          expect.objectContaining({ priority })
        );

        jest.clearAllMocks();
      }
    });
  });

  describe("getIssueReport", () => {
    const mockReport = {
      id: "report-1",
      account_id: "account-1",
      title: "Test Report",
      description: "Test description",
      status: "OPEN",
      created_at: new Date(),
    };

    it("should get issue report successfully", async () => {
      mockReq.params = { id: "report-1" };
      issueReportService.getIssueReportByIdService.mockResolvedValue(mockReport);

      await getIssueReport(mockReq, mockRes, mockNext);

      expect(issueReportService.getIssueReportByIdService).toHaveBeenCalledWith("report-1");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Success: issueReport.retrieved",
        data: mockReport,
      });
    });

    it("should throw error when user is not authenticated", async () => {
      mockReq.user = undefined;
      mockReq.params = { id: "report-1" };

      await expect(getIssueReport(mockReq, mockRes, mockNext)).rejects.toThrow(
        "Error: issueReport.accountRequired"
      );
    });

    it("should throw error when report not found", async () => {
      mockReq.params = { id: "nonexistent" };
      issueReportService.getIssueReportByIdService.mockResolvedValue(null);

      await expect(getIssueReport(mockReq, mockRes, mockNext)).rejects.toThrow(
        "Error: issueReport.notFound"
      );
    });

    it("should throw error when accessing another user's report", async () => {
      mockReq.params = { id: "report-1" };
      issueReportService.getIssueReportByIdService.mockResolvedValue({
        ...mockReport,
        account_id: "different-account",
      });

      await expect(getIssueReport(mockReq, mockRes, mockNext)).rejects.toThrow(
        "Error: issueReport.notFound"
      );
    });
  });

  describe("getIssueReports", () => {
    const mockReports = [
      { id: "report-1", title: "Report 1", status: "OPEN" },
      { id: "report-2", title: "Report 2", status: "CLOSED" },
    ];

    it("should get issue reports with default pagination", async () => {
      mockReq.query = {};
      issueReportService.getAccountIssueReportsService.mockResolvedValue({
        reports: mockReports,
        total: 2,
      });

      await getIssueReports(mockReq, mockRes, mockNext);

      expect(issueReportService.getAccountIssueReportsService).toHaveBeenCalledWith("account-1", {
        limit: 20,
        offset: 0,
      });
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Success: issueReport.listRetrieved",
        data: mockReports,
        meta: {
          total: 2,
          page: 1,
          limit: 20,
          total_pages: 1,
        },
      });
    });

    it("should apply custom pagination", async () => {
      mockReq.query = { page: "2", limit: "10" };
      issueReportService.getAccountIssueReportsService.mockResolvedValue({
        reports: mockReports,
        total: 25,
      });

      await getIssueReports(mockReq, mockRes, mockNext);

      expect(issueReportService.getAccountIssueReportsService).toHaveBeenCalledWith("account-1", {
        limit: 10,
        offset: 10,
      });
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          meta: {
            total: 25,
            page: 2,
            limit: 10,
            total_pages: 3,
          },
        })
      );
    });

    it("should limit page size to maximum 50", async () => {
      mockReq.query = { limit: "100" };
      issueReportService.getAccountIssueReportsService.mockResolvedValue({
        reports: [],
        total: 0,
      });

      await getIssueReports(mockReq, mockRes, mockNext);

      expect(issueReportService.getAccountIssueReportsService).toHaveBeenCalledWith("account-1", {
        limit: 50,
        offset: 0,
      });
    });

    it("should throw error when user is not authenticated", async () => {
      mockReq.user = undefined;
      mockReq.query = {};

      await expect(getIssueReports(mockReq, mockRes, mockNext)).rejects.toThrow(
        "Error: issueReport.accountRequired"
      );
    });
  });

  describe("deleteIssueReport", () => {
    it("should delete issue report successfully", async () => {
      mockReq.params = { id: "report-1" };
      issueReportService.deleteIssueReportService.mockResolvedValue({ id: "report-1" });

      await deleteIssueReport(mockReq, mockRes, mockNext);

      expect(issueReportService.deleteIssueReportService).toHaveBeenCalledWith(
        "report-1",
        "account-1"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Success: issueReport.deleted",
      });
    });

    it("should throw error when user is not authenticated", async () => {
      mockReq.user = undefined;
      mockReq.params = { id: "report-1" };

      await expect(deleteIssueReport(mockReq, mockRes, mockNext)).rejects.toThrow(
        "Error: issueReport.accountRequired"
      );
    });

    it("should throw error when report not found", async () => {
      mockReq.params = { id: "nonexistent" };
      issueReportService.deleteIssueReportService.mockResolvedValue(null);

      await expect(deleteIssueReport(mockReq, mockRes, mockNext)).rejects.toThrow(
        "Error: issueReport.notFound"
      );
    });
  });

  describe("handleJiraWebhook", () => {
    it("should process status change webhook successfully", async () => {
      mockReq.body = {
        webhookEvent: "jira:issue_updated",
        issue: {
          key: "BABM-123",
          fields: {
            status: { name: "In Progress" },
          },
        },
        changelog: {
          items: [{ field: "status", fromString: "Open", toString: "In Progress" }],
        },
      };
      issueReportService.updateIssueReportStatusByJiraKeyService.mockResolvedValue({
        id: "report-1",
        status: "IN_PROGRESS",
      });

      await handleJiraWebhook(mockReq, mockRes, mockNext);

      expect(issueReportService.updateIssueReportStatusByJiraKeyService).toHaveBeenCalledWith(
        "BABM-123",
        "In Progress"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Status updated",
        data: {
          reportId: "report-1",
          newStatus: "IN_PROGRESS",
        },
      });
    });

    it("should ignore non-issue_updated events", async () => {
      mockReq.body = {
        webhookEvent: "jira:issue_created",
        issue: { key: "BABM-123" },
      };

      await handleJiraWebhook(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Event ignored",
      });
      expect(
        issueReportService.updateIssueReportStatusByJiraKeyService
      ).not.toHaveBeenCalled();
    });

    it("should return success when no status change in event", async () => {
      mockReq.body = {
        webhookEvent: "jira:issue_updated",
        issue: { key: "BABM-123" },
        changelog: {
          items: [{ field: "assignee", from: "user1", to: "user2" }],
        },
      };

      await handleJiraWebhook(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "No status change",
      });
    });

    it("should return 400 when issue key is missing", async () => {
      mockReq.body = {
        webhookEvent: "jira:issue_updated",
        issue: {},
        changelog: {
          items: [{ field: "status", toString: "Closed" }],
        },
      };

      await handleJiraWebhook(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "Missing issue key or status",
      });
    });

    it("should return success when issue not found locally", async () => {
      mockReq.body = {
        webhookEvent: "jira:issue_updated",
        issue: {
          key: "OTHER-123",
          fields: { status: { name: "Closed" } },
        },
        changelog: {
          items: [{ field: "status", toString: "Closed" }],
        },
      };
      issueReportService.updateIssueReportStatusByJiraKeyService.mockResolvedValue(null);

      await handleJiraWebhook(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Issue not found locally",
      });
    });

    it("should validate webhook secret when configured", async () => {
      process.env.JIRA_WEBHOOK_SECRET = "test-secret";
      mockReq.headers["x-jira-webhook-secret"] = "wrong-secret";
      mockReq.body = {
        webhookEvent: "jira:issue_updated",
        issue: { key: "BABM-123" },
      };

      await handleJiraWebhook(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "Unauthorized",
      });
    });

    it("should accept valid webhook secret", async () => {
      process.env.JIRA_WEBHOOK_SECRET = "test-secret";
      mockReq.headers["x-jira-webhook-secret"] = "test-secret";
      mockReq.body = {
        webhookEvent: "jira:issue_updated",
        issue: {
          key: "BABM-123",
          fields: { status: { name: "Done" } },
        },
        changelog: {
          items: [{ field: "status", toString: "Done" }],
        },
      };
      issueReportService.updateIssueReportStatusByJiraKeyService.mockResolvedValue({
        id: "report-1",
        status: "DONE",
      });

      await handleJiraWebhook(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          message: "Status updated",
        })
      );
    });

    it("should skip secret validation when not configured", async () => {
      delete process.env.JIRA_WEBHOOK_SECRET;
      mockReq.body = {
        webhookEvent: "jira:issue_updated",
        issue: {
          key: "BABM-123",
          fields: { status: { name: "In Progress" } },
        },
        changelog: {
          items: [{ field: "status", toString: "In Progress" }],
        },
      };
      issueReportService.updateIssueReportStatusByJiraKeyService.mockResolvedValue({
        id: "report-1",
        status: "IN_PROGRESS",
      });

      await handleJiraWebhook(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(200);
    });
  });
});
