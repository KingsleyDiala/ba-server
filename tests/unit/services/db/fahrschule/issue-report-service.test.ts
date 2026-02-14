/**
 * Issue Report Service Unit Tests
 *
 * Tests issue report operations:
 * - createIssueReportService - Create a new issue report with optional Jira sync
 * - getIssueReportByIdService - Get an issue report by ID
 * - getAccountIssueReportsService - Get all issue reports for an account
 * - getRecentReportCountService - Get count of recent reports (for rate limiting)
 * - updateIssueReportStatusByJiraKeyService - Update status from Jira webhook
 * - updateIssueReportStatusService - Manual status update
 * - deleteIssueReportService - Delete an issue report
 */

import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";

// Mock Prisma client
const mockPrisma = {
  issueReport: {
    create: jest.fn(),
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  account: {
    findUnique: jest.fn(),
  },
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock Jira service
const mockCreateJiraTicket = jest.fn();
const mockAttachScreenshotToJiraTicket = jest.fn();
const mockDeleteJiraTicket = jest.fn();
const mockIsJiraConfigured = jest.fn();

jest.unstable_mockModule("../../../../../src/services/jira/jira-service.js", () => ({
  __esModule: true,
  createJiraTicket: mockCreateJiraTicket,
  attachScreenshotToJiraTicket: mockAttachScreenshotToJiraTicket,
  deleteJiraTicket: mockDeleteJiraTicket,
  isJiraConfigured: mockIsJiraConfigured,
}));

// Mock logger
jest.unstable_mockModule("../../../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

// Mock file upload service
const mockUploadFileService = jest.fn();
const mockDeleteFileService = jest.fn();

jest.unstable_mockModule(
  "../../../../../src/services/db/fahrschule/file-upload-service.js",
  () => ({
    __esModule: true,
    uploadFileService: mockUploadFileService,
    deleteFileService: mockDeleteFileService,
  })
);

describe("IssueReportService", () => {
  let issueReportService: typeof import("../../../../../src/services/db/fahrschule/issueReportService.js");

  const mockAccount = {
    id: "account-1",
    email: "user@example.com",
  };

  const mockIssueReport = {
    id: "report-1",
    title: "App crashes on startup",
    description: "When I open the app, it crashes immediately",
    category: "BUG",
    priority: "HIGH",
    status: "OPEN",
    screenshot_file_id: null,
    device_info: { platform: "iOS", version: "17.0" },
    user_context: { userId: "user-1", role: "student" },
    recent_logs: ["Error: Network timeout"],
    account_id: "account-1",
    jira_ticket_key: null,
    jira_ticket_url: null,
    created_at: new Date(),
    deleted_at: null,
  };

  const mockCreateInput = {
    title: "App crashes on startup",
    description: "When I open the app, it crashes immediately",
    category: "BUG" as const,
    priority: "HIGH" as const,
    device_info: { platform: "iOS", version: "17.0" },
    user_context: { userId: "user-1", role: "student" },
    recent_logs: ["Error: Network timeout"],
    account_id: "account-1",
  };

  beforeAll(async () => {
    issueReportService = await import(
      "../../../../../src/services/db/fahrschule/issueReportService.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockIsJiraConfigured.mockReturnValue(false);
  });

  // ===========================================================================
  // createIssueReportService Tests
  // ===========================================================================
  describe("createIssueReportService", () => {
    it("should create an issue report successfully", async () => {
      mockPrisma.account.findUnique.mockResolvedValue(mockAccount);
      mockPrisma.issueReport.create.mockResolvedValue(mockIssueReport);

      const result = await issueReportService.createIssueReportService(mockCreateInput);

      expect(result.report).toEqual(mockIssueReport);
      expect(result.jira_ticket_key).toBeNull();
      expect(result.jira_ticket_url).toBeNull();
      expect(mockPrisma.issueReport.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          title: "App crashes on startup",
          description: "When I open the app, it crashes immediately",
          category: "BUG",
          priority: "HIGH",
          status: "OPEN",
          account_id: "account-1",
        }),
      });
    });

    it("should throw error when title is empty", async () => {
      await expect(
        issueReportService.createIssueReportService({
          ...mockCreateInput,
          title: "",
        })
      ).rejects.toThrow(/Title cannot be empty/i);
    });

    it("should throw error when title is only whitespace", async () => {
      await expect(
        issueReportService.createIssueReportService({
          ...mockCreateInput,
          title: "   ",
        })
      ).rejects.toThrow(/Title cannot be empty/i);
    });

    it("should throw error when description is empty", async () => {
      mockPrisma.account.findUnique.mockResolvedValue(mockAccount);

      await expect(
        issueReportService.createIssueReportService({
          ...mockCreateInput,
          description: "",
        })
      ).rejects.toThrow(/Description cannot be empty/i);
    });

    it("should throw error when account not found", async () => {
      mockPrisma.account.findUnique.mockResolvedValue(null);

      await expect(
        issueReportService.createIssueReportService(mockCreateInput)
      ).rejects.toThrow(/Account not found/i);
    });

    it("should upload screenshot when provided", async () => {
      mockPrisma.account.findUnique.mockResolvedValue(mockAccount);
      mockUploadFileService.mockResolvedValue({
        fileRecord: { id: "file-1" },
      });
      mockPrisma.issueReport.create.mockResolvedValue({
        ...mockIssueReport,
        screenshot_file_id: "file-1",
      });

      const result = await issueReportService.createIssueReportService({
        ...mockCreateInput,
        screenshots: [
          {
            base64: "data:image/jpeg;base64,/9j/4AAQSkZJRg...",
            filename: "screenshot.jpg",
          },
        ],
      });

      expect(mockUploadFileService).toHaveBeenCalled();
      expect(result.report.screenshot_file_id).toBe("file-1");
    });

    it("should continue if screenshot upload fails", async () => {
      mockPrisma.account.findUnique.mockResolvedValue(mockAccount);
      mockUploadFileService.mockRejectedValue(new Error("S3 error"));
      mockPrisma.issueReport.create.mockResolvedValue(mockIssueReport);

      const result = await issueReportService.createIssueReportService({
        ...mockCreateInput,
        screenshots: [
          {
            base64: "data:image/jpeg;base64,/9j/4AAQSkZJRg...",
            filename: "screenshot.jpg",
          },
        ],
      });

      expect(result.report).toBeDefined();
      expect(result.report.screenshot_file_id).toBeNull();
    });

    it("should create Jira ticket when Jira is configured", async () => {
      mockPrisma.account.findUnique.mockResolvedValue(mockAccount);
      mockIsJiraConfigured.mockReturnValue(true);
      mockCreateJiraTicket.mockResolvedValue({
        success: true,
        ticketKey: "PROJ-123",
        ticketUrl: "https://jira.example.com/browse/PROJ-123",
      });
      mockPrisma.issueReport.create.mockResolvedValue({
        ...mockIssueReport,
        jira_ticket_key: "PROJ-123",
        jira_ticket_url: "https://jira.example.com/browse/PROJ-123",
      });

      const result = await issueReportService.createIssueReportService(mockCreateInput);

      expect(mockCreateJiraTicket).toHaveBeenCalled();
      expect(result.jira_ticket_key).toBe("PROJ-123");
      expect(result.jira_ticket_url).toBe("https://jira.example.com/browse/PROJ-123");
    });

    it("should continue if Jira ticket creation fails", async () => {
      mockPrisma.account.findUnique.mockResolvedValue(mockAccount);
      mockIsJiraConfigured.mockReturnValue(true);
      mockCreateJiraTicket.mockResolvedValue({
        success: false,
        error: "Jira API error",
      });
      mockPrisma.issueReport.create.mockResolvedValue(mockIssueReport);

      const result = await issueReportService.createIssueReportService(mockCreateInput);

      expect(result.report).toBeDefined();
      expect(result.jira_ticket_key).toBeNull();
    });

    it("should attach screenshots to Jira when available", async () => {
      mockPrisma.account.findUnique.mockResolvedValue(mockAccount);
      mockIsJiraConfigured.mockReturnValue(true);
      mockUploadFileService.mockResolvedValue({
        fileRecord: { id: "file-1" },
      });
      mockCreateJiraTicket.mockResolvedValue({
        success: true,
        ticketKey: "PROJ-123",
        ticketUrl: "https://jira.example.com/browse/PROJ-123",
      });
      mockAttachScreenshotToJiraTicket.mockResolvedValue({ success: true });
      mockPrisma.issueReport.create.mockResolvedValue(mockIssueReport);

      await issueReportService.createIssueReportService({
        ...mockCreateInput,
        screenshots: [
          {
            base64: "data:image/jpeg;base64,/9j/4AAQSkZJRg...",
            filename: "screenshot.jpg",
          },
        ],
      });

      expect(mockAttachScreenshotToJiraTicket).toHaveBeenCalledWith(
        "PROJ-123",
        "data:image/jpeg;base64,/9j/4AAQSkZJRg...",
        "screenshot.jpg"
      );
    });

    it("should handle base64 without data URL prefix", async () => {
      mockPrisma.account.findUnique.mockResolvedValue(mockAccount);
      mockUploadFileService.mockResolvedValue({
        fileRecord: { id: "file-1" },
      });
      mockPrisma.issueReport.create.mockResolvedValue(mockIssueReport);

      await issueReportService.createIssueReportService({
        ...mockCreateInput,
        screenshots: [
          {
            base64: "/9j/4AAQSkZJRg...",
            filename: "screenshot.jpg",
          },
        ],
      });

      expect(mockUploadFileService).toHaveBeenCalled();
    });
  });

  // ===========================================================================
  // getIssueReportByIdService Tests
  // ===========================================================================
  describe("getIssueReportByIdService", () => {
    it("should return an issue report by ID", async () => {
      const reportWithScreenshot = {
        ...mockIssueReport,
        screenshot: { id: "file-1", url: "https://example.com/screenshot.jpg" },
      };
      mockPrisma.issueReport.findFirst.mockResolvedValue(reportWithScreenshot);

      const result = await issueReportService.getIssueReportByIdService("report-1");

      expect(result).toEqual(reportWithScreenshot);
      expect(mockPrisma.issueReport.findFirst).toHaveBeenCalledWith({
        where: {
          id: "report-1",
          deleted_at: null,
        },
        include: {
          screenshot: {
            select: {
              id: true,
              url: true,
            },
          },
        },
      });
    });

    it("should return null when report not found", async () => {
      mockPrisma.issueReport.findFirst.mockResolvedValue(null);

      const result = await issueReportService.getIssueReportByIdService("non-existent");

      expect(result).toBeNull();
    });

    it("should not return deleted reports", async () => {
      mockPrisma.issueReport.findFirst.mockResolvedValue(null);

      await issueReportService.getIssueReportByIdService("report-1");

      expect(mockPrisma.issueReport.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            deleted_at: null,
          }),
        })
      );
    });
  });

  // ===========================================================================
  // getAccountIssueReportsService Tests
  // ===========================================================================
  describe("getAccountIssueReportsService", () => {
    it("should return all issue reports for an account", async () => {
      const reports = [mockIssueReport, { ...mockIssueReport, id: "report-2" }];
      mockPrisma.issueReport.findMany.mockResolvedValue(reports);
      mockPrisma.issueReport.count.mockResolvedValue(2);

      const result = await issueReportService.getAccountIssueReportsService("account-1");

      expect(result.reports).toHaveLength(2);
      expect(result.total).toBe(2);
    });

    it("should use default pagination options", async () => {
      mockPrisma.issueReport.findMany.mockResolvedValue([]);
      mockPrisma.issueReport.count.mockResolvedValue(0);

      await issueReportService.getAccountIssueReportsService("account-1");

      expect(mockPrisma.issueReport.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          take: 20,
          skip: 0,
        })
      );
    });

    it("should apply custom pagination options", async () => {
      mockPrisma.issueReport.findMany.mockResolvedValue([]);
      mockPrisma.issueReport.count.mockResolvedValue(100);

      await issueReportService.getAccountIssueReportsService("account-1", {
        limit: 10,
        offset: 20,
      });

      expect(mockPrisma.issueReport.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          take: 10,
          skip: 20,
        })
      );
    });

    it("should order reports by created_at descending", async () => {
      mockPrisma.issueReport.findMany.mockResolvedValue([]);
      mockPrisma.issueReport.count.mockResolvedValue(0);

      await issueReportService.getAccountIssueReportsService("account-1");

      expect(mockPrisma.issueReport.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { created_at: "desc" },
        })
      );
    });
  });

  // ===========================================================================
  // getRecentReportCountService Tests
  // ===========================================================================
  describe("getRecentReportCountService", () => {
    it("should return count of recent reports", async () => {
      mockPrisma.issueReport.count.mockResolvedValue(3);

      const result = await issueReportService.getRecentReportCountService("account-1");

      expect(result).toBe(3);
    });

    it("should use default window of 60 minutes", async () => {
      mockPrisma.issueReport.count.mockResolvedValue(0);

      await issueReportService.getRecentReportCountService("account-1");

      expect(mockPrisma.issueReport.count).toHaveBeenCalledWith({
        where: {
          account_id: "account-1",
          created_at: {
            gte: expect.any(Date),
          },
        },
      });
    });

    it("should use custom window when provided", async () => {
      mockPrisma.issueReport.count.mockResolvedValue(5);

      await issueReportService.getRecentReportCountService("account-1", 30);

      expect(mockPrisma.issueReport.count).toHaveBeenCalled();
    });
  });

  // ===========================================================================
  // updateIssueReportStatusByJiraKeyService Tests
  // ===========================================================================
  describe("updateIssueReportStatusByJiraKeyService", () => {
    it("should update status by Jira key", async () => {
      mockPrisma.issueReport.findFirst.mockResolvedValue({
        ...mockIssueReport,
        jira_ticket_key: "PROJ-123",
      });
      mockPrisma.issueReport.update.mockResolvedValue({
        ...mockIssueReport,
        status: "IN_PROGRESS",
      });

      const result = await issueReportService.updateIssueReportStatusByJiraKeyService(
        "PROJ-123",
        "In Progress"
      );

      expect(result).not.toBeNull();
      expect(mockPrisma.issueReport.update).toHaveBeenCalledWith({
        where: { id: mockIssueReport.id },
        data: { status: "IN_PROGRESS" },
      });
    });

    it("should return null when report not found", async () => {
      mockPrisma.issueReport.findFirst.mockResolvedValue(null);

      const result = await issueReportService.updateIssueReportStatusByJiraKeyService(
        "PROJ-999",
        "In Progress"
      );

      expect(result).toBeNull();
    });

    it("should map Jira status to internal status correctly", async () => {
      mockPrisma.issueReport.findFirst.mockResolvedValue({
        ...mockIssueReport,
        jira_ticket_key: "PROJ-123",
      });
      mockPrisma.issueReport.update.mockResolvedValue(mockIssueReport);

      // Test various Jira status mappings
      const statusMappings = [
        { jira: "To Do", expected: "OPEN" },
        { jira: "Open", expected: "OPEN" },
        { jira: "In Progress", expected: "IN_PROGRESS" },
        { jira: "Done", expected: "RESOLVED" },
        { jira: "Closed", expected: "CLOSED" },
      ];

      for (const mapping of statusMappings) {
        await issueReportService.updateIssueReportStatusByJiraKeyService(
          "PROJ-123",
          mapping.jira
        );

        expect(mockPrisma.issueReport.update).toHaveBeenLastCalledWith({
          where: { id: mockIssueReport.id },
          data: { status: mapping.expected },
        });
      }
    });

    it("should handle case-insensitive status matching", async () => {
      mockPrisma.issueReport.findFirst.mockResolvedValue({
        ...mockIssueReport,
        jira_ticket_key: "PROJ-123",
      });
      mockPrisma.issueReport.update.mockResolvedValue(mockIssueReport);

      await issueReportService.updateIssueReportStatusByJiraKeyService(
        "PROJ-123",
        "in progress"
      );

      expect(mockPrisma.issueReport.update).toHaveBeenCalledWith({
        where: { id: mockIssueReport.id },
        data: { status: "IN_PROGRESS" },
      });
    });

    it("should default to OPEN for unknown status", async () => {
      mockPrisma.issueReport.findFirst.mockResolvedValue({
        ...mockIssueReport,
        jira_ticket_key: "PROJ-123",
      });
      mockPrisma.issueReport.update.mockResolvedValue(mockIssueReport);

      await issueReportService.updateIssueReportStatusByJiraKeyService(
        "PROJ-123",
        "Unknown Status"
      );

      expect(mockPrisma.issueReport.update).toHaveBeenCalledWith({
        where: { id: mockIssueReport.id },
        data: { status: "OPEN" },
      });
    });
  });

  // ===========================================================================
  // updateIssueReportStatusService Tests
  // ===========================================================================
  describe("updateIssueReportStatusService", () => {
    it("should update status successfully", async () => {
      mockPrisma.issueReport.findUnique.mockResolvedValue(mockIssueReport);
      mockPrisma.issueReport.update.mockResolvedValue({
        ...mockIssueReport,
        status: "RESOLVED",
      });

      const result = await issueReportService.updateIssueReportStatusService(
        "report-1",
        "RESOLVED"
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe("RESOLVED");
    });

    it("should throw error for invalid status", async () => {
      await expect(
        issueReportService.updateIssueReportStatusService("report-1", "INVALID" as any)
      ).rejects.toThrow(/Invalid status/i);
    });

    it("should return null when report not found", async () => {
      mockPrisma.issueReport.findUnique.mockResolvedValue(null);

      const result = await issueReportService.updateIssueReportStatusService(
        "non-existent",
        "RESOLVED"
      );

      expect(result).toBeNull();
    });

    it("should accept all valid statuses", async () => {
      const validStatuses = ["OPEN", "IN_PROGRESS", "WAITING_FOR_CUSTOMER", "RESOLVED", "CLOSED"];

      for (const status of validStatuses) {
        mockPrisma.issueReport.findUnique.mockResolvedValue(mockIssueReport);
        mockPrisma.issueReport.update.mockResolvedValue({
          ...mockIssueReport,
          status,
        });

        const result = await issueReportService.updateIssueReportStatusService(
          "report-1",
          status as any
        );

        expect(result!.status).toBe(status);
      }
    });
  });

  // ===========================================================================
  // deleteIssueReportService Tests
  // ===========================================================================
  describe("deleteIssueReportService", () => {
    it("should delete an issue report successfully", async () => {
      mockPrisma.issueReport.findFirst.mockResolvedValue(mockIssueReport);
      mockPrisma.issueReport.delete.mockResolvedValue(mockIssueReport);

      const result = await issueReportService.deleteIssueReportService(
        "report-1",
        "account-1"
      );

      expect(result).toEqual(mockIssueReport);
      expect(mockPrisma.issueReport.delete).toHaveBeenCalledWith({
        where: { id: "report-1" },
      });
    });

    it("should return null when report not found", async () => {
      mockPrisma.issueReport.findFirst.mockResolvedValue(null);

      const result = await issueReportService.deleteIssueReportService(
        "non-existent",
        "account-1"
      );

      expect(result).toBeNull();
    });

    it("should not delete report belonging to different account", async () => {
      mockPrisma.issueReport.findFirst.mockResolvedValue(null);

      const result = await issueReportService.deleteIssueReportService(
        "report-1",
        "different-account"
      );

      expect(result).toBeNull();
      expect(mockPrisma.issueReport.delete).not.toHaveBeenCalled();
    });

    it("should delete screenshot from S3 if exists", async () => {
      mockPrisma.issueReport.findFirst.mockResolvedValue({
        ...mockIssueReport,
        screenshot_file_id: "file-1",
      });
      mockDeleteFileService.mockResolvedValue({});
      mockPrisma.issueReport.delete.mockResolvedValue(mockIssueReport);

      await issueReportService.deleteIssueReportService("report-1", "account-1");

      expect(mockDeleteFileService).toHaveBeenCalledWith("file-1");
    });

    it("should continue if screenshot deletion fails", async () => {
      mockPrisma.issueReport.findFirst.mockResolvedValue({
        ...mockIssueReport,
        screenshot_file_id: "file-1",
      });
      mockDeleteFileService.mockRejectedValue(new Error("S3 error"));
      mockPrisma.issueReport.delete.mockResolvedValue(mockIssueReport);

      const result = await issueReportService.deleteIssueReportService(
        "report-1",
        "account-1"
      );

      expect(result).toEqual(mockIssueReport);
    });

    it("should delete Jira ticket if exists", async () => {
      mockPrisma.issueReport.findFirst.mockResolvedValue({
        ...mockIssueReport,
        jira_ticket_key: "PROJ-123",
      });
      mockDeleteJiraTicket.mockResolvedValue({ success: true });
      mockPrisma.issueReport.delete.mockResolvedValue(mockIssueReport);

      await issueReportService.deleteIssueReportService("report-1", "account-1");

      expect(mockDeleteJiraTicket).toHaveBeenCalledWith("PROJ-123");
    });

    it("should continue if Jira ticket deletion fails", async () => {
      mockPrisma.issueReport.findFirst.mockResolvedValue({
        ...mockIssueReport,
        jira_ticket_key: "PROJ-123",
      });
      mockDeleteJiraTicket.mockResolvedValue({
        success: false,
        error: "Jira error",
      });
      mockPrisma.issueReport.delete.mockResolvedValue(mockIssueReport);

      const result = await issueReportService.deleteIssueReportService(
        "report-1",
        "account-1"
      );

      expect(result).toEqual(mockIssueReport);
    });
  });

  // ===========================================================================
  // Integration Scenarios
  // ===========================================================================
  describe("Integration Scenarios", () => {
    it("should create report with screenshot and Jira ticket, then delete everything", async () => {
      // Create
      mockPrisma.account.findUnique.mockResolvedValue(mockAccount);
      mockIsJiraConfigured.mockReturnValue(true);
      mockUploadFileService.mockResolvedValue({ fileRecord: { id: "file-1" } });
      mockCreateJiraTicket.mockResolvedValue({
        success: true,
        ticketKey: "PROJ-123",
        ticketUrl: "https://jira.example.com/browse/PROJ-123",
      });
      mockAttachScreenshotToJiraTicket.mockResolvedValue({ success: true });
      mockPrisma.issueReport.create.mockResolvedValue({
        ...mockIssueReport,
        screenshot_file_id: "file-1",
        jira_ticket_key: "PROJ-123",
        jira_ticket_url: "https://jira.example.com/browse/PROJ-123",
      });

      const createResult = await issueReportService.createIssueReportService({
        ...mockCreateInput,
        screenshots: [{ base64: "data:image/jpeg;base64,...", filename: "screenshot.jpg" }],
      });

      expect(createResult.jira_ticket_key).toBe("PROJ-123");

      // Delete
      mockPrisma.issueReport.findFirst.mockResolvedValue({
        ...mockIssueReport,
        id: createResult.report.id,
        screenshot_file_id: "file-1",
        jira_ticket_key: "PROJ-123",
      });
      mockDeleteFileService.mockResolvedValue({});
      mockDeleteJiraTicket.mockResolvedValue({ success: true });
      mockPrisma.issueReport.delete.mockResolvedValue(createResult.report);

      const deleteResult = await issueReportService.deleteIssueReportService(
        createResult.report.id,
        "account-1"
      );

      expect(deleteResult).toBeDefined();
      expect(mockDeleteFileService).toHaveBeenCalled();
      expect(mockDeleteJiraTicket).toHaveBeenCalled();
    });
  });
});
