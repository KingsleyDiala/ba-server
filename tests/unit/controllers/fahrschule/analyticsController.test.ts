import { jest, describe, it, expect, beforeAll, beforeEach, afterAll } from "@jest/globals";
import type { Request, Response, NextFunction } from "express";

// Silence console.warn and console.error during tests
const originalWarn = console.warn;
const originalError = console.error;
beforeAll(() => {
  console.warn = jest.fn();
  console.error = jest.fn();
});
afterAll(() => {
  console.warn = originalWarn;
  console.error = originalError;
});

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock the analytics service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/analytics-service.js", () => ({
  __esModule: true,
  getBookingConversionAnalytics: jest.fn() as jest.Mock<any>,
  getCancellationAnalytics: jest.fn() as jest.Mock<any>,
  getStudentRetentionAnalytics: jest.fn() as jest.Mock<any>,
  getInstructorUtilizationAnalytics: jest.fn() as jest.Mock<any>,
  getTestCenterAnalytics: jest.fn() as jest.Mock<any>,
  getDocumentComplianceAnalytics: jest.fn() as jest.Mock<any>,
  getOverviewAnalytics: jest.fn() as jest.Mock<any>,
  getStudentAnalytics: jest.fn() as jest.Mock<any>,
  getLessonAnalytics: jest.fn() as jest.Mock<any>,
  getInstructorAnalytics: jest.fn() as jest.Mock<any>,
  getInstructorOwnAnalytics: jest.fn() as jest.Mock<any>,
  getExamAnalytics: jest.fn() as jest.Mock<any>,
  getFinancialAnalytics: jest.fn() as jest.Mock<any>,
  getVehicleAnalytics: jest.fn() as jest.Mock<any>,
}));

// Helper to create mock request/response
function createMockReqRes(
  overrides: {
    params?: Record<string, string>;
    query?: Record<string, string>;
    body?: Record<string, any>;
  } = {}
) {
  const req = {
    params: overrides.params || {},
    query: overrides.query || {},
    body: overrides.body || {},
    ip: "127.0.0.1",
    get: jest.fn().mockReturnValue("test-user-agent"),
    headers: { "accept-language": "de" },
  } as unknown as Request;

  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
    send: jest.fn().mockReturnThis(),
  } as unknown as Response;

  const next = jest.fn() as NextFunction;

  return { req, res, next };
}

// ============================================================================
// Analytics Controller Tests
// ============================================================================

