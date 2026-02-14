/**
 * Analytics Routes Integration Tests
 *
 * Tests the analytics API endpoints for:
 * - Dashboard overview
 * - Student, lesson, instructor, exam analytics
 * - Financial analytics
 * - Vehicle, booking, cancellation analytics
 * - Retention, utilization, test center, compliance analytics
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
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
  default: jest.fn((fn: any) => fn),
}));

// Mock analytics controller
const mockGetOverview = jest.fn((req: any, res: any) => res.json({ success: true, data: {} }));
const mockGetStudentAnalytics = jest.fn((req: any, res: any) => res.json({ success: true, data: {} }));
const mockGetLessonAnalytics = jest.fn((req: any, res: any) => res.json({ success: true, data: {} }));
const mockGetInstructorAnalytics = jest.fn((req: any, res: any) => res.json({ success: true, data: {} }));
const mockGetInstructorOwnAnalytics = jest.fn((req: any, res: any) => res.json({ success: true, data: {} }));
const mockGetExamAnalytics = jest.fn((req: any, res: any) => res.json({ success: true, data: {} }));
const mockGetFinancialAnalytics = jest.fn((req: any, res: any) => res.json({ success: true, data: {} }));
const mockGetVehicleAnalytics = jest.fn((req: any, res: any) => res.json({ success: true, data: {} }));
const mockGetBookingConversionAnalytics = jest.fn((req: any, res: any) => res.json({ success: true, data: {} }));
const mockGetCancellationAnalytics = jest.fn((req: any, res: any) => res.json({ success: true, data: {} }));
const mockGetStudentRetentionAnalytics = jest.fn((req: any, res: any) => res.json({ success: true, data: {} }));
const mockGetInstructorUtilizationAnalytics = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: {} })
);
const mockGetTestCenterAnalytics = jest.fn((req: any, res: any) => res.json({ success: true, data: {} }));
const mockGetDocumentComplianceAnalytics = jest.fn((req: any, res: any) => res.json({ success: true, data: {} }));

jest.unstable_mockModule("../../../../src/controllers/fahrschule/analyticsController.js", () => ({
  __esModule: true,
  getOverview: mockGetOverview,
  getStudentAnalytics: mockGetStudentAnalytics,
  getLessonAnalytics: mockGetLessonAnalytics,
  getInstructorAnalytics: mockGetInstructorAnalytics,
  getInstructorOwnAnalytics: mockGetInstructorOwnAnalytics,
  getExamAnalytics: mockGetExamAnalytics,
  getFinancialAnalytics: mockGetFinancialAnalytics,
  getVehicleAnalytics: mockGetVehicleAnalytics,
  getBookingConversionAnalytics: mockGetBookingConversionAnalytics,
  getCancellationAnalytics: mockGetCancellationAnalytics,
  getStudentRetentionAnalytics: mockGetStudentRetentionAnalytics,
  getInstructorUtilizationAnalytics: mockGetInstructorUtilizationAnalytics,
  getTestCenterAnalytics: mockGetTestCenterAnalytics,
  getDocumentComplianceAnalytics: mockGetDocumentComplianceAnalytics,
}));

// Mock validators
jest.unstable_mockModule("../../../../src/middleware/validators/analytics-validators.js", () => ({
  __esModule: true,
  validateAnalyticsQuery: jest.fn((req: any, res: any, next: any) => next()),
  validateInstructorIdParam: jest.fn((req: any, res: any, next: any) => next()),
}));

// Control flags
let shouldAuthenticate = true;
let shouldAllowPermissions = true;

const mockAuthenticateAccount = jest.fn((req: any, res: any, next: any) => {
  if (!shouldAuthenticate) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }
  req.account = {
    id: "account-123",
    entity_type: "ADMIN",
    entity_id: "admin-123",
    permissions: ["READ_ANALYTICS", "READ_FINANCIAL_ANALYTICS"],
  };
  next();
});

const mockRequirePermissions = jest.fn(
  (permission: string) => (req: any, res: any, next: any) => {
    if (!shouldAllowPermissions) {
      return res.status(403).json({ success: false, message: "Forbidden" });
    }
    next();
  }
);

jest.unstable_mockModule("../../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: mockAuthenticateAccount,
  requirePermissions: mockRequirePermissions,
}));

// Mock RBAC constants
jest.unstable_mockModule("../../../../src/constants/rbac.js", () => ({
  __esModule: true,
  PERMISSIONS: {
    READ_ANALYTICS: "READ_ANALYTICS",
    READ_FINANCIAL_ANALYTICS: "READ_FINANCIAL_ANALYTICS",
  },
}));

describe("Analytics Routes Integration Tests", () => {
  let app: express.Express;
  let analyticsRoutes: any;

  beforeAll(async () => {
    const routeModule = await import("../../../../src/routes/fahrschule/analyticsRoutes.js");
    analyticsRoutes = routeModule.default;

    app = express();
    app.use(express.json());
    app.use("/api/v1/analytics", analyticsRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldAuthenticate = true;
    shouldAllowPermissions = true;
  });

  describe("Authentication", () => {
    it("should return 401 for unauthenticated requests to overview", async () => {
      shouldAuthenticate = false;
      await request(app)
        .get("/api/v1/analytics/overview")
        .query({ start_date: "2024-01-01", end_date: "2024-01-31" })
        .expect(401);
    });

    it("should allow authenticated requests", async () => {
      const response = await request(app)
        .get("/api/v1/analytics/overview")
        .query({ start_date: "2024-01-01", end_date: "2024-01-31" })
        .expect(200);
      expect(response.body.success).toBe(true);
    });
  });

  describe("Authorization", () => {
    it("should return 403 for users without READ_ANALYTICS permission", async () => {
      shouldAllowPermissions = false;
      await request(app)
        .get("/api/v1/analytics/overview")
        .query({ start_date: "2024-01-01", end_date: "2024-01-31" })
        .expect(403);
    });

    it("should return 403 for financial analytics without READ_FINANCIAL_ANALYTICS", async () => {
      shouldAllowPermissions = false;
      await request(app)
        .get("/api/v1/analytics/financial")
        .query({ start_date: "2024-01-01", end_date: "2024-01-31" })
        .expect(403);
    });
  });

  describe("GET /analytics/overview", () => {
    it("should get dashboard overview analytics", async () => {
      const mockData = {
        total_students: 150,
        active_lessons: 45,
        total_revenue: 25000,
      };
      mockGetOverview.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app)
        .get("/api/v1/analytics/overview")
        .query({ start_date: "2024-01-01", end_date: "2024-01-31" })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.total_students).toBe(150);
    });
  });

  describe("GET /analytics/students", () => {
    it("should get student analytics", async () => {
      const mockData = {
        new_students: 20,
        completed_training: 15,
        pass_rate: 0.85,
      };
      mockGetStudentAnalytics.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app)
        .get("/api/v1/analytics/students")
        .query({ start_date: "2024-01-01", end_date: "2024-01-31" })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.pass_rate).toBe(0.85);
    });
  });

  describe("GET /analytics/lessons", () => {
    it("should get lesson analytics", async () => {
      const mockData = {
        total_lessons: 200,
        completed: 180,
        cancelled: 20,
      };
      mockGetLessonAnalytics.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app)
        .get("/api/v1/analytics/lessons")
        .query({ start_date: "2024-01-01", end_date: "2024-01-31" })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.total_lessons).toBe(200);
    });
  });

  describe("GET /analytics/instructors", () => {
    it("should get all instructors analytics", async () => {
      const mockData = {
        total_instructors: 10,
        average_lessons_per_instructor: 20,
      };
      mockGetInstructorAnalytics.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app)
        .get("/api/v1/analytics/instructors")
        .query({ start_date: "2024-01-01", end_date: "2024-01-31" })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.total_instructors).toBe(10);
    });
  });

  describe("GET /analytics/instructors/:instructorId", () => {
    it("should get single instructor analytics", async () => {
      const mockData = {
        instructor_id: "inst-123",
        lessons_completed: 50,
        student_count: 15,
      };
      mockGetInstructorOwnAnalytics.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app)
        .get("/api/v1/analytics/instructors/inst-123")
        .query({ start_date: "2024-01-01", end_date: "2024-01-31" })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.instructor_id).toBe("inst-123");
    });
  });

  describe("GET /analytics/exams", () => {
    it("should get exam analytics", async () => {
      const mockData = {
        total_exams: 50,
        passed: 42,
        failed: 8,
        pass_rate: 0.84,
      };
      mockGetExamAnalytics.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app)
        .get("/api/v1/analytics/exams")
        .query({ start_date: "2024-01-01", end_date: "2024-01-31" })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.pass_rate).toBe(0.84);
    });
  });

  describe("GET /analytics/financial", () => {
    it("should get financial analytics", async () => {
      const mockData = {
        total_revenue: 50000,
        outstanding_invoices: 5000,
        payment_rate: 0.90,
      };
      mockGetFinancialAnalytics.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app)
        .get("/api/v1/analytics/financial")
        .query({ start_date: "2024-01-01", end_date: "2024-01-31" })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.total_revenue).toBe(50000);
    });
  });

  describe("GET /analytics/vehicles", () => {
    it("should get vehicle analytics", async () => {
      const mockData = {
        total_vehicles: 8,
        utilization_rate: 0.75,
        maintenance_due: 2,
      };
      mockGetVehicleAnalytics.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app)
        .get("/api/v1/analytics/vehicles")
        .query({ start_date: "2024-01-01", end_date: "2024-01-31" })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.total_vehicles).toBe(8);
    });
  });

  describe("GET /analytics/bookings", () => {
    it("should get booking conversion analytics", async () => {
      const mockData = {
        total_bookings: 100,
        confirmed: 85,
        conversion_rate: 0.85,
      };
      mockGetBookingConversionAnalytics.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app)
        .get("/api/v1/analytics/bookings")
        .query({ start_date: "2024-01-01", end_date: "2024-01-31" })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.conversion_rate).toBe(0.85);
    });
  });

  describe("GET /analytics/cancellations", () => {
    it("should get cancellation analytics", async () => {
      const mockData = {
        total_cancellations: 25,
        by_student: 18,
        by_instructor: 7,
      };
      mockGetCancellationAnalytics.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app)
        .get("/api/v1/analytics/cancellations")
        .query({ start_date: "2024-01-01", end_date: "2024-01-31" })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.total_cancellations).toBe(25);
    });
  });

  describe("GET /analytics/retention", () => {
    it("should get student retention analytics", async () => {
      const mockData = {
        retention_rate: 0.92,
        churned_students: 8,
        active_students: 100,
      };
      mockGetStudentRetentionAnalytics.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app)
        .get("/api/v1/analytics/retention")
        .query({ start_date: "2024-01-01", end_date: "2024-01-31" })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.retention_rate).toBe(0.92);
    });
  });

  describe("GET /analytics/utilization", () => {
    it("should get instructor utilization analytics", async () => {
      const mockData = {
        average_utilization: 0.78,
        peak_hours: ["09:00", "14:00"],
      };
      mockGetInstructorUtilizationAnalytics.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app)
        .get("/api/v1/analytics/utilization")
        .query({ start_date: "2024-01-01", end_date: "2024-01-31" })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.average_utilization).toBe(0.78);
    });
  });

  describe("GET /analytics/test-centers", () => {
    it("should get test center performance analytics", async () => {
      const mockData = {
        total_centers: 5,
        average_pass_rate: 0.82,
        top_performer: "TUV Berlin",
      };
      mockGetTestCenterAnalytics.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app)
        .get("/api/v1/analytics/test-centers")
        .query({ start_date: "2024-01-01", end_date: "2024-01-31" })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.total_centers).toBe(5);
    });
  });

  describe("GET /analytics/compliance", () => {
    it("should get document compliance analytics", async () => {
      const mockData = {
        compliance_rate: 0.95,
        missing_documents: 12,
        expiring_soon: 8,
      };
      mockGetDocumentComplianceAnalytics.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app)
        .get("/api/v1/analytics/compliance")
        .query({ start_date: "2024-01-01", end_date: "2024-01-31" })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.compliance_rate).toBe(0.95);
    });
  });

  describe("Response Format", () => {
    it("should return consistent error response format for auth failures", async () => {
      shouldAuthenticate = false;
      const response = await request(app)
        .get("/api/v1/analytics/overview")
        .query({ start_date: "2024-01-01", end_date: "2024-01-31" })
        .expect(401);

      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });

    it("should return consistent error response format for permission failures", async () => {
      shouldAllowPermissions = false;
      const response = await request(app)
        .get("/api/v1/analytics/overview")
        .query({ start_date: "2024-01-01", end_date: "2024-01-31" })
        .expect(403);

      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });
  });
});