/**
 * Booking Request Routes Integration Tests
 *
 * Tests the booking request API endpoints for:
 * - CRUD operations on booking requests
 * - Price calculations
 * - Reschedule requests
 * - Admin appointment requests
 * - Permission-based access control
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

// Mock audit log middleware
jest.unstable_mockModule("../../../../src/middleware/auditLogMiddleware.js", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock booking request controllers
const mockCreateRequest = jest.fn((req: any, res: any) => res.status(201).json({ success: true }));
const mockGetRequests = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));
const mockGetRequest = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockCancelRequest = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockApproveRequest = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockRejectRequest = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockGetPendingCount = jest.fn((req: any, res: any) => res.json({ success: true, count: 0 }));
const mockCalculatePrice = jest.fn((req: any, res: any) => res.json({ success: true, data: {} }));
const mockCalculatePriceForStudent = jest.fn((req: any, res: any) => res.json({ success: true, data: {} }));
const mockGetStudentBookingInfo = jest.fn((req: any, res: any) => res.json({ success: true, data: {} }));
const mockGetStudentEligibility = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockGetLessonTypes = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));
const mockGetLessonTypesForStudent = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));

// Reschedule request handlers
const mockCreateReschedule = jest.fn((req: any, res: any) => res.status(201).json({ success: true }));
const mockApproveReschedule = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockRejectReschedule = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockWithdrawReschedule = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockGetStudentReschedules = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));
const mockGetStudentReschedulesCount = jest.fn((req: any, res: any) => res.json({ success: true, count: 0 }));
const mockGetInstructorReschedules = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));
const mockGetInstructorReschedulesCount = jest.fn((req: any, res: any) => res.json({ success: true, count: 0 }));

// Admin request handlers
const mockCreateAdminRequest = jest.fn((req: any, res: any) => res.status(201).json({ success: true }));
const mockApproveAdminInstructor = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockApproveAdminStudent = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockRejectAdminInstructor = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockRejectAdminStudent = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockGetAdminInstructorRequests = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));
const mockGetAdminInstructorCount = jest.fn((req: any, res: any) => res.json({ success: true, count: 0 }));
const mockGetAdminStudentRequests = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));
const mockGetAdminStudentCount = jest.fn((req: any, res: any) => res.json({ success: true, count: 0 }));

jest.unstable_mockModule("../../../../src/controllers/fahrschule/bookingRequestController.js", () => ({
  __esModule: true,
  createBookingRequestHandler: mockCreateRequest,
  getBookingRequestsHandler: mockGetRequests,
  getBookingRequestHandler: mockGetRequest,
  cancelBookingRequestHandler: mockCancelRequest,
  approveBookingRequestHandler: mockApproveRequest,
  rejectBookingRequestHandler: mockRejectRequest,
  getPendingCountHandler: mockGetPendingCount,
  calculatePriceHandler: mockCalculatePrice,
  calculatePriceForStudentHandler: mockCalculatePriceForStudent,
  getStudentBookingInfoHandler: mockGetStudentBookingInfo,
  getStudentEligibilityForInstructorHandler: mockGetStudentEligibility,
  getAvailableLessonTypesHandler: mockGetLessonTypes,
  getAvailableLessonTypesForStudentHandler: mockGetLessonTypesForStudent,
  createRescheduleRequestHandler: mockCreateReschedule,
  approveRescheduleRequestHandler: mockApproveReschedule,
  rejectRescheduleRequestHandler: mockRejectReschedule,
  withdrawRescheduleRequestHandler: mockWithdrawReschedule,
  getStudentRescheduleRequestsHandler: mockGetStudentReschedules,
  getStudentRescheduleRequestsCountHandler: mockGetStudentReschedulesCount,
  getInstructorRescheduleRequestsHandler: mockGetInstructorReschedules,
  getInstructorRescheduleRequestsCountHandler: mockGetInstructorReschedulesCount,
  createAdminAppointmentRequestHandler: mockCreateAdminRequest,
  approveAdminRequestAsInstructorHandler: mockApproveAdminInstructor,
  approveAdminRequestAsStudentHandler: mockApproveAdminStudent,
  rejectAdminRequestAsInstructorHandler: mockRejectAdminInstructor,
  rejectAdminRequestAsStudentHandler: mockRejectAdminStudent,
  getAdminRequestsForInstructorHandler: mockGetAdminInstructorRequests,
  getAdminRequestsCountForInstructorHandler: mockGetAdminInstructorCount,
  getAdminRequestsForStudentHandler: mockGetAdminStudentRequests,
  getAdminRequestsCountForStudentHandler: mockGetAdminStudentCount,
}));

// Mock validators
jest.unstable_mockModule("../../../../src/middleware/validators/fahrschule/booking-request-validation-middleware.js", () => ({
  __esModule: true,
  createBookingRequestValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
  approveBookingRequestValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
  rejectBookingRequestValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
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
    entity_type: "STUDENT",
    entity_id: "student-123",
    permissions: ["BOOK_LESSONS", "CANCEL_LESSONS", "MANAGE_BOOKINGS", "MANAGE_SCHEDULE"],
  };
  next();
});

const mockRequirePermissions = jest.fn(() => (req: any, res: any, next: any) => {
  if (!shouldAllowPermissions) {
    return res.status(403).json({ success: false, message: "Forbidden" });
  }
  next();
});

const mockRequireEntityFilterOrPermission = jest.fn(() => (req: any, res: any, next: any) => {
  if (!shouldAllowPermissions) {
    return res.status(403).json({ success: false, message: "Forbidden" });
  }
  next();
});

jest.unstable_mockModule("../../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: mockAuthenticateAccount,
  requirePermissions: mockRequirePermissions,
  requireEntityFilterOrPermission: mockRequireEntityFilterOrPermission,
}));

describe("Booking Request Routes Integration Tests", () => {
  let app: express.Express;
  let bookingRequestRoutes: any;

  beforeAll(async () => {
    const routeModule = await import("../../../../src/routes/fahrschule/bookingRequestRoutes.js");
    bookingRequestRoutes = routeModule.default;

    app = express();
    app.use(express.json());
    app.use("/api/v1/fahrschule/booking-requests", bookingRequestRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldAuthenticate = true;
    shouldAllowPermissions = true;
  });

  describe("Authentication", () => {
    it("should return 401 for unauthenticated requests", async () => {
      shouldAuthenticate = false;
      await request(app).get("/api/v1/fahrschule/booking-requests").expect(401);
    });
  });

  describe("GET /booking-requests", () => {
    it("should get all booking requests", async () => {
      mockGetRequests.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [{ id: "req-1" }] });
      });

      const response = await request(app).get("/api/v1/fahrschule/booking-requests").expect(200);
      expect(response.body.data).toHaveLength(1);
    });

    it("should return 403 without MANAGE_BOOKINGS permission", async () => {
      shouldAllowPermissions = false;
      await request(app).get("/api/v1/fahrschule/booking-requests").expect(403);
    });
  });

  describe("POST /booking-requests", () => {
    it("should create a new booking request", async () => {
      mockCreateRequest.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: { id: "req-new" } });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/booking-requests")
        .send({ instructor_id: "inst-1", slot: "2024-01-20T09:00:00Z" })
        .expect(201);
      expect(response.body.success).toBe(true);
    });
  });

  describe("GET /booking-requests/:id", () => {
    it("should get a single booking request", async () => {
      mockGetRequest.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "req-123", status: "PENDING" } });
      });

      const response = await request(app).get("/api/v1/fahrschule/booking-requests/req-123").expect(200);
      expect(response.body.data.id).toBe("req-123");
    });
  });

  describe("PATCH /booking-requests/:id/cancel", () => {
    it("should cancel a booking request", async () => {
      mockCancelRequest.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { status: "CANCELLED" } });
      });

      const response = await request(app).patch("/api/v1/fahrschule/booking-requests/req-123/cancel").expect(200);
      expect(response.body.data.status).toBe("CANCELLED");
    });
  });

  describe("PATCH /booking-requests/:id/approve", () => {
    it("should approve a booking request", async () => {
      mockApproveRequest.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { status: "APPROVED" } });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/booking-requests/req-123/approve")
        .send({ vehicle_id: "veh-1" })
        .expect(200);
      expect(response.body.data.status).toBe("APPROVED");
    });
  });

  describe("PATCH /booking-requests/:id/reject", () => {
    it("should reject a booking request", async () => {
      mockRejectRequest.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { status: "REJECTED" } });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/booking-requests/req-123/reject")
        .send({ reason: "Schedule conflict" })
        .expect(200);
      expect(response.body.data.status).toBe("REJECTED");
    });
  });

  describe("Pricing Endpoints", () => {
    it("should calculate price", async () => {
      mockCalculatePrice.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { price: 50, currency: "EUR" } });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/booking-requests/calculate-price")
        .send({ lesson_type: "FAHRSTUNDE", duration: 90 })
        .expect(200);
      expect(response.body.data.price).toBe(50);
    });

    it("should calculate price for student", async () => {
      mockCalculatePriceForStudent.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { price: 45 } });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/booking-requests/calculate-price-for-student")
        .send({ student_id: "student-1" })
        .expect(200);
      expect(response.body.success).toBe(true);
    });
  });

  describe("Student Info Endpoints", () => {
    it("should get student booking info", async () => {
      mockGetStudentBookingInfo.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { restrictions: [], available_classes: [] } });
      });

      const response = await request(app).get("/api/v1/fahrschule/booking-requests/student-info").expect(200);
      expect(response.body.data.restrictions).toBeDefined();
    });

    it("should get student eligibility for instructor", async () => {
      mockGetStudentEligibility.mockImplementation((req: any, res: any) => {
        res.json({ success: true, eligible: true });
      });

      const response = await request(app).get("/api/v1/fahrschule/booking-requests/student-eligibility/student-123").expect(200);
      expect(response.body.eligible).toBe(true);
    });

    it("should get available lesson types", async () => {
      mockGetLessonTypes.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [{ id: "FAHRSTUNDE", name: "Fahrstunde" }] });
      });

      const response = await request(app).get("/api/v1/fahrschule/booking-requests/lesson-types").expect(200);
      expect(response.body.data).toHaveLength(1);
    });
  });

  describe("GET /booking-requests/pending-count", () => {
    it("should get pending count", async () => {
      mockGetPendingCount.mockImplementation((req: any, res: any) => {
        res.json({ success: true, count: 5 });
      });

      const response = await request(app).get("/api/v1/fahrschule/booking-requests/pending-count").expect(200);
      expect(response.body.count).toBe(5);
    });
  });

  describe("Reschedule Requests", () => {
    it("should get student reschedule requests", async () => {
      mockGetStudentReschedules.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [{ id: "reschedule-1" }] });
      });

      const response = await request(app).get("/api/v1/fahrschule/booking-requests/reschedule-requests").expect(200);
      expect(response.body.data).toHaveLength(1);
    });

    it("should create a reschedule request", async () => {
      mockCreateReschedule.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/booking-requests/reschedule")
        .send({ appointment_id: "apt-1", new_time: "2024-01-21T10:00:00Z" })
        .expect(201);
      expect(response.body.success).toBe(true);
    });

    it("should approve reschedule request", async () => {
      mockApproveReschedule.mockImplementation((req: any, res: any) => {
        res.json({ success: true });
      });

      const response = await request(app).patch("/api/v1/fahrschule/booking-requests/req-1/approve-reschedule").expect(200);
      expect(response.body.success).toBe(true);
    });

    it("should reject reschedule request", async () => {
      mockRejectReschedule.mockImplementation((req: any, res: any) => {
        res.json({ success: true });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/booking-requests/req-1/reject-reschedule")
        .send({ reason: "Not available" })
        .expect(200);
      expect(response.body.success).toBe(true);
    });

    it("should withdraw reschedule request", async () => {
      mockWithdrawReschedule.mockImplementation((req: any, res: any) => {
        res.json({ success: true });
      });

      const response = await request(app).patch("/api/v1/fahrschule/booking-requests/req-1/withdraw-reschedule").expect(200);
      expect(response.body.success).toBe(true);
    });
  });

  describe("Admin Appointment Requests", () => {
    it("should create admin appointment request", async () => {
      mockCreateAdminRequest.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/booking-requests/admin")
        .send({ student_id: "student-1", instructor_id: "inst-1" })
        .expect(201);
      expect(response.body.success).toBe(true);
    });

    it("should get admin requests for instructor", async () => {
      mockGetAdminInstructorRequests.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app).get("/api/v1/fahrschule/booking-requests/admin/instructor").expect(200);
      expect(response.body.success).toBe(true);
    });

    it("should approve admin request as instructor", async () => {
      mockApproveAdminInstructor.mockImplementation((req: any, res: any) => {
        res.json({ success: true });
      });

      const response = await request(app).post("/api/v1/fahrschule/booking-requests/admin/req-1/approve-instructor").expect(200);
      expect(response.body.success).toBe(true);
    });

    it("should reject admin request as student", async () => {
      mockRejectAdminStudent.mockImplementation((req: any, res: any) => {
        res.json({ success: true });
      });

      const response = await request(app).post("/api/v1/fahrschule/booking-requests/admin/req-1/reject-student").expect(200);
      expect(response.body.success).toBe(true);
    });
  });

  describe("Response Format", () => {
    it("should return consistent error response format", async () => {
      shouldAuthenticate = false;
      const response = await request(app).get("/api/v1/fahrschule/booking-requests").expect(401);
      expect(response.body).toHaveProperty("success", false);
    });
  });
});
