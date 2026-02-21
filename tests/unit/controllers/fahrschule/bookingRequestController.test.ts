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
  default: jest.fn((fn) => fn),
}));

// Mock the booking request service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/bookingRequest.js", () => ({
  __esModule: true,
  createBookingRequest: jest.fn() as jest.Mock<any>,
  getBookingRequests: jest.fn() as jest.Mock<any>,
  getBookingRequestById: jest.fn() as jest.Mock<any>,
  cancelBookingRequest: jest.fn() as jest.Mock<any>,
  approveBookingRequest: jest.fn() as jest.Mock<any>,
  rejectBookingRequest: jest.fn() as jest.Mock<any>,
  getPendingRequestsCount: jest.fn() as jest.Mock<any>,
  createLessonOffer: jest.fn() as jest.Mock<any>,
  acceptLessonOffer: jest.fn() as jest.Mock<any>,
  declineLessonOffer: jest.fn() as jest.Mock<any>,
  getStudentLessonOffers: jest.fn() as jest.Mock<any>,
  getStudentLessonOffersCount: jest.fn() as jest.Mock<any>,
  getInstructorLessonOffers: jest.fn() as jest.Mock<any>,
  createRescheduleRequest: jest.fn() as jest.Mock<any>,
  approveRescheduleRequest: jest.fn() as jest.Mock<any>,
  rejectRescheduleRequest: jest.fn() as jest.Mock<any>,
  withdrawRescheduleRequest: jest.fn() as jest.Mock<any>,
  getStudentRescheduleRequests: jest.fn() as jest.Mock<any>,
  getStudentRescheduleRequestsCount: jest.fn() as jest.Mock<any>,
  getInstructorRescheduleRequests: jest.fn() as jest.Mock<any>,
  getInstructorRescheduleRequestsCount: jest.fn() as jest.Mock<any>,
  createAdminAppointmentRequest: jest.fn() as jest.Mock<any>,
  approveAdminRequest: jest.fn() as jest.Mock<any>,
  rejectAdminRequest: jest.fn() as jest.Mock<any>,
  getAdminRequestsForInstructor: jest.fn() as jest.Mock<any>,
  getAdminRequestsCountForInstructor: jest.fn() as jest.Mock<any>,
  getAdminRequestsForStudent: jest.fn() as jest.Mock<any>,
  getAdminRequestsCountForStudent: jest.fn() as jest.Mock<any>,
}));

// Mock the booking pricing service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/bookingPricing.js", () => ({
  __esModule: true,
  calculateBookingPrice: jest.fn() as jest.Mock<any>,
  getStudentBookingInfo: jest.fn() as jest.Mock<any>,
  getAvailableLessonTypes: jest.fn() as jest.Mock<any>,
}));

// Mock translation helpers
jest.unstable_mockModule("../../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn(() => "en"),
  createResponseMessages: jest.fn(() => ({
    general: {
      dataSaved: () => "Data saved successfully",
      dataDeleted: () => "Data deleted successfully",
    },
    error: {
      auth: {
        authenticationRequired: () => "Authentication required",
      },
      general: (key: string) => `Error: ${key}`,
    },
  })),
  createTranslationHelpers: jest.fn(() => ({
    tSuccess: (key: string) => `Success: ${key}`,
    tError: (key: string) => `Error: ${key}`,
  })),
}));

