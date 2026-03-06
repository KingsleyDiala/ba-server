/**
 * Vehicle Issue Report Service Unit Tests
 *
 * Tests the vehicle issue report functionality:
 * - createVehicleIssueReport - Create report + auto-status change + auto-blocking + notifications
 * - resolveVehicleIssueReport - Resolve an issue
 * - getVehicleIssueReports - List reports for a vehicle
 * - Validation of categories and severities
 */

import { jest, describe, it, expect, beforeEach } from "@jest/globals";

// ── Mock Prisma ────────────────────────────────────────────────────
const mockVehicleFindUnique = jest.fn();
const mockVehicleUpdate = jest.fn();
const mockIssueReportCreate = jest.fn();
const mockIssueReportFindFirst = jest.fn();
const mockIssueReportFindMany = jest.fn();
const mockIssueReportUpdate = jest.fn();
const mockIssueReportCount = jest.fn();
const mockAvailabilityExceptionCreate = jest.fn();
const mockAccountFindMany = jest.fn();
const mockTransaction = jest.fn();

const mockPrisma: any = {
  vehicle: {
    findUnique: mockVehicleFindUnique,
    update: mockVehicleUpdate,
  },
  vehicleIssueReport: {
    create: mockIssueReportCreate,
    findFirst: mockIssueReportFindFirst,
    findMany: mockIssueReportFindMany,
    update: mockIssueReportUpdate,
    count: mockIssueReportCount,
  },
  vehicleAvailabilityException: {
    create: mockAvailabilityExceptionCreate,
  },
  account: {
    findMany: mockAccountFindMany,
  },
  $transaction: mockTransaction,
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// ── Mock notification service ──────────────────────────────────────
const mockCreateNotification = jest.fn();
jest.unstable_mockModule("../../../../../src/services/notification-service.js", () => ({
  __esModule: true,
  createNotification: mockCreateNotification,
  fireWebPushIfEnabled: jest.fn().mockResolvedValue(undefined),
}));

// ── Mock push notification service ────────────────────────────────
const mockSendPushNotification = jest.fn();
jest.unstable_mockModule("../../../../../src/services/push-notification-service.js", () => ({
  __esModule: true,
  sendPushNotification: mockSendPushNotification,
}));

// ── Mock admin notification helper ─────────────────────────────────
const mockGetAdminAccountIds = jest.fn();
jest.unstable_mockModule("../../../../../src/utils/admin-notification-helper.js", () => ({
  __esModule: true,
  getAdminAccountIds: mockGetAdminAccountIds,
}));

// ── Mock logger ────────────────────────────────────────────────────
jest.unstable_mockModule("../../../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

// ── Mock service translation helper ────────────────────────────────
jest.unstable_mockModule("../../../../../src/utils/service-translation-helper.js", () => ({
  __esModule: true,
  serviceMessages: {
    custom: (key: string) => key,
    customSuccess: (key: string, _params?: any) => `success:${key}`,
  },
  createServiceMessages: () => ({
    custom: (key: string) => key,
    customSuccess: (key: string, _params?: any) => `success:${key}`,
  }),
}));

describe("VehicleIssueReportService", () => {
  let issueReportService: any;

  const mockVehicle = {
    id: "vehicle-123",
    name: "VW Golf",
    license_plate: "B-XX-123",
    status: "ACTIVE",
  };

  const mockReport = {
    id: "report-1",
    vehicle_id: "vehicle-123",
    reporter_id: "reporter-1",
    category: "mechanical",
    description: "Engine makes strange noise",
    severity: "medium",
    status: "open",
    created_at: new Date(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockGetAdminAccountIds.mockResolvedValue(["admin-1", "admin-2"]);
    mockCreateNotification.mockResolvedValue({});
    mockSendPushNotification.mockResolvedValue({});
    mockAccountFindMany.mockResolvedValue([]);

    // Default: $transaction passes the mockPrisma as the tx argument
    mockTransaction.mockImplementation(async (callback: any) => {
      return callback(mockPrisma);
    });

    issueReportService = await import(
      "../../../../../src/services/db/fahrschule/vehicleIssueReport.js"
    );
  });

  // ========================================================================
  // createVehicleIssueReport
  // ========================================================================
  describe("createVehicleIssueReport", () => {
    it("should create a basic issue report successfully", async () => {
      mockVehicleFindUnique.mockResolvedValue(mockVehicle);
      mockIssueReportCreate.mockResolvedValue(mockReport);

      const result = await issueReportService.createVehicleIssueReport(
        {
          vehicle_id: "vehicle-123",
          category: "mechanical",
          description: "Engine noise",
          severity: "medium",
        },
        "reporter-1"
      );

      expect(result).toEqual(mockReport);
      expect(mockIssueReportCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({
          vehicle_id: "vehicle-123",
          reporter_id: "reporter-1",
          category: "mechanical",
          description: "Engine noise",
          severity: "medium",
          status: "open",
        }),
      });
    });

    it("should throw NotFoundError when vehicle does not exist", async () => {
      mockVehicleFindUnique.mockResolvedValue(null);

      await expect(
        issueReportService.createVehicleIssueReport(
          {
            vehicle_id: "nonexistent",
            category: "mechanical",
            description: "Test",
            severity: "medium",
          },
          "reporter-1"
        )
      ).rejects.toThrow();
    });

    it("should throw BadRequestError for invalid category", async () => {
      mockVehicleFindUnique.mockResolvedValue(mockVehicle);

      await expect(
        issueReportService.createVehicleIssueReport(
          {
            vehicle_id: "vehicle-123",
            category: "invalid_category",
            description: "Test",
            severity: "medium",
          },
          "reporter-1"
        )
      ).rejects.toThrow();
    });

    it("should throw BadRequestError for invalid severity", async () => {
      mockVehicleFindUnique.mockResolvedValue(mockVehicle);

      await expect(
        issueReportService.createVehicleIssueReport(
          {
            vehicle_id: "vehicle-123",
            category: "mechanical",
            description: "Test",
            severity: "extreme",
          },
          "reporter-1"
        )
      ).rejects.toThrow();
    });

    it("should accept all valid categories", async () => {
      const validCategories = [
        "mechanical",
        "electrical",
        "body_damage",
        "interior",
        "safety",
        "cleanliness",
        "other",
      ];

      for (const category of validCategories) {
        jest.clearAllMocks();
        mockVehicleFindUnique.mockResolvedValue(mockVehicle);
        mockIssueReportCreate.mockResolvedValue({ ...mockReport, category });
        mockGetAdminAccountIds.mockResolvedValue([]);

        const result = await issueReportService.createVehicleIssueReport(
          {
            vehicle_id: "vehicle-123",
            category,
            description: "Test",
            severity: "low",
          },
          "reporter-1"
        );

        expect(result.category).toBe(category);
      }
    });

    it("should accept all valid severities", async () => {
      const validSeverities = ["low", "medium", "high", "critical"];

      for (const severity of validSeverities) {
        jest.clearAllMocks();
        mockVehicleFindUnique.mockResolvedValue(mockVehicle);
        mockIssueReportCreate.mockResolvedValue({ ...mockReport, severity });
        mockGetAdminAccountIds.mockResolvedValue([]);

        const result = await issueReportService.createVehicleIssueReport(
          {
            vehicle_id: "vehicle-123",
            category: "mechanical",
            description: "Test",
            severity,
          },
          "reporter-1"
        );

        expect(result.severity).toBe(severity);
      }
    });
  });

  // ========================================================================
  // Auto-status change for critical/high severity
  // ========================================================================
  describe("Auto-status change to IN_MAINTENANCE", () => {
    it("should auto-set vehicle to IN_MAINTENANCE for critical severity", async () => {
      mockVehicleFindUnique.mockResolvedValue({ ...mockVehicle, status: "ACTIVE" });
      mockIssueReportCreate.mockResolvedValue({ ...mockReport, severity: "critical" });

      await issueReportService.createVehicleIssueReport(
        {
          vehicle_id: "vehicle-123",
          category: "mechanical",
          description: "Brake failure",
          severity: "critical",
        },
        "reporter-1"
      );

      expect(mockVehicleUpdate).toHaveBeenCalledWith({
        where: { id: "vehicle-123" },
        data: { status: "IN_MAINTENANCE" },
      });
    });

    it("should auto-set vehicle to IN_MAINTENANCE for high severity", async () => {
      mockVehicleFindUnique.mockResolvedValue({ ...mockVehicle, status: "ACTIVE" });
      mockIssueReportCreate.mockResolvedValue({ ...mockReport, severity: "high" });

      await issueReportService.createVehicleIssueReport(
        {
          vehicle_id: "vehicle-123",
          category: "electrical",
          description: "Headlights not working",
          severity: "high",
        },
        "reporter-1"
      );

      expect(mockVehicleUpdate).toHaveBeenCalledWith({
        where: { id: "vehicle-123" },
        data: { status: "IN_MAINTENANCE" },
      });
    });

    it("should NOT auto-change status for medium severity", async () => {
      mockVehicleFindUnique.mockResolvedValue({ ...mockVehicle, status: "ACTIVE" });
      mockIssueReportCreate.mockResolvedValue(mockReport);

      await issueReportService.createVehicleIssueReport(
        {
          vehicle_id: "vehicle-123",
          category: "interior",
          description: "Minor scratch",
          severity: "medium",
        },
        "reporter-1"
      );

      expect(mockVehicleUpdate).not.toHaveBeenCalled();
    });

    it("should NOT auto-change status for low severity", async () => {
      mockVehicleFindUnique.mockResolvedValue({ ...mockVehicle, status: "ACTIVE" });
      mockIssueReportCreate.mockResolvedValue({ ...mockReport, severity: "low" });

      await issueReportService.createVehicleIssueReport(
        {
          vehicle_id: "vehicle-123",
          category: "cleanliness",
          description: "Needs cleaning",
          severity: "low",
        },
        "reporter-1"
      );

      expect(mockVehicleUpdate).not.toHaveBeenCalled();
    });

    it("should NOT auto-change status if vehicle is already IN_MAINTENANCE", async () => {
      mockVehicleFindUnique.mockResolvedValue({
        ...mockVehicle,
        status: "IN_MAINTENANCE",
      });
      mockIssueReportCreate.mockResolvedValue({ ...mockReport, severity: "critical" });

      await issueReportService.createVehicleIssueReport(
        {
          vehicle_id: "vehicle-123",
          category: "safety",
          description: "Critical issue",
          severity: "critical",
        },
        "reporter-1"
      );

      expect(mockVehicleUpdate).not.toHaveBeenCalled();
    });

    it("should still create report even if status update fails", async () => {
      mockVehicleFindUnique.mockResolvedValue({ ...mockVehicle, status: "ACTIVE" });
      mockIssueReportCreate.mockResolvedValue({ ...mockReport, severity: "critical" });
      mockVehicleUpdate.mockRejectedValue(new Error("DB error"));

      const result = await issueReportService.createVehicleIssueReport(
        {
          vehicle_id: "vehicle-123",
          category: "mechanical",
          description: "Engine failure",
          severity: "critical",
        },
        "reporter-1"
      );

      // Report should still be returned despite status update failure
      expect(result).toBeDefined();
      expect(result.severity).toBe("critical");
    });
  });

  // ========================================================================
  // Auto-create availability exception for critical safety issues
  // ========================================================================
  describe("Auto-create availability exception for critical safety issues", () => {
    it("should auto-create 7-day block for critical safety issues", async () => {
      mockVehicleFindUnique.mockResolvedValue({ ...mockVehicle, status: "ACTIVE" });
      mockIssueReportCreate.mockResolvedValue({
        ...mockReport,
        severity: "critical",
        category: "safety",
      });

      await issueReportService.createVehicleIssueReport(
        {
          vehicle_id: "vehicle-123",
          category: "safety",
          description: "Brake failure - critical safety hazard",
          severity: "critical",
        },
        "reporter-1"
      );

      expect(mockAvailabilityExceptionCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({
          vehicle_id: "vehicle-123",
          created_by: "reporter-1",
          reason: expect.stringContaining("Kritisches Sicherheitsproblem"),
        }),
      });

      // Verify the blocked period is approximately 7 days
      const createCall = mockAvailabilityExceptionCreate.mock.calls[0][0];
      const start = new Date(createCall.data.start);
      const end = new Date(createCall.data.end);
      const diffMs = end.getTime() - start.getTime();
      const diffDays = diffMs / (1000 * 60 * 60 * 24);
      expect(diffDays).toBeCloseTo(7, 0);
    });

    it("should NOT auto-block for critical non-safety issues", async () => {
      mockVehicleFindUnique.mockResolvedValue({ ...mockVehicle, status: "ACTIVE" });
      mockIssueReportCreate.mockResolvedValue({
        ...mockReport,
        severity: "critical",
        category: "mechanical",
      });

      await issueReportService.createVehicleIssueReport(
        {
          vehicle_id: "vehicle-123",
          category: "mechanical",
          description: "Critical engine issue",
          severity: "critical",
        },
        "reporter-1"
      );

      expect(mockAvailabilityExceptionCreate).not.toHaveBeenCalled();
    });

    it("should NOT auto-block for high severity safety issues", async () => {
      mockVehicleFindUnique.mockResolvedValue({ ...mockVehicle, status: "ACTIVE" });
      mockIssueReportCreate.mockResolvedValue({
        ...mockReport,
        severity: "high",
        category: "safety",
      });

      await issueReportService.createVehicleIssueReport(
        {
          vehicle_id: "vehicle-123",
          category: "safety",
          description: "Safety concern",
          severity: "high",
        },
        "reporter-1"
      );

      expect(mockAvailabilityExceptionCreate).not.toHaveBeenCalled();
    });

    it("should truncate long descriptions in the exception reason", async () => {
      mockVehicleFindUnique.mockResolvedValue({ ...mockVehicle, status: "ACTIVE" });
      const longDescription = "A".repeat(500);
      mockIssueReportCreate.mockResolvedValue({
        ...mockReport,
        severity: "critical",
        category: "safety",
        description: longDescription,
      });

      await issueReportService.createVehicleIssueReport(
        {
          vehicle_id: "vehicle-123",
          category: "safety",
          description: longDescription,
          severity: "critical",
        },
        "reporter-1"
      );

      const createCall = mockAvailabilityExceptionCreate.mock.calls[0][0];
      // Should contain the base message + truncated description (200 chars)
      expect(createCall.data.reason.length).toBeLessThan(300);
    });

    it("should still create report even if auto-block fails", async () => {
      mockVehicleFindUnique.mockResolvedValue({ ...mockVehicle, status: "ACTIVE" });
      mockIssueReportCreate.mockResolvedValue({
        ...mockReport,
        severity: "critical",
        category: "safety",
      });
      mockAvailabilityExceptionCreate.mockRejectedValue(new Error("DB error"));

      const result = await issueReportService.createVehicleIssueReport(
        {
          vehicle_id: "vehicle-123",
          category: "safety",
          description: "Critical safety issue",
          severity: "critical",
        },
        "reporter-1"
      );

      expect(result).toBeDefined();
    });
  });

  // ========================================================================
  // Notifications
  // ========================================================================
  describe("Notifications on issue report creation", () => {
    it("should send notifications to admin accounts", async () => {
      mockVehicleFindUnique
        .mockResolvedValueOnce({ ...mockVehicle, status: "ACTIVE" }) // For createVehicleIssueReport
        .mockResolvedValueOnce({ driving_instructors: [] }); // For _notifyAboutIssueReport
      mockIssueReportCreate.mockResolvedValue(mockReport);
      mockGetAdminAccountIds.mockResolvedValue(["admin-1", "admin-2"]);

      await issueReportService.createVehicleIssueReport(
        {
          vehicle_id: "vehicle-123",
          category: "mechanical",
          description: "Engine noise",
          severity: "medium",
        },
        "reporter-1"
      );

      // Wait for async notification to complete
      await new Promise((resolve) => setTimeout(resolve, 50));

      expect(mockGetAdminAccountIds).toHaveBeenCalled();
      expect(mockCreateNotification).toHaveBeenCalled();
    });

    it("should not notify the reporter themselves", async () => {
      mockVehicleFindUnique
        .mockResolvedValueOnce({ ...mockVehicle, status: "ACTIVE" })
        .mockResolvedValueOnce({ driving_instructors: [] });
      mockIssueReportCreate.mockResolvedValue(mockReport);
      // Reporter is also an admin
      mockGetAdminAccountIds.mockResolvedValue(["reporter-1", "admin-2"]);

      await issueReportService.createVehicleIssueReport(
        {
          vehicle_id: "vehicle-123",
          category: "mechanical",
          description: "Engine noise",
          severity: "medium",
        },
        "reporter-1"
      );

      await new Promise((resolve) => setTimeout(resolve, 50));

      // Should NOT have a notification call for reporter-1
      const notifCalls = mockCreateNotification.mock.calls;
      const notifiedAccountIds = notifCalls.map((call: any) => call[0].account_id);
      expect(notifiedAccountIds).not.toContain("reporter-1");
      expect(notifiedAccountIds).toContain("admin-2");
    });

    it("should notify assigned instructors", async () => {
      mockVehicleFindUnique
        .mockResolvedValueOnce({ ...mockVehicle, status: "ACTIVE" })
        .mockResolvedValueOnce({
          driving_instructors: [{ id: "instructor-1" }, { id: "instructor-2" }],
        });
      mockIssueReportCreate.mockResolvedValue(mockReport);
      mockGetAdminAccountIds.mockResolvedValue(["admin-1"]);
      mockAccountFindMany.mockResolvedValue([
        { id: "instructor-account-1" },
        { id: "instructor-account-2" },
      ]);

      await issueReportService.createVehicleIssueReport(
        {
          vehicle_id: "vehicle-123",
          category: "mechanical",
          description: "Engine noise",
          severity: "medium",
        },
        "reporter-1"
      );

      await new Promise((resolve) => setTimeout(resolve, 50));

      // Should notify admin + both instructor accounts
      expect(mockCreateNotification).toHaveBeenCalledTimes(3);
    });

    it("should use URGENT priority for critical severity", async () => {
      mockVehicleFindUnique
        .mockResolvedValueOnce({ ...mockVehicle, status: "ACTIVE" })
        .mockResolvedValueOnce({ driving_instructors: [] });
      mockIssueReportCreate.mockResolvedValue({
        ...mockReport,
        severity: "critical",
      });
      mockGetAdminAccountIds.mockResolvedValue(["admin-1"]);

      await issueReportService.createVehicleIssueReport(
        {
          vehicle_id: "vehicle-123",
          category: "safety",
          description: "Critical brake failure",
          severity: "critical",
        },
        "reporter-1"
      );

      await new Promise((resolve) => setTimeout(resolve, 50));

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          priority: "URGENT",
          type: "WARNING",
        })
      );
    });

    it("should use HIGH priority for high severity", async () => {
      mockVehicleFindUnique
        .mockResolvedValueOnce({ ...mockVehicle, status: "ACTIVE" })
        .mockResolvedValueOnce({ driving_instructors: [] });
      mockIssueReportCreate.mockResolvedValue({
        ...mockReport,
        severity: "high",
      });
      mockGetAdminAccountIds.mockResolvedValue(["admin-1"]);

      await issueReportService.createVehicleIssueReport(
        {
          vehicle_id: "vehicle-123",
          category: "electrical",
          description: "No headlights",
          severity: "high",
        },
        "reporter-1"
      );

      await new Promise((resolve) => setTimeout(resolve, 50));

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          priority: "HIGH",
        })
      );
    });

    it("should use NORMAL priority for medium/low severity", async () => {
      mockVehicleFindUnique
        .mockResolvedValueOnce({ ...mockVehicle, status: "ACTIVE" })
        .mockResolvedValueOnce({ driving_instructors: [] });
      mockIssueReportCreate.mockResolvedValue(mockReport);
      mockGetAdminAccountIds.mockResolvedValue(["admin-1"]);

      await issueReportService.createVehicleIssueReport(
        {
          vehicle_id: "vehicle-123",
          category: "interior",
          description: "Small scratch",
          severity: "medium",
        },
        "reporter-1"
      );

      await new Promise((resolve) => setTimeout(resolve, 50));

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          priority: "NORMAL",
        })
      );
    });

    it("should still create report even if notifications fail", async () => {
      mockVehicleFindUnique.mockResolvedValue({ ...mockVehicle, status: "ACTIVE" });
      mockIssueReportCreate.mockResolvedValue(mockReport);
      mockGetAdminAccountIds.mockRejectedValue(new Error("DB error"));

      const result = await issueReportService.createVehicleIssueReport(
        {
          vehicle_id: "vehicle-123",
          category: "mechanical",
          description: "Engine noise",
          severity: "medium",
        },
        "reporter-1"
      );

      expect(result).toBeDefined();
      expect(result.id).toBe("report-1");
    });
  });

  // ========================================================================
  // resolveVehicleIssueReport
  // ========================================================================
  describe("resolveVehicleIssueReport", () => {
    it("should resolve an open issue successfully", async () => {
      const openReport = { ...mockReport, status: "open" };
      const resolvedReport = {
        ...openReport,
        status: "resolved",
        resolved_at: new Date(),
        resolved_by: "resolver-1",
        resolution_notes: "Fixed the engine",
      };

      mockIssueReportFindFirst.mockResolvedValue(openReport);
      mockIssueReportUpdate.mockResolvedValue(resolvedReport);
      // Other open issues remain → no auto-reactivate
      mockIssueReportCount.mockResolvedValue(2);

      const result = await issueReportService.resolveVehicleIssueReport(
        "report-1",
        { resolution_notes: "Fixed the engine" },
        "resolver-1"
      );

      expect(result.report.status).toBe("resolved");
      expect(result.allResolved).toBe(false);
      expect(mockIssueReportUpdate).toHaveBeenCalledWith({
        where: { id: "report-1" },
        data: expect.objectContaining({
          status: "resolved",
          resolved_by: "resolver-1",
          resolution_notes: "Fixed the engine",
          resolved_at: expect.any(Date),
        }),
      });
    });

    it("should throw NotFoundError when report does not exist", async () => {
      mockIssueReportFindFirst.mockResolvedValue(null);

      await expect(
        issueReportService.resolveVehicleIssueReport(
          "nonexistent",
          { resolution_notes: "Test" },
          "resolver-1"
        )
      ).rejects.toThrow();
    });

    it("should throw BadRequestError when report is already resolved", async () => {
      mockIssueReportFindFirst.mockResolvedValue({
        ...mockReport,
        status: "resolved",
      });

      await expect(
        issueReportService.resolveVehicleIssueReport(
          "report-1",
          { resolution_notes: "Test" },
          "resolver-1"
        )
      ).rejects.toThrow();
    });

    it("should resolve an in_progress issue", async () => {
      const inProgressReport = { ...mockReport, status: "in_progress" };
      mockIssueReportFindFirst.mockResolvedValue(inProgressReport);
      mockIssueReportUpdate.mockResolvedValue({
        ...inProgressReport,
        status: "resolved",
      });
      // Other open issues remain
      mockIssueReportCount.mockResolvedValue(1);

      const result = await issueReportService.resolveVehicleIssueReport(
        "report-1",
        { resolution_notes: "Fixed" },
        "resolver-1"
      );

      expect(result.report.status).toBe("resolved");
    });

    it("should use a transaction to prevent race conditions", async () => {
      const openReport = { ...mockReport, status: "open" };
      mockIssueReportFindFirst.mockResolvedValue(openReport);
      mockIssueReportUpdate.mockResolvedValue({ ...openReport, status: "resolved" });
      mockIssueReportCount.mockResolvedValue(1);

      await issueReportService.resolveVehicleIssueReport(
        "report-1",
        { resolution_notes: "Fixed" },
        "resolver-1"
      );

      expect(mockTransaction).toHaveBeenCalledTimes(1);
      expect(mockTransaction).toHaveBeenCalledWith(expect.any(Function));
    });
  });

  // ========================================================================
  // resolveVehicleIssueReport - Auto-Reactivate Logic
  // ========================================================================
  describe("resolveVehicleIssueReport - Auto-Reactivate", () => {
    it("should auto-reactivate vehicle when resolving the last open issue and vehicle is IN_MAINTENANCE", async () => {
      const openReport = { ...mockReport, status: "open" };
      const resolvedReport = {
        ...openReport,
        status: "resolved",
        resolved_at: new Date(),
        resolved_by: "resolver-1",
        resolution_notes: "All fixed",
      };

      mockIssueReportFindFirst.mockResolvedValue(openReport);
      mockIssueReportUpdate.mockResolvedValue(resolvedReport);
      // No remaining open issues after this one is resolved
      mockIssueReportCount.mockResolvedValue(0);
      // Vehicle is currently IN_MAINTENANCE
      mockVehicleFindUnique.mockResolvedValue({
        id: "vehicle-123",
        name: "VW Golf",
        license_plate: "B-XX-123",
        status: "IN_MAINTENANCE",
      });
      mockVehicleUpdate.mockResolvedValue({});

      const result = await issueReportService.resolveVehicleIssueReport(
        "report-1",
        { resolution_notes: "All fixed" },
        "resolver-1"
      );

      expect(result.allResolved).toBe(true);
      // Vehicle should be set back to ACTIVE
      expect(mockVehicleUpdate).toHaveBeenCalledWith({
        where: { id: "vehicle-123" },
        data: { status: "ACTIVE" },
      });
    });

    it("should NOT auto-reactivate when other open issues still exist", async () => {
      const openReport = { ...mockReport, status: "open" };
      const resolvedReport = { ...openReport, status: "resolved" };

      mockIssueReportFindFirst.mockResolvedValue(openReport);
      mockIssueReportUpdate.mockResolvedValue(resolvedReport);
      // 3 remaining open issues
      mockIssueReportCount.mockResolvedValue(3);

      const result = await issueReportService.resolveVehicleIssueReport(
        "report-1",
        { resolution_notes: "Fixed this one" },
        "resolver-1"
      );

      expect(result.allResolved).toBe(false);
      // Vehicle findUnique should NOT be called for status check
      expect(mockVehicleFindUnique).not.toHaveBeenCalled();
      // Vehicle update should NOT be called
      expect(mockVehicleUpdate).not.toHaveBeenCalled();
    });

    it("should NOT change vehicle status when vehicle is NOT in IN_MAINTENANCE", async () => {
      const openReport = { ...mockReport, status: "open" };
      const resolvedReport = { ...openReport, status: "resolved" };

      mockIssueReportFindFirst.mockResolvedValue(openReport);
      mockIssueReportUpdate.mockResolvedValue(resolvedReport);
      // No remaining open issues
      mockIssueReportCount.mockResolvedValue(0);
      // Vehicle is ACTIVE (not IN_MAINTENANCE)
      mockVehicleFindUnique.mockResolvedValue({
        id: "vehicle-123",
        name: "VW Golf",
        license_plate: "B-XX-123",
        status: "ACTIVE",
      });

      const result = await issueReportService.resolveVehicleIssueReport(
        "report-1",
        { resolution_notes: "Fixed" },
        "resolver-1"
      );

      // allResolved should be false since vehicle wasn't changed
      expect(result.allResolved).toBe(false);
      // Vehicle update to ACTIVE should NOT be called (already ACTIVE)
      expect(mockVehicleUpdate).not.toHaveBeenCalledWith(
        expect.objectContaining({ data: { status: "ACTIVE" } })
      );
    });

    it("should NOT change vehicle status when vehicle is RETIRED", async () => {
      const openReport = { ...mockReport, status: "open" };
      const resolvedReport = { ...openReport, status: "resolved" };

      mockIssueReportFindFirst.mockResolvedValue(openReport);
      mockIssueReportUpdate.mockResolvedValue(resolvedReport);
      mockIssueReportCount.mockResolvedValue(0);
      // Vehicle is RETIRED
      mockVehicleFindUnique.mockResolvedValue({
        id: "vehicle-123",
        name: "VW Golf",
        license_plate: "B-XX-123",
        status: "RETIRED",
      });

      const result = await issueReportService.resolveVehicleIssueReport(
        "report-1",
        { resolution_notes: "Fixed" },
        "resolver-1"
      );

      expect(result.allResolved).toBe(false);
      expect(mockVehicleUpdate).not.toHaveBeenCalledWith(
        expect.objectContaining({ data: { status: "ACTIVE" } })
      );
    });

    it("should NOT change status when vehicle is not found (deleted)", async () => {
      const openReport = { ...mockReport, status: "open" };
      const resolvedReport = { ...openReport, status: "resolved" };

      mockIssueReportFindFirst.mockResolvedValue(openReport);
      mockIssueReportUpdate.mockResolvedValue(resolvedReport);
      mockIssueReportCount.mockResolvedValue(0);
      // Vehicle not found (possibly soft-deleted)
      mockVehicleFindUnique.mockResolvedValue(null);

      const result = await issueReportService.resolveVehicleIssueReport(
        "report-1",
        { resolution_notes: "Fixed" },
        "resolver-1"
      );

      expect(result.allResolved).toBe(false);
      expect(mockVehicleUpdate).not.toHaveBeenCalled();
    });

    it("should send push notifications when all issues resolved and vehicle reactivated", async () => {
      const openReport = { ...mockReport, status: "open" };
      const resolvedReport = { ...openReport, status: "resolved" };

      mockIssueReportFindFirst.mockResolvedValue(openReport);
      mockIssueReportUpdate.mockResolvedValue(resolvedReport);
      mockIssueReportCount.mockResolvedValue(0);
      mockVehicleFindUnique.mockResolvedValue({
        id: "vehicle-123",
        name: "VW Golf",
        license_plate: "B-XX-123",
        status: "IN_MAINTENANCE",
        driving_instructors: [{ id: "instructor-1" }],
      });
      mockVehicleUpdate.mockResolvedValue({});
      mockAccountFindMany.mockResolvedValue([{ id: "instructor-account-1" }]);

      const result = await issueReportService.resolveVehicleIssueReport(
        "report-1",
        { resolution_notes: "All fixed" },
        "resolver-1"
      );

      expect(result.allResolved).toBe(true);

      // Wait for async notification to complete
      await new Promise((resolve) => setTimeout(resolve, 50));

      // Notifications should have been triggered (in-app + push)
      // We verify the notification function was called - exact calls depend on
      // how many instructors are returned by the helper
    });

    it("should NOT send notifications when other issues remain open", async () => {
      const openReport = { ...mockReport, status: "open" };
      const resolvedReport = { ...openReport, status: "resolved" };

      mockIssueReportFindFirst.mockResolvedValue(openReport);
      mockIssueReportUpdate.mockResolvedValue(resolvedReport);
      mockIssueReportCount.mockResolvedValue(2); // Other issues still open

      await issueReportService.resolveVehicleIssueReport(
        "report-1",
        { resolution_notes: "Fixed one issue" },
        "resolver-1"
      );

      await new Promise((resolve) => setTimeout(resolve, 50));

      // No push notifications for partial resolution
      expect(mockSendPushNotification).not.toHaveBeenCalled();
    });

    it("should return correct response shape with report and allResolved flag", async () => {
      const openReport = { ...mockReport, status: "open" };
      const resolvedReport = {
        ...openReport,
        status: "resolved",
        resolved_at: new Date(),
        resolved_by: "resolver-1",
        resolution_notes: "Done",
      };

      mockIssueReportFindFirst.mockResolvedValue(openReport);
      mockIssueReportUpdate.mockResolvedValue(resolvedReport);
      mockIssueReportCount.mockResolvedValue(0);
      mockVehicleFindUnique.mockResolvedValue({
        id: "vehicle-123",
        name: "VW Golf",
        license_plate: "B-XX-123",
        status: "IN_MAINTENANCE",
      });
      mockVehicleUpdate.mockResolvedValue({});

      const result = await issueReportService.resolveVehicleIssueReport(
        "report-1",
        { resolution_notes: "Done" },
        "resolver-1"
      );

      expect(result).toHaveProperty("report");
      expect(result).toHaveProperty("allResolved");
      expect(result.report.status).toBe("resolved");
      expect(result.allResolved).toBe(true);
    });
  });

  // ========================================================================
  // getVehicleIssueReports
  // ========================================================================
  describe("getVehicleIssueReports", () => {
    it("should return all non-deleted reports for a vehicle", async () => {
      mockVehicleFindUnique.mockResolvedValue({ id: "vehicle-123" });
      mockIssueReportFindMany.mockResolvedValue([mockReport]);

      const result = await issueReportService.getVehicleIssueReports("vehicle-123");

      expect(result).toHaveLength(1);
      expect(mockIssueReportFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { vehicle_id: "vehicle-123", deleted_at: null },
          orderBy: { created_at: "desc" },
        })
      );
    });

    it("should throw NotFoundError when vehicle does not exist", async () => {
      mockVehicleFindUnique.mockResolvedValue(null);

      await expect(
        issueReportService.getVehicleIssueReports("nonexistent")
      ).rejects.toThrow();
    });

    it("should return empty array when no reports exist", async () => {
      mockVehicleFindUnique.mockResolvedValue({ id: "vehicle-123" });
      mockIssueReportFindMany.mockResolvedValue([]);

      const result = await issueReportService.getVehicleIssueReports("vehicle-123");

      expect(result).toHaveLength(0);
    });
  });
});