describe("Analytics Controller", () => {
  let analyticsService: any;
  let controller: any;

  const defaultQueryParams = {
    start_date: "2025-01-01",
    end_date: "2025-01-31",
    branch_id: "branch-1",
    granularity: "daily",
  };

  const mockOverviewData = {
    totalStudents: 150,
    activeStudents: 120,
    totalLessons: 500,
    completionRate: 0.85,
  };

  const mockStudentData = {
    newRegistrations: 25,
    completedTraining: 15,
    dropouts: 3,
    averageProgress: 0.65,
  };

  const mockLessonData = {
    totalLessons: 500,
    completedLessons: 450,
    cancelledLessons: 30,
    rescheduledLessons: 20,
  };

  const mockInstructorData = [
    { id: "instructor-1", name: "Max Mustermann", totalLessons: 100, rating: 4.5 },
    { id: "instructor-2", name: "Anna Schmidt", totalLessons: 85, rating: 4.8 },
  ];

  beforeEach(async () => {
    jest.clearAllMocks();
    analyticsService = await import("../../../../src/services/db/fahrschule/analytics-service.js");
    controller = await import("../../../../src/controllers/fahrschule/analyticsController.js");
  });

  // ==========================================================================
  // GET /analytics/overview
  // ==========================================================================

  describe("getOverview", () => {
    it("should return overview analytics with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        query: defaultQueryParams,
      });

      (analyticsService.getOverviewAnalytics as jest.Mock).mockResolvedValue(mockOverviewData);

      await controller.getOverview(req, res, next);

      expect(analyticsService.getOverviewAnalytics).toHaveBeenCalledWith({
        startDate: new Date("2025-01-01"),
        endDate: new Date("2025-01-31"),
        branchId: "branch-1",
        granularity: "daily",
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockOverviewData,
      });
      expect(next).not.toHaveBeenCalled();
    });

    it("should use default granularity when not provided", async () => {
      const { req, res, next } = createMockReqRes({
        query: {
          start_date: "2025-01-01",
          end_date: "2025-01-31",
        },
      });

      (analyticsService.getOverviewAnalytics as jest.Mock).mockResolvedValue(mockOverviewData);

      await controller.getOverview(req, res, next);

      expect(analyticsService.getOverviewAnalytics).toHaveBeenCalledWith({
        startDate: new Date("2025-01-01"),
        endDate: new Date("2025-01-31"),
        branchId: undefined,
        granularity: "daily",
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        query: defaultQueryParams,
      });
      const error = new Error("Database error");

      (analyticsService.getOverviewAnalytics as jest.Mock).mockRejectedValue(error);

      await controller.getOverview(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /analytics/students
  // ==========================================================================

  describe("getStudentAnalytics", () => {
    it("should return student analytics with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        query: defaultQueryParams,
      });

      (analyticsService.getStudentAnalytics as jest.Mock).mockResolvedValue(mockStudentData);

      await controller.getStudentAnalytics(req, res, next);

      expect(analyticsService.getStudentAnalytics).toHaveBeenCalledTimes(1);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockStudentData,
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        query: defaultQueryParams,
      });
      const error = new Error("Service error");

      (analyticsService.getStudentAnalytics as jest.Mock).mockRejectedValue(error);

      await controller.getStudentAnalytics(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /analytics/lessons
  // ==========================================================================

  describe("getLessonAnalytics", () => {
    it("should return lesson analytics with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        query: defaultQueryParams,
      });

      (analyticsService.getLessonAnalytics as jest.Mock).mockResolvedValue(mockLessonData);

      await controller.getLessonAnalytics(req, res, next);

      expect(analyticsService.getLessonAnalytics).toHaveBeenCalledTimes(1);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockLessonData,
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        query: defaultQueryParams,
      });
      const error = new Error("Lesson analytics error");

      (analyticsService.getLessonAnalytics as jest.Mock).mockRejectedValue(error);

      await controller.getLessonAnalytics(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /analytics/instructors
  // ==========================================================================

  describe("getInstructorAnalytics", () => {
    it("should return instructor analytics with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        query: defaultQueryParams,
      });

      (analyticsService.getInstructorAnalytics as jest.Mock).mockResolvedValue(mockInstructorData);

      await controller.getInstructorAnalytics(req, res, next);

      expect(analyticsService.getInstructorAnalytics).toHaveBeenCalledTimes(1);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockInstructorData,
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        query: defaultQueryParams,
      });
      const error = new Error("Instructor analytics error");

      (analyticsService.getInstructorAnalytics as jest.Mock).mockRejectedValue(error);

      await controller.getInstructorAnalytics(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /analytics/instructors/:instructorId
  // ==========================================================================

  describe("getInstructorOwnAnalytics", () => {
    const mockSingleInstructorData = {
      totalLessons: 100,
      completedLessons: 95,
      averageRating: 4.5,
      totalStudents: 25,
    };

    it("should return single instructor analytics with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1" },
        query: defaultQueryParams,
      });

      (analyticsService.getInstructorOwnAnalytics as jest.Mock).mockResolvedValue(
        mockSingleInstructorData
      );

      await controller.getInstructorOwnAnalytics(req, res, next);

      expect(analyticsService.getInstructorOwnAnalytics).toHaveBeenCalledWith("instructor-1", {
        startDate: new Date("2025-01-01"),
        endDate: new Date("2025-01-31"),
        branchId: "branch-1",
        granularity: "daily",
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockSingleInstructorData,
      });
    });

    it("should call next with error when instructor not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "non-existent" },
        query: defaultQueryParams,
      });
      const error = new Error("Instructor not found");

      (analyticsService.getInstructorOwnAnalytics as jest.Mock).mockRejectedValue(error);

      await controller.getInstructorOwnAnalytics(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /analytics/exams
  // ==========================================================================

  describe("getExamAnalytics", () => {
    const mockExamData = {
      totalExams: 50,
      passedExams: 40,
      failedExams: 10,
      passRate: 0.8,
    };

    it("should return exam analytics with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        query: defaultQueryParams,
      });

      (analyticsService.getExamAnalytics as jest.Mock).mockResolvedValue(mockExamData);

      await controller.getExamAnalytics(req, res, next);

      expect(analyticsService.getExamAnalytics).toHaveBeenCalledTimes(1);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockExamData,
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        query: defaultQueryParams,
      });
      const error = new Error("Exam analytics error");

      (analyticsService.getExamAnalytics as jest.Mock).mockRejectedValue(error);

      await controller.getExamAnalytics(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /analytics/financial
  // ==========================================================================

  describe("getFinancialAnalytics", () => {
    const mockFinancialData = {
      totalRevenue: 50000,
      totalExpenses: 30000,
      netProfit: 20000,
      outstandingPayments: 5000,
    };

    it("should return financial analytics with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        query: defaultQueryParams,
      });

      (analyticsService.getFinancialAnalytics as jest.Mock).mockResolvedValue(mockFinancialData);

      await controller.getFinancialAnalytics(req, res, next);

      expect(analyticsService.getFinancialAnalytics).toHaveBeenCalledTimes(1);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockFinancialData,
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        query: defaultQueryParams,
      });
      const error = new Error("Financial analytics error");

      (analyticsService.getFinancialAnalytics as jest.Mock).mockRejectedValue(error);

      await controller.getFinancialAnalytics(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /analytics/vehicles
  // ==========================================================================

  describe("getVehicleAnalytics", () => {
    const mockVehicleData = {
      totalVehicles: 10,
      activeVehicles: 8,
      utilizationRate: 0.75,
      maintenanceDue: 2,
    };

    it("should return vehicle analytics with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        query: defaultQueryParams,
      });

      (analyticsService.getVehicleAnalytics as jest.Mock).mockResolvedValue(mockVehicleData);

      await controller.getVehicleAnalytics(req, res, next);

      expect(analyticsService.getVehicleAnalytics).toHaveBeenCalledTimes(1);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockVehicleData,
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        query: defaultQueryParams,
      });
      const error = new Error("Vehicle analytics error");

      (analyticsService.getVehicleAnalytics as jest.Mock).mockRejectedValue(error);

      await controller.getVehicleAnalytics(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /analytics/bookings
  // ==========================================================================

  describe("getBookingConversionAnalytics", () => {
    const mockBookingData = {
      totalRequests: 200,
      approvedRequests: 150,
      rejectedRequests: 30,
      pendingRequests: 20,
      conversionRate: 0.75,
    };

    it("should return booking conversion analytics with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        query: defaultQueryParams,
      });

      (analyticsService.getBookingConversionAnalytics as jest.Mock).mockResolvedValue(
        mockBookingData
      );

      await controller.getBookingConversionAnalytics(req, res, next);

      expect(analyticsService.getBookingConversionAnalytics).toHaveBeenCalledTimes(1);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockBookingData,
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        query: defaultQueryParams,
      });
      const error = new Error("Booking analytics error");

      (analyticsService.getBookingConversionAnalytics as jest.Mock).mockRejectedValue(error);

      await controller.getBookingConversionAnalytics(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /analytics/cancellations
  // ==========================================================================

  describe("getCancellationAnalytics", () => {
    const mockCancellationData = {
      totalCancellations: 50,
      studentCancellations: 30,
      instructorCancellations: 15,
      systemCancellations: 5,
      cancellationRate: 0.1,
    };

    it("should return cancellation analytics with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        query: defaultQueryParams,
      });

      (analyticsService.getCancellationAnalytics as jest.Mock).mockResolvedValue(
        mockCancellationData
      );

      await controller.getCancellationAnalytics(req, res, next);

      expect(analyticsService.getCancellationAnalytics).toHaveBeenCalledTimes(1);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockCancellationData,
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        query: defaultQueryParams,
      });
      const error = new Error("Cancellation analytics error");

      (analyticsService.getCancellationAnalytics as jest.Mock).mockRejectedValue(error);

      await controller.getCancellationAnalytics(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /analytics/retention
  // ==========================================================================

  describe("getStudentRetentionAnalytics", () => {
    const mockRetentionData = {
      retentionRate: 0.85,
      churnRate: 0.15,
      averageDuration: 180,
      activeStudents: 120,
    };

    it("should return student retention analytics with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        query: defaultQueryParams,
      });

      (analyticsService.getStudentRetentionAnalytics as jest.Mock).mockResolvedValue(
        mockRetentionData
      );

      await controller.getStudentRetentionAnalytics(req, res, next);

      expect(analyticsService.getStudentRetentionAnalytics).toHaveBeenCalledTimes(1);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockRetentionData,
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        query: defaultQueryParams,
      });
      const error = new Error("Retention analytics error");

      (analyticsService.getStudentRetentionAnalytics as jest.Mock).mockRejectedValue(error);

      await controller.getStudentRetentionAnalytics(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /analytics/utilization
  // ==========================================================================

  describe("getInstructorUtilizationAnalytics", () => {
    const mockUtilizationData = {
      averageUtilization: 0.75,
      peakHours: ["09:00", "14:00", "16:00"],
      underutilizedInstructors: 2,
      overutilizedInstructors: 1,
    };

    it("should return instructor utilization analytics with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        query: defaultQueryParams,
      });

      (analyticsService.getInstructorUtilizationAnalytics as jest.Mock).mockResolvedValue(
        mockUtilizationData
      );

      await controller.getInstructorUtilizationAnalytics(req, res, next);

      expect(analyticsService.getInstructorUtilizationAnalytics).toHaveBeenCalledTimes(1);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockUtilizationData,
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        query: defaultQueryParams,
      });
      const error = new Error("Utilization analytics error");

      (analyticsService.getInstructorUtilizationAnalytics as jest.Mock).mockRejectedValue(error);

      await controller.getInstructorUtilizationAnalytics(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /analytics/test-centers
  // ==========================================================================

  describe("getTestCenterAnalytics", () => {
    const mockTestCenterData = {
      totalTestCenters: 5,
      totalTests: 100,
      passRateByCenter: [
        { center: "TÜV Rheinland", passRate: 0.82 },
        { center: "DEKRA", passRate: 0.78 },
      ],
    };

    it("should return test center analytics with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        query: defaultQueryParams,
      });

      (analyticsService.getTestCenterAnalytics as jest.Mock).mockResolvedValue(mockTestCenterData);

      await controller.getTestCenterAnalytics(req, res, next);

      expect(analyticsService.getTestCenterAnalytics).toHaveBeenCalledTimes(1);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockTestCenterData,
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        query: defaultQueryParams,
      });
      const error = new Error("Test center analytics error");

      (analyticsService.getTestCenterAnalytics as jest.Mock).mockRejectedValue(error);

      await controller.getTestCenterAnalytics(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /analytics/compliance
  // ==========================================================================

  describe("getDocumentComplianceAnalytics", () => {
    const mockComplianceData = {
      totalStudents: 150,
      compliantStudents: 120,
      complianceRate: 0.8,
      missingDocuments: [
        { type: "ID", count: 15 },
        { type: "Medical Certificate", count: 10 },
      ],
    };

    it("should return document compliance analytics with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        query: defaultQueryParams,
      });

      (analyticsService.getDocumentComplianceAnalytics as jest.Mock).mockResolvedValue(
        mockComplianceData
      );

      await controller.getDocumentComplianceAnalytics(req, res, next);

      expect(analyticsService.getDocumentComplianceAnalytics).toHaveBeenCalledTimes(1);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockComplianceData,
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        query: defaultQueryParams,
      });
      const error = new Error("Compliance analytics error");

      (analyticsService.getDocumentComplianceAnalytics as jest.Mock).mockRejectedValue(error);

      await controller.getDocumentComplianceAnalytics(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // Parameter Parsing Tests
  // ==========================================================================

  describe("Parameter Parsing", () => {
    it("should handle monthly granularity", async () => {
      const { req, res, next } = createMockReqRes({
        query: {
          start_date: "2025-01-01",
          end_date: "2025-12-31",
          granularity: "monthly",
        },
      });

      (analyticsService.getOverviewAnalytics as jest.Mock).mockResolvedValue(mockOverviewData);

      await controller.getOverview(req, res, next);

      expect(analyticsService.getOverviewAnalytics).toHaveBeenCalledWith({
        startDate: new Date("2025-01-01"),
        endDate: new Date("2025-12-31"),
        branchId: undefined,
        granularity: "monthly",
      });
    });

    it("should handle weekly granularity", async () => {
      const { req, res, next } = createMockReqRes({
        query: {
          start_date: "2025-01-01",
          end_date: "2025-01-31",
          granularity: "weekly",
        },
      });

      (analyticsService.getOverviewAnalytics as jest.Mock).mockResolvedValue(mockOverviewData);

      await controller.getOverview(req, res, next);

      expect(analyticsService.getOverviewAnalytics).toHaveBeenCalledWith({
        startDate: new Date("2025-01-01"),
        endDate: new Date("2025-01-31"),
        branchId: undefined,
        granularity: "weekly",
      });
    });
  });
});