// Mock logger
jest.unstable_mockModule("../../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

// Helper to create mock request/response
function createMockReqRes(overrides: {
  account?: { id?: string; entity_id?: string };
  params?: Record<string, string>;
  query?: Record<string, string>;
  body?: Record<string, any>;
  headers?: Record<string, string>;
} = {}) {
  const req = {
    params: overrides.params || {},
    query: overrides.query || {},
    body: overrides.body || {},
    account: overrides.account || { id: "account-1", entity_id: "student-1" },
    headers: overrides.headers || {},
    ip: "127.0.0.1",
    get: jest.fn().mockReturnValue("test-user-agent"),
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
// Booking Request Controller Tests
// ============================================================================

describe("Booking Request Controller", () => {
  let bookingService: any;
  let pricingService: any;
  let controller: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    bookingService = await import("../../../../src/services/db/fahrschule/bookingRequest.js");
    pricingService = await import("../../../../src/services/db/fahrschule/bookingPricing.js");
    controller = await import("../../../../src/controllers/fahrschule/bookingRequestController.js");
  });

  // ==========================================================================
  // createBookingRequestHandler
  // ==========================================================================

  describe("createBookingRequestHandler", () => {
    it("should create a booking request successfully", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1", entity_id: "student-1" },
        body: {
          instructor_id: "instructor-1",
          class_id: "class-1",
          product_id: "product-1",
          lesson_type: "NORMAL",
          requested_start: "2025-01-20T10:00:00Z",
          requested_end: "2025-01-20T11:00:00Z",
          pickup_location: "Test Location",
          notes: "Test notes",
          price: 50,
        },
      });

      const mockBookingRequest = {
        id: "booking-1",
        student_id: "student-1",
        instructor_id: "instructor-1",
        status: "PENDING",
      };

      (bookingService.createBookingRequest as jest.Mock<any>).mockResolvedValue(mockBookingRequest);

      await controller.createBookingRequestHandler(req, res, next);

      expect(bookingService.createBookingRequest).toHaveBeenCalledWith({
        student_id: "student-1",
        instructor_id: "instructor-1",
        class_id: "class-1",
        product_id: "product-1",
        lesson_type: "NORMAL",
        requested_start: expect.any(Date),
        requested_end: expect.any(Date),
        pickup_location: "Test Location",
        notes: "Test notes",
        price: 50,
      });
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockBookingRequest,
        })
      );
    });

    it("should return 401 when student is not authenticated", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1" },
      });

      await controller.createBookingRequestHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
        })
      );
    });

    it("should return 409 for booking window conflict", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1", entity_id: "student-1" },
        body: {
          instructor_id: "instructor-1",
          class_id: "class-1",
          requested_start: "2025-01-20T10:00:00Z",
          requested_end: "2025-01-20T11:00:00Z",
        },
      });

      (bookingService.createBookingRequest as jest.Mock<any>).mockRejectedValue(
        new Error("Outside of booking window")
      );

      await controller.createBookingRequestHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(409);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          message: "Outside of booking window",
        })
      );
    });

    it("should return 409 when appointment already exists", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1", entity_id: "student-1" },
        body: {
          instructor_id: "instructor-1",
          class_id: "class-1",
          requested_start: "2025-01-20T10:00:00Z",
          requested_end: "2025-01-20T11:00:00Z",
        },
      });

      (bookingService.createBookingRequest as jest.Mock<any>).mockRejectedValue(
        new Error("appointment already exists for this time slot")
      );

      await controller.createBookingRequestHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(409);
    });

    it("should call next for unexpected errors", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1", entity_id: "student-1" },
        body: {
          instructor_id: "instructor-1",
          class_id: "class-1",
          requested_start: "2025-01-20T10:00:00Z",
          requested_end: "2025-01-20T11:00:00Z",
        },
      });

      const unexpectedError = new Error("Database connection failed");
      (bookingService.createBookingRequest as jest.Mock<any>).mockRejectedValue(unexpectedError);

      await controller.createBookingRequestHandler(req, res, next);

      expect(next).toHaveBeenCalledWith(unexpectedError);
    });
  });

  // ==========================================================================
  // getBookingRequestsHandler
  // ==========================================================================

  describe("getBookingRequestsHandler", () => {
    it("should return booking requests with pagination", async () => {
      const { req, res, next } = createMockReqRes({
        query: {
          student_id: "student-1",
          page: "1",
          limit: "10",
        },
      });

      const mockResult = {
        data: [
          { id: "booking-1", status: "PENDING" },
          { id: "booking-2", status: "APPROVED" },
        ],
        total: 2,
      };

      (bookingService.getBookingRequests as jest.Mock<any>).mockResolvedValue(mockResult);

      await controller.getBookingRequestsHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockResult.data,
          pagination: expect.objectContaining({
            total: 2,
            page: 1,
            limit: 10,
          }),
        })
      );
    });

    it("should parse comma-separated status filter", async () => {
      const { req, res, next } = createMockReqRes({
        query: {
          status: "PENDING,APPROVED",
          page: "1",
          limit: "20",
        },
      });

      (bookingService.getBookingRequests as jest.Mock<any>).mockResolvedValue({
        data: [],
        total: 0,
      });

      await controller.getBookingRequestsHandler(req, res, next);

      expect(bookingService.getBookingRequests).toHaveBeenCalledWith(
        expect.objectContaining({
          status: ["PENDING", "APPROVED"],
        }),
        expect.any(Object)
      );
    });

    it("should handle date filters", async () => {
      const { req, res, next } = createMockReqRes({
        query: {
          start_date: "2025-01-01",
          end_date: "2025-01-31",
        },
      });

      (bookingService.getBookingRequests as jest.Mock<any>).mockResolvedValue({
        data: [],
        total: 0,
      });

      await controller.getBookingRequestsHandler(req, res, next);

      expect(bookingService.getBookingRequests).toHaveBeenCalledWith(
        expect.objectContaining({
          start_date: expect.any(Date),
          end_date: expect.any(Date),
        }),
        expect.any(Object)
      );
    });
  });

  // ==========================================================================
  // getBookingRequestHandler
  // ==========================================================================

  describe("getBookingRequestHandler", () => {
    it("should return a single booking request", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "booking-1" },
      });

      const mockBookingRequest = {
        id: "booking-1",
        student_id: "student-1",
        status: "PENDING",
      };

      (bookingService.getBookingRequestById as jest.Mock<any>).mockResolvedValue(mockBookingRequest);

      await controller.getBookingRequestHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockBookingRequest,
        })
      );
    });

    it("should return 404 when booking request not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "non-existent" },
      });

      (bookingService.getBookingRequestById as jest.Mock<any>).mockResolvedValue(null);

      await controller.getBookingRequestHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(404);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
        })
      );
    });
  });

  // ==========================================================================
  // cancelBookingRequestHandler
  // ==========================================================================

  describe("cancelBookingRequestHandler", () => {
    it("should cancel a booking request successfully", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1", entity_id: "student-1" },
        params: { id: "booking-1" },
      });

      const cancelledRequest = {
        id: "booking-1",
        status: "CANCELLED",
      };

      (bookingService.cancelBookingRequest as jest.Mock<any>).mockResolvedValue(cancelledRequest);

      await controller.cancelBookingRequestHandler(req, res, next);

      expect(bookingService.cancelBookingRequest).toHaveBeenCalledWith("booking-1", "student-1");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: cancelledRequest,
        })
      );
    });

    it("should return 401 when student is not authenticated", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1" },
        params: { id: "booking-1" },
      });

      await controller.cancelBookingRequestHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
    });

    it("should return 404 when booking request not found", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1", entity_id: "student-1" },
        params: { id: "non-existent" },
      });

      (bookingService.cancelBookingRequest as jest.Mock<any>).mockResolvedValue(null);

      await controller.cancelBookingRequestHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(404);
    });
  });

  // ==========================================================================
  // approveBookingRequestHandler
  // ==========================================================================

  describe("approveBookingRequestHandler", () => {
    it("should approve a booking request successfully", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1", entity_id: "instructor-1" },
        params: { id: "booking-1" },
        body: {
          approved_start: "2025-01-20T10:00:00Z",
          approved_end: "2025-01-20T11:00:00Z",
          vehicle_id: "vehicle-1",
          instructor_notes: "Approved",
        },
      });

      const approvedRequest = {
        id: "booking-1",
        status: "APPROVED",
      };

      (bookingService.approveBookingRequest as jest.Mock<any>).mockResolvedValue(approvedRequest);

      await controller.approveBookingRequestHandler(req, res, next);

      expect(bookingService.approveBookingRequest).toHaveBeenCalledWith(
        "booking-1",
        "instructor-1",
        expect.objectContaining({
          vehicle_id: "vehicle-1",
          instructor_notes: "Approved",
        })
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: approvedRequest,
        })
      );
    });

    it("should return 401 when instructor is not authenticated", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1" },
        params: { id: "booking-1" },
      });

      await controller.approveBookingRequestHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
    });

    it("should return 404 when booking request not found", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1", entity_id: "instructor-1" },
        params: { id: "non-existent" },
        body: {},
      });

      (bookingService.approveBookingRequest as jest.Mock<any>).mockRejectedValue(
        new Error("Booking request not found")
      );

      await controller.approveBookingRequestHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(404);
    });

    it("should return 400 when vehicle is required but not provided", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1", entity_id: "instructor-1" },
        params: { id: "booking-1" },
        body: {},
      });

      (bookingService.approveBookingRequest as jest.Mock<any>).mockRejectedValue(
        new Error("Fahrzeug ist erforderlich")
      );

      await controller.approveBookingRequestHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 when vehicle does not belong to instructor", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1", entity_id: "instructor-1" },
        params: { id: "booking-1" },
        body: { vehicle_id: "vehicle-other" },
      });

      (bookingService.approveBookingRequest as jest.Mock<any>).mockRejectedValue(
        new Error("Das Fahrzeug gehört nicht zu Ihnen")
      );

      await controller.approveBookingRequestHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });
  });

  // ==========================================================================
  // rejectBookingRequestHandler
  // ==========================================================================

  describe("rejectBookingRequestHandler", () => {
    it("should reject a booking request successfully", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1", entity_id: "instructor-1" },
        params: { id: "booking-1" },
        body: {
          rejection_reason_enum: "SCHEDULE_CONFLICT",
          rejection_reason: null,
        },
      });

      const rejectedRequest = {
        id: "booking-1",
        status: "REJECTED",
        rejection_reason_enum: "SCHEDULE_CONFLICT",
      };

      (bookingService.rejectBookingRequest as jest.Mock<any>).mockResolvedValue(rejectedRequest);

      await controller.rejectBookingRequestHandler(req, res, next);

      expect(bookingService.rejectBookingRequest).toHaveBeenCalledWith("booking-1", "instructor-1", {
        rejection_reason_enum: "SCHEDULE_CONFLICT",
        rejection_reason: null,
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: rejectedRequest,
        })
      );
    });

    it("should return 401 when instructor is not authenticated", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1" },
        params: { id: "booking-1" },
        body: {
          rejection_reason_enum: "OTHER",
        },
      });

      await controller.rejectBookingRequestHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
    });

    it("should return 404 when booking request not found", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1", entity_id: "instructor-1" },
        params: { id: "non-existent" },
        body: {
          rejection_reason_enum: "OTHER",
        },
      });

      (bookingService.rejectBookingRequest as jest.Mock<any>).mockResolvedValue(null);

      await controller.rejectBookingRequestHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(404);
    });

    it("should return 400 when OTHER reason requires custom text", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1", entity_id: "instructor-1" },
        params: { id: "booking-1" },
        body: {
          rejection_reason_enum: "OTHER",
        },
      });

      (bookingService.rejectBookingRequest as jest.Mock<any>).mockRejectedValue(
        new Error("Bei 'OTHER' muss ein individueller Grund angegeben werden")
      );

      await controller.rejectBookingRequestHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });
  });

  // ==========================================================================
  // getPendingCountHandler
  // ==========================================================================

  describe("getPendingCountHandler", () => {
    it("should return pending requests count for instructor", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1", entity_id: "instructor-1" },
      });

      (bookingService.getPendingRequestsCount as jest.Mock<any>).mockResolvedValue(5);

      await controller.getPendingCountHandler(req, res, next);

      expect(bookingService.getPendingRequestsCount).toHaveBeenCalledWith("instructor-1");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: { count: 5 },
      });
    });

    it("should return 401 when instructor is not authenticated", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1" },
      });

      await controller.getPendingCountHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
    });
  });

  // ==========================================================================
  // calculatePriceHandler
  // ==========================================================================

  describe("calculatePriceHandler", () => {
    it("should calculate price successfully", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1", entity_id: "student-1" },
        body: {
          product_id: "product-1",
          duration_minutes: "45",
          class_id: "class-1",
        },
      });

      const mockPriceBreakdown = {
        base_price: 50,
        total_price: 50,
        duration_minutes: 45,
      };

      (pricingService.calculateBookingPrice as jest.Mock<any>).mockResolvedValue(mockPriceBreakdown);

      await controller.calculatePriceHandler(req, res, next);

      expect(pricingService.calculateBookingPrice).toHaveBeenCalledWith({
        student_id: "student-1",
        product_id: "product-1",
        lesson_type: undefined,
        duration_minutes: 45,
        class_id: "class-1",
        language: "en",
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockPriceBreakdown,
      });
    });

    it("should return 401 when student is not authenticated", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1" },
        body: {
          product_id: "product-1",
          duration_minutes: "45",
        },
      });

      await controller.calculatePriceHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
    });

    it("should return 400 when product_id and lesson_type are missing", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1", entity_id: "student-1" },
        body: {
          duration_minutes: "45",
        },
      });

      await controller.calculatePriceHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 when duration_minutes is missing", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1", entity_id: "student-1" },
        body: {
          product_id: "product-1",
        },
      });

      await controller.calculatePriceHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });
  });

  // ==========================================================================
  // createLessonOfferHandler
  // ==========================================================================

  describe("createLessonOfferHandler", () => {
    it("should create a lesson offer successfully", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1", entity_id: "instructor-1" },
        body: {
          student_id: "student-1",
          class_id: "class-1",
          product_id: "product-1",
          lesson_type: "NORMAL",
          requested_start: "2025-01-20T10:00:00Z",
          requested_end: "2025-01-20T11:00:00Z",
          pickup_location: "Test Location",
          notes: "Test notes",
          price: 50,
          vehicle_id: "vehicle-1",
        },
      });

      const mockLessonOffer = {
        id: "offer-1",
        student_id: "student-1",
        instructor_id: "instructor-1",
        status: "PENDING",
      };

      (bookingService.createLessonOffer as jest.Mock<any>).mockResolvedValue(mockLessonOffer);

      await controller.createLessonOfferHandler(req, res, next);

      expect(bookingService.createLessonOffer).toHaveBeenCalledWith({
        instructor_id: "instructor-1",
        student_id: "student-1",
        class_id: "class-1",
        product_id: "product-1",
        lesson_type: "NORMAL",
        requested_start: expect.any(Date),
        requested_end: expect.any(Date),
        pickup_location: "Test Location",
        notes: "Test notes",
        price: 50,
        vehicle_id: "vehicle-1",
      });
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockLessonOffer,
        })
      );
    });

    it("should return 401 when instructor is not authenticated", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1" },
        body: {
          student_id: "student-1",
          requested_start: "2025-01-20T10:00:00Z",
          requested_end: "2025-01-20T11:00:00Z",
        },
      });

      await controller.createLessonOfferHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
    });

    it("should return 409 for time slot conflict", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1", entity_id: "instructor-1" },
        body: {
          student_id: "student-1",
          requested_start: "2025-01-20T10:00:00Z",
          requested_end: "2025-01-20T11:00:00Z",
        },
      });

      (bookingService.createLessonOffer as jest.Mock<any>).mockRejectedValue(
        new Error("Terminkonflikt: Es gibt bereits einen Termin in diesem Zeitraum")
      );

      await controller.createLessonOfferHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(409);
    });

    it("should return 400 for validation errors (missing required fields)", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1", entity_id: "instructor-1" },
        body: {
          student_id: "student-1",
          requested_start: "2025-01-20T10:00:00Z",
          requested_end: "2025-01-20T11:00:00Z",
        },
      });

      (bookingService.createLessonOffer as jest.Mock<any>).mockRejectedValue(
        new Error("Pflichtfeld erforderlich: class_id ist erforderlich")
      );

      await controller.createLessonOfferHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });
  });

  // ==========================================================================
  // acceptLessonOfferHandler
  // ==========================================================================

  describe("acceptLessonOfferHandler", () => {
    it("should accept a lesson offer successfully", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1", entity_id: "student-1" },
        params: { id: "offer-1" },
      });

      const acceptedOffer = {
        id: "offer-1",
        status: "ACCEPTED",
      };

      (bookingService.acceptLessonOffer as jest.Mock<any>).mockResolvedValue(acceptedOffer);

      await controller.acceptLessonOfferHandler(req, res, next);

      expect(bookingService.acceptLessonOffer).toHaveBeenCalledWith("offer-1", "student-1");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: acceptedOffer,
        })
      );
    });

    it("should return 404 when offer not found or expired", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1", entity_id: "student-1" },
        params: { id: "expired-offer" },
      });

      (bookingService.acceptLessonOffer as jest.Mock<any>).mockRejectedValue(
        new Error("Angebot nicht gefunden oder abgelaufen")
      );

      await controller.acceptLessonOfferHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(404);
    });

    it("should return 409 for time slot conflict when accepting", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1", entity_id: "student-1" },
        params: { id: "offer-1" },
      });

      (bookingService.acceptLessonOffer as jest.Mock<any>).mockRejectedValue(
        new Error("Terminkonflikt beim Annehmen des Angebots")
      );

      await controller.acceptLessonOfferHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(409);
    });
  });

  // ==========================================================================
  // declineLessonOfferHandler
  // ==========================================================================

  describe("declineLessonOfferHandler", () => {
    it("should decline a lesson offer successfully", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1", entity_id: "student-1" },
        params: { id: "offer-1" },
        body: { reason: "Schedule conflict" },
      });

      const declinedOffer = {
        id: "offer-1",
        status: "DECLINED",
      };

      (bookingService.declineLessonOffer as jest.Mock<any>).mockResolvedValue(declinedOffer);

      await controller.declineLessonOfferHandler(req, res, next);

      expect(bookingService.declineLessonOffer).toHaveBeenCalledWith(
        "offer-1",
        "student-1",
        "Schedule conflict"
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: declinedOffer,
        })
      );
    });

    it("should return 404 when offer not found", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1", entity_id: "student-1" },
        params: { id: "non-existent" },
        body: {},
      });

      (bookingService.declineLessonOffer as jest.Mock<any>).mockRejectedValue(
        new Error("Angebot nicht gefunden")
      );

      await controller.declineLessonOfferHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(404);
    });
  });

  // ==========================================================================
  // Reschedule Request Handlers
  // ==========================================================================

  describe("createRescheduleRequestHandler", () => {
    it("should create a reschedule request successfully", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1", entity_id: "instructor-1" },
        body: {
          appointment_id: "appointment-1",
          proposed_start: "2025-01-25T10:00:00Z",
          proposed_end: "2025-01-25T11:00:00Z",
          notes: "Schedule change needed",
        },
      });

      const mockRescheduleRequest = {
        id: "reschedule-1",
        appointment_id: "appointment-1",
        status: "PENDING",
      };

      (bookingService.createRescheduleRequest as jest.Mock<any>).mockResolvedValue(
        mockRescheduleRequest
      );

      await controller.createRescheduleRequestHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockRescheduleRequest,
        })
      );
    });

    it("should return 400 when required fields are missing", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1", entity_id: "instructor-1" },
        body: {
          appointment_id: "appointment-1",
        },
      });

      await controller.createRescheduleRequestHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 409 for time slot conflict", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1", entity_id: "instructor-1" },
        body: {
          appointment_id: "appointment-1",
          proposed_start: "2025-01-25T10:00:00Z",
          proposed_end: "2025-01-25T11:00:00Z",
        },
      });

      (bookingService.createRescheduleRequest as jest.Mock<any>).mockRejectedValue(
        new Error("Terminkonflikt beim vorgeschlagenen Zeitraum")
      );

      await controller.createRescheduleRequestHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(409);
    });

    it("should return 404 when appointment not found", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1", entity_id: "instructor-1" },
        body: {
          appointment_id: "non-existent",
          proposed_start: "2025-01-25T10:00:00Z",
          proposed_end: "2025-01-25T11:00:00Z",
        },
      });

      (bookingService.createRescheduleRequest as jest.Mock<any>).mockRejectedValue(
        new Error("Termin nicht gefunden")
      );

      await controller.createRescheduleRequestHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(404);
    });
  });

  // ==========================================================================
  // Admin Appointment Request Handlers
  // ==========================================================================

  describe("createAdminAppointmentRequestHandler", () => {
    it("should create an admin appointment request successfully", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "admin-1", entity_id: undefined },
        body: {
          student_id: "student-1",
          instructor_id: "instructor-1",
          class_id: "class-1",
          product_id: "product-1",
          lesson_type: "NORMAL",
          requested_start: "2025-01-20T10:00:00Z",
          requested_end: "2025-01-20T11:00:00Z",
          price: 50,
          vehicle_id: "vehicle-1",
          requires_instructor_approval: true,
          requires_student_approval: false,
        },
      });

      const mockAdminRequest = {
        id: "admin-request-1",
        status: "PENDING",
        requires_instructor_approval: true,
        requires_student_approval: false,
      };

      (bookingService.createAdminAppointmentRequest as jest.Mock<any>).mockResolvedValue(
        mockAdminRequest
      );

      await controller.createAdminAppointmentRequestHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockAdminRequest,
        })
      );
    });

    it("should return 401 when admin is not authenticated", async () => {
      const { req, res, next } = createMockReqRes({
        account: {},
        body: {
          student_id: "student-1",
          instructor_id: "instructor-1",
          requires_instructor_approval: true,
          requires_student_approval: false,
        },
      });

      await controller.createAdminAppointmentRequestHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
    });

    it("should return 400 when no approver is selected", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "admin-1" },
        body: {
          student_id: "student-1",
          instructor_id: "instructor-1",
          requires_instructor_approval: false,
          requires_student_approval: false,
        },
      });

      await controller.createAdminAppointmentRequestHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 409 for time slot conflict", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "admin-1" },
        body: {
          student_id: "student-1",
          instructor_id: "instructor-1",
          requested_start: "2025-01-20T10:00:00Z",
          requested_end: "2025-01-20T11:00:00Z",
          requires_instructor_approval: true,
          requires_student_approval: false,
        },
      });

      (bookingService.createAdminAppointmentRequest as jest.Mock<any>).mockRejectedValue(
        new Error("Terminkonflikt")
      );

      await controller.createAdminAppointmentRequestHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(409);
    });
  });

  describe("approveAdminRequestAsInstructorHandler", () => {
    it("should approve admin request as instructor successfully", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1", entity_id: "instructor-1" },
        params: { id: "admin-request-1" },
        body: { notes: "Approved" },
      });

      const approvedRequest = {
        id: "admin-request-1",
        status: "APPROVED",
      };

      (bookingService.approveAdminRequest as jest.Mock<any>).mockResolvedValue(approvedRequest);

      await controller.approveAdminRequestAsInstructorHandler(req, res, next);

      expect(bookingService.approveAdminRequest).toHaveBeenCalledWith(
        "admin-request-1",
        "instructor-1",
        expect.objectContaining({
          approver_role: "INSTRUCTOR",
          notes: "Approved",
        })
      );
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it("should return 404 when request not found", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1", entity_id: "instructor-1" },
        params: { id: "non-existent" },
        body: {},
      });

      (bookingService.approveAdminRequest as jest.Mock<any>).mockRejectedValue(
        new Error("Request not found")
      );

      await controller.approveAdminRequestAsInstructorHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(404);
    });

    it("should return 403 when not authorized", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1", entity_id: "other-instructor" },
        params: { id: "admin-request-1" },
        body: {},
      });

      (bookingService.approveAdminRequest as jest.Mock<any>).mockRejectedValue(
        new Error("User not authorized to approve this request")
      );

      await controller.approveAdminRequestAsInstructorHandler(req, res, next);

      expect(res.status).toHaveBeenCalledWith(403);
    });
  });

  describe("getAdminRequestsForInstructorHandler", () => {
    it("should return admin requests for instructor", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1", entity_id: "instructor-1" },
      });

      const mockResult = {
        data: [{ id: "request-1" }, { id: "request-2" }],
        count: 2,
      };

      (bookingService.getAdminRequestsForInstructor as jest.Mock<any>).mockResolvedValue(mockResult);

      await controller.getAdminRequestsForInstructorHandler(req, res, next);

      expect(bookingService.getAdminRequestsForInstructor).toHaveBeenCalledWith("instructor-1");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockResult.data,
        count: mockResult.count,
      });
    });
  });
});
