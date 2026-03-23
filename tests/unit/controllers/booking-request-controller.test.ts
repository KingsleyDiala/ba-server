import { jest } from "@jest/globals";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock booking request service
jest.unstable_mockModule("../../../src/services/db/fahrschule/bookingRequest.js", () => ({
  __esModule: true,
  createBookingRequest: jest.fn(),
  getBookingRequests: jest.fn(),
  getBookingRequestById: jest.fn(),
  cancelBookingRequest: jest.fn(),
  approveBookingRequest: jest.fn(),
  rejectBookingRequest: jest.fn(),
  getPendingRequestsCount: jest.fn(),
  createLessonOffer: jest.fn(),
  acceptLessonOffer: jest.fn(),
  declineLessonOffer: jest.fn(),
  getStudentLessonOffers: jest.fn(),
  getStudentLessonOffersCount: jest.fn(),
  getInstructorLessonOffers: jest.fn(),
  createRescheduleRequest: jest.fn(),
  approveRescheduleRequest: jest.fn(),
  rejectRescheduleRequest: jest.fn(),
  withdrawRescheduleRequest: jest.fn(),
  getStudentRescheduleRequests: jest.fn(),
  getStudentRescheduleRequestsCount: jest.fn(),
  getInstructorRescheduleRequests: jest.fn(),
  getInstructorRescheduleRequestsCount: jest.fn(),
  createAdminAppointmentRequest: jest.fn(),
  approveAdminRequest: jest.fn(),
  rejectAdminRequest: jest.fn(),
  getAdminRequestsForInstructor: jest.fn(),
  getAdminRequestsCountForInstructor: jest.fn(),
  getAdminRequestsForStudent: jest.fn(),
  getAdminRequestsCountForStudent: jest.fn(),
}));

// Mock booking pricing service
jest.unstable_mockModule("../../../src/services/db/fahrschule/bookingPricing.js", () => ({
  __esModule: true,
  calculateBookingPrice: jest.fn(),
  getStudentBookingInfo: jest.fn(),
  getAvailableLessonTypes: jest.fn(),
}));

// Mock translation helpers
jest.unstable_mockModule("../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn(() => "en"),
  createResponseMessages: jest.fn(() => ({
    error: {
      auth: {
        authenticationRequired: () => "Authentication required",
      },
      general: (key: string) => `Error: ${key}`,
    },
    general: {
      dataSaved: () => "Data saved successfully",
      dataDeleted: () => "Data deleted successfully",
    },
  })),
  createTranslationHelpers: jest.fn(() => ({
    tSuccess: (key: string) => `Success: ${key}`,
    tError: (key: string) => `Error: ${key}`,
  })),
}));

// Mock logger
jest.unstable_mockModule("../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    debug: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
  },
}));

// Import mocked services
const bookingRequestService = (await import(
  "../../../src/services/db/fahrschule/bookingRequest.js"
)) as any;
const bookingPricingService = (await import(
  "../../../src/services/db/fahrschule/bookingPricing.js"
)) as any;

// Import controller functions dynamically after all mocks
const {
  createBookingRequestHandler,
  getBookingRequestsHandler,
  getBookingRequestHandler,
  cancelBookingRequestHandler,
  approveBookingRequestHandler,
  rejectBookingRequestHandler,
  getPendingCountHandler,
  calculatePriceHandler,
  calculatePriceForStudentHandler,
  getStudentBookingInfoHandler,
  getStudentEligibilityForInstructorHandler,
  getAvailableLessonTypesHandler,
  getAvailableLessonTypesForStudentHandler,
  createLessonOfferHandler,
  getStudentLessonOffersHandler,
  getStudentLessonOffersCountHandler,
  acceptLessonOfferHandler,
  declineLessonOfferHandler,
  createRescheduleRequestHandler,
  approveRescheduleRequestHandler,
  rejectRescheduleRequestHandler,
  withdrawRescheduleRequestHandler,
  getStudentRescheduleRequestsHandler,
  getStudentRescheduleRequestsCountHandler,
  getInstructorRescheduleRequestsHandler,
  getInstructorRescheduleRequestsCountHandler,
  createAdminAppointmentRequestHandler,
  approveAdminRequestAsInstructorHandler,
  approveAdminRequestAsStudentHandler,
  rejectAdminRequestAsInstructorHandler,
  rejectAdminRequestAsStudentHandler,
  getAdminRequestsForInstructorHandler,
  getAdminRequestsCountForInstructorHandler,
  getAdminRequestsForStudentHandler,
  getAdminRequestsCountForStudentHandler,
} = await import("../../../src/controllers/fahrschule/bookingRequestController.js");

describe("Booking Request Controller Tests", () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  const mockBookingRequest = {
    id: "booking-1",
    student_id: "student-1",
    instructor_id: "instructor-1",
    class_id: "class-1",
    product_id: "product-1",
    lesson_type: "NORMAL",
    requested_start: new Date("2024-03-01T09:00:00Z"),
    requested_end: new Date("2024-03-01T10:30:00Z"),
    status: "PENDING",
    price: 75.0,
    student: { id: "student-1", first_name: "John", last_name: "Doe" },
    instructor: { id: "instructor-1", first_name: "Max", last_name: "Mustermann" },
  };

  beforeEach(() => {
    jest.clearAllMocks();

    mockReq = {
      body: {},
      params: {},
      query: {},
      getLanguage: jest.fn().mockReturnValue("en"),
      account: { id: "account-1", entity_id: "student-1" },
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    mockNext = jest.fn();
  });

  // =============================================================================
  // Booking Request CRUD Tests
  // =============================================================================

  describe("createBookingRequestHandler", () => {
    it("should create a booking request successfully", async () => {
      mockReq.account = { entity_id: "student-1" };
      mockReq.body = {
        instructor_id: "instructor-1",
        class_id: "class-1",
        product_id: "product-1",
        lesson_type: "NORMAL",
        requested_start: "2024-03-01T09:00:00Z",
        requested_end: "2024-03-01T10:30:00Z",
        pickup_location: "Main Street 1",
        notes: "First lesson",
        price: 75,
      };

      bookingRequestService.createBookingRequest.mockResolvedValue(mockBookingRequest);

      await createBookingRequestHandler(mockReq, mockRes, mockNext);

      expect(bookingRequestService.createBookingRequest).toHaveBeenCalledWith({
        student_id: "student-1",
        instructor_id: "instructor-1",
        class_id: "class-1",
        product_id: "product-1",
        lesson_type: "NORMAL",
        requested_start: expect.any(Date),
        requested_end: expect.any(Date),
        pickup_location: "Main Street 1",
        notes: "First lesson",
        price: 75,
      });
      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Data saved successfully",
        data: mockBookingRequest,
      });
    });

    it("should return 401 if student is not authenticated", async () => {
      mockReq.account = {};

      await createBookingRequestHandler(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "Authentication required",
      });
    });

    it("should return 409 for booking window errors", async () => {
      mockReq.account = { entity_id: "student-1" };
      mockReq.body = {
        instructor_id: "instructor-1",
        requested_start: "2024-03-01T09:00:00Z",
        requested_end: "2024-03-01T10:30:00Z",
      };

      const error = new Error("Outside booking window");
      bookingRequestService.createBookingRequest.mockRejectedValue(error);

      await createBookingRequestHandler(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(409);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "Outside booking window",
      });
    });

    it("should return 409 for appointment conflict", async () => {
      mockReq.account = { entity_id: "student-1" };
      mockReq.body = { instructor_id: "instructor-1" };

      const error = new Error("appointment already exists at this time");
      bookingRequestService.createBookingRequest.mockRejectedValue(error);

      await createBookingRequestHandler(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(409);
    });

    it("should call next for other errors", async () => {
      mockReq.account = { entity_id: "student-1" };
      mockReq.body = { instructor_id: "instructor-1" };

      const error = new Error("Database connection failed");
      bookingRequestService.createBookingRequest.mockRejectedValue(error);

      await createBookingRequestHandler(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe("getBookingRequestsHandler", () => {
    it("should return booking requests with pagination", async () => {
      mockReq.query = {
        student_id: "student-1",
        status: "PENDING",
        page: "1",
        limit: "10",
      };

      const mockResult = {
        data: [mockBookingRequest],
        total: 1,
      };
      bookingRequestService.getBookingRequests.mockResolvedValue(mockResult);

      await getBookingRequestsHandler(mockReq, mockRes, mockNext);

      expect(bookingRequestService.getBookingRequests).toHaveBeenCalledWith(
        {
          student_id: "student-1",
          instructor_id: undefined,
          status: "PENDING",
          start_date: undefined,
          end_date: undefined,
          initiated_by: undefined,
        },
        { page: 1, limit: 10 }
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockResult.data,
        pagination: {
          total: 1,
          page: 1,
          limit: 10,
          pages: 1,
        },
      });
    });

    it("should handle multiple status filters", async () => {
      mockReq.query = {
        status: "PENDING,APPROVED",
      };

      const mockResult = { data: [], total: 0 };
      bookingRequestService.getBookingRequests.mockResolvedValue(mockResult);

      await getBookingRequestsHandler(mockReq, mockRes, mockNext);

      expect(bookingRequestService.getBookingRequests).toHaveBeenCalledWith(
        expect.objectContaining({
          status: ["PENDING", "APPROVED"],
        }),
        expect.anything()
      );
    });

    it("should call next on error", async () => {
      const error = new Error("Database error");
      bookingRequestService.getBookingRequests.mockRejectedValue(error);

      await getBookingRequestsHandler(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe("getBookingRequestHandler", () => {
    it("should return a single booking request", async () => {
      mockReq.params = { id: "booking-1" };
      bookingRequestService.getBookingRequestById.mockResolvedValue(mockBookingRequest);

      await getBookingRequestHandler(mockReq, mockRes, mockNext);

      expect(bookingRequestService.getBookingRequestById).toHaveBeenCalledWith("booking-1");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockBookingRequest,
      });
    });

    it("should return 404 when booking request not found", async () => {
      mockReq.params = { id: "nonexistent" };
      bookingRequestService.getBookingRequestById.mockResolvedValue(null);

      await getBookingRequestHandler(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(404);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: expect.stringContaining("booking_request_not_found"),
      });
    });
  });

  describe("cancelBookingRequestHandler", () => {
    it("should cancel a booking request successfully", async () => {
      mockReq.params = { id: "booking-1" };
      mockReq.account = { entity_id: "student-1" };

      const cancelledRequest = { ...mockBookingRequest, status: "CANCELLED" };
      bookingRequestService.cancelBookingRequest.mockResolvedValue(cancelledRequest);

      await cancelBookingRequestHandler(mockReq, mockRes, mockNext);

      expect(bookingRequestService.cancelBookingRequest).toHaveBeenCalledWith(
        "booking-1",
        "student-1"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Data deleted successfully",
        data: cancelledRequest,
      });
    });

    it("should return 401 if student not authenticated", async () => {
      mockReq.params = { id: "booking-1" };
      mockReq.account = {};

      await cancelBookingRequestHandler(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
    });

    it("should return 404 when booking request not found", async () => {
      mockReq.params = { id: "booking-1" };
      mockReq.account = { entity_id: "student-1" };
      bookingRequestService.cancelBookingRequest.mockResolvedValue(null);

      await cancelBookingRequestHandler(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(404);
    });
  });

  describe("approveBookingRequestHandler", () => {
    it("should approve a booking request successfully", async () => {
      mockReq.params = { id: "booking-1" };
      mockReq.account = { entity_id: "instructor-1" };
      mockReq.body = {
        approved_start: "2024-03-01T09:00:00Z",
        approved_end: "2024-03-01T10:30:00Z",
        vehicle_id: "vehicle-1",
        instructor_notes: "See you then!",
      };

      const approvedRequest = { ...mockBookingRequest, status: "APPROVED" };
      bookingRequestService.approveBookingRequest.mockResolvedValue(approvedRequest);

      await approveBookingRequestHandler(mockReq, mockRes, mockNext);

      expect(bookingRequestService.approveBookingRequest).toHaveBeenCalledWith(
        "booking-1",
        "instructor-1",
        {
          approved_start: expect.any(Date),
          approved_end: expect.any(Date),
          approved_lesson_type: undefined,
          vehicle_id: "vehicle-1",
          instructor_notes: "See you then!",
        }
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });

    it("should return 401 if instructor not authenticated", async () => {
      mockReq.params = { id: "booking-1" };
      mockReq.account = {};

      await approveBookingRequestHandler(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
    });

    it("should return 404 for not found errors", async () => {
      mockReq.params = { id: "booking-1" };
      mockReq.account = { entity_id: "instructor-1" };
      mockReq.body = {};

      const error = new Error("Booking request not found");
      bookingRequestService.approveBookingRequest.mockRejectedValue(error);

      await approveBookingRequestHandler(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(404);
    });

    it("should return 400 for vehicle validation errors", async () => {
      mockReq.params = { id: "booking-1" };
      mockReq.account = { entity_id: "instructor-1" };
      mockReq.body = { vehicle_id: "vehicle-1" };

      const error = new Error("Fahrzeug is required");
      bookingRequestService.approveBookingRequest.mockRejectedValue(error);

      await approveBookingRequestHandler(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });
  });

  describe("rejectBookingRequestHandler", () => {
    it("should reject a booking request successfully", async () => {
      mockReq.params = { id: "booking-1" };
      mockReq.account = { entity_id: "instructor-1" };
      mockReq.body = {
        rejection_reason_enum: "SCHEDULE_CONFLICT",
        rejection_reason: "Not available at this time",
      };

      const rejectedRequest = { ...mockBookingRequest, status: "REJECTED" };
      bookingRequestService.rejectBookingRequest.mockResolvedValue(rejectedRequest);

      await rejectBookingRequestHandler(mockReq, mockRes, mockNext);

      expect(bookingRequestService.rejectBookingRequest).toHaveBeenCalledWith(
        "booking-1",
        "instructor-1",
        {
          rejection_reason_enum: "SCHEDULE_CONFLICT",
          rejection_reason: "Not available at this time",
        }
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });

    it("should return 401 if instructor not authenticated", async () => {
      mockReq.params = { id: "booking-1" };
      mockReq.account = {};

      await rejectBookingRequestHandler(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
    });

    it("should return 404 when booking request not found", async () => {
      mockReq.params = { id: "booking-1" };
      mockReq.account = { entity_id: "instructor-1" };
      mockReq.body = { rejection_reason_enum: "OTHER" };

      bookingRequestService.rejectBookingRequest.mockResolvedValue(null);

      await rejectBookingRequestHandler(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(404);
    });

    it("should return 400 for validation errors", async () => {
      mockReq.params = { id: "booking-1" };
      mockReq.account = { entity_id: "instructor-1" };
      mockReq.body = { rejection_reason_enum: "OTHER" };

      const error = new Error("individueller Grund required");
      bookingRequestService.rejectBookingRequest.mockRejectedValue(error);

      await rejectBookingRequestHandler(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });
  });

  describe("getPendingCountHandler", () => {
    it("should return pending count for instructor", async () => {
      mockReq.account = { entity_id: "instructor-1" };
      bookingRequestService.getPendingRequestsCount.mockResolvedValue(5);

      await getPendingCountHandler(mockReq, mockRes, mockNext);

      expect(bookingRequestService.getPendingRequestsCount).toHaveBeenCalledWith("instructor-1");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: { count: 5 },
      });
    });

    it("should return 401 if instructor not authenticated", async () => {
      mockReq.account = {};

      await getPendingCountHandler(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
    });
  });

  // =============================================================================
  // Pricing Tests
  // =============================================================================

  describe("calculatePriceHandler", () => {
    it("should calculate price successfully", async () => {
      mockReq.account = { entity_id: "student-1" };
      mockReq.body = {
        product_id: "product-1",
        duration_minutes: "90",
        class_id: "class-1",
      };

      const mockPriceBreakdown = {
        base_price: 75,
        total_price: 75,
        duration_minutes: 90,
      };
      bookingPricingService.calculateBookingPrice.mockResolvedValue(mockPriceBreakdown);

      await calculatePriceHandler(mockReq, mockRes, mockNext);

      expect(bookingPricingService.calculateBookingPrice).toHaveBeenCalledWith({
        student_id: "student-1",
        product_id: "product-1",
        lesson_type: undefined,
        duration_minutes: 90,
        class_id: "class-1",
        language: "en",
      });
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockPriceBreakdown,
      });
    });

    it("should return 401 if student not authenticated", async () => {
      mockReq.account = {};

      await calculatePriceHandler(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
    });

    it("should return 400 if product_id and lesson_type are missing", async () => {
      mockReq.account = { entity_id: "student-1" };
      mockReq.body = { duration_minutes: "90" };

      await calculatePriceHandler(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 if duration_minutes is missing", async () => {
      mockReq.account = { entity_id: "student-1" };
      mockReq.body = { product_id: "product-1" };

      await calculatePriceHandler(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });
  });

  describe("calculatePriceForStudentHandler", () => {
    it("should calculate price for a specific student (instructor)", async () => {
      mockReq.account = { entity_id: "instructor-1" };
      mockReq.body = {
        student_id: "student-1",
        product_id: "product-1",
        duration_minutes: "90",
      };

      const mockPriceBreakdown = { total_price: 75 };
      bookingPricingService.calculateBookingPrice.mockResolvedValue(mockPriceBreakdown);

      await calculatePriceForStudentHandler(mockReq, mockRes, mockNext);

      expect(bookingPricingService.calculateBookingPrice).toHaveBeenCalledWith({
        student_id: "student-1",
        product_id: "product-1",
        lesson_type: undefined,
        duration_minutes: 90,
        class_id: undefined,
        language: "en",
      });
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });

    it("should return 400 if student_id is missing", async () => {
      mockReq.account = { entity_id: "instructor-1" };
      mockReq.body = { product_id: "product-1", duration_minutes: "90" };

      await calculatePriceForStudentHandler(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });
  });

  describe("getStudentBookingInfoHandler", () => {
    it("should return student booking info", async () => {
      mockReq.account = { entity_id: "student-1" };

      const mockInfo = {
        canBook: true,
        classes: [{ id: "class-1", name: "Class B" }],
        priceList: [],
      };
      bookingPricingService.getStudentBookingInfo.mockResolvedValue(mockInfo);

      await getStudentBookingInfoHandler(mockReq, mockRes, mockNext);

      expect(bookingPricingService.getStudentBookingInfo).toHaveBeenCalledWith("student-1", "en");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockInfo,
      });
    });

    it("should return 401 if student not authenticated", async () => {
      mockReq.account = {};

      await getStudentBookingInfoHandler(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
    });
  });

  describe("getStudentEligibilityForInstructorHandler", () => {
    it("should return student eligibility for instructor", async () => {
      mockReq.account = { entity_id: "instructor-1" };
      mockReq.params = { studentId: "student-1" };

      const mockInfo = { canBook: true };
      bookingPricingService.getStudentBookingInfo.mockResolvedValue(mockInfo);

      await getStudentEligibilityForInstructorHandler(mockReq, mockRes, mockNext);

      expect(bookingPricingService.getStudentBookingInfo).toHaveBeenCalledWith("student-1", "en");
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });

    it("should return 400 if studentId is missing", async () => {
      mockReq.account = { entity_id: "instructor-1" };
      mockReq.params = {};

      await getStudentEligibilityForInstructorHandler(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });
  });

  describe("getAvailableLessonTypesHandler", () => {
    it("should return available lesson types for student", async () => {
      mockReq.account = { entity_id: "student-1" };
      mockReq.query = { class_id: "class-1" };

      const mockTypes = [
        { id: "type-1", name: "Normal Lesson" },
        { id: "type-2", name: "Highway Lesson" },
      ];
      bookingPricingService.getAvailableLessonTypes.mockResolvedValue(mockTypes);

      await getAvailableLessonTypesHandler(mockReq, mockRes, mockNext);

      expect(bookingPricingService.getAvailableLessonTypes).toHaveBeenCalledWith(
        "student-1",
        "class-1",
        "en",
        true
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockTypes,
      });
    });
  });

  describe("getAvailableLessonTypesForStudentHandler", () => {
    it("should return lesson types for a specific student", async () => {
      mockReq.account = { id: "account-1" };
      mockReq.query = { student_id: "student-1" };

      const mockTypes = [{ id: "type-1" }];
      bookingPricingService.getAvailableLessonTypes.mockResolvedValue(mockTypes);

      await getAvailableLessonTypesForStudentHandler(mockReq, mockRes, mockNext);

      expect(bookingPricingService.getAvailableLessonTypes).toHaveBeenCalledWith(
        "student-1",
        undefined,
        "en"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });

    it("should return 400 if student_id is missing", async () => {
      mockReq.account = { id: "account-1" };
      mockReq.query = {};

      await getAvailableLessonTypesForStudentHandler(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });
  });

  // =============================================================================
  // Lesson Offer Tests
  // =============================================================================

  describe("createLessonOfferHandler", () => {
    it("should create a lesson offer successfully", async () => {
      mockReq.account = { entity_id: "instructor-1" };
      mockReq.body = {
        student_id: "student-1",
        class_id: "class-1",
        product_id: "product-1",
        lesson_type: "NORMAL",
        requested_start: "2024-03-01T09:00:00Z",
        requested_end: "2024-03-01T10:30:00Z",
        vehicle_id: "vehicle-1",
        price: 75,
      };

      const mockOffer = { id: "offer-1", status: "PENDING" };
      bookingRequestService.createLessonOffer.mockResolvedValue(mockOffer);

      await createLessonOfferHandler(mockReq, mockRes, mockNext);

      expect(bookingRequestService.createLessonOffer).toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(201);
    });

    it("should return 401 if instructor not authenticated", async () => {
      mockReq.account = {};

      await createLessonOfferHandler(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
    });

    it("should return 409 for conflict errors", async () => {
      mockReq.account = { entity_id: "instructor-1" };
      mockReq.body = {
        student_id: "student-1",
        requested_start: "2024-03-01T09:00:00Z",
        requested_end: "2024-03-01T10:30:00Z",
      };

      const error = new Error("Terminkonflikt");
      bookingRequestService.createLessonOffer.mockRejectedValue(error);

      await createLessonOfferHandler(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(409);
    });

    it("should return 400 for validation errors", async () => {
      mockReq.account = { entity_id: "instructor-1" };
      mockReq.body = { student_id: "student-1" };

      const error = new Error("erforderlich");
      bookingRequestService.createLessonOffer.mockRejectedValue(error);

      await createLessonOfferHandler(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });
  });

  describe("getStudentLessonOffersHandler", () => {
    it("should return lesson offers for student", async () => {
      mockReq.account = { entity_id: "student-1" };

      const mockResult = {
        data: [{ id: "offer-1" }],
        count: 1,
      };
      bookingRequestService.getStudentLessonOffers.mockResolvedValue(mockResult);

      await getStudentLessonOffersHandler(mockReq, mockRes, mockNext);

      expect(bookingRequestService.getStudentLessonOffers).toHaveBeenCalledWith("student-1");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockResult.data,
        count: 1,
      });
    });
  });

  describe("getStudentLessonOffersCountHandler", () => {
    it("should return lesson offers count", async () => {
      mockReq.account = { entity_id: "student-1" };
      bookingRequestService.getStudentLessonOffersCount.mockResolvedValue(3);

      await getStudentLessonOffersCountHandler(mockReq, mockRes, mockNext);

      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: { count: 3 },
      });
    });
  });

  describe("acceptLessonOfferHandler", () => {
    it("should accept a lesson offer successfully", async () => {
      mockReq.params = { id: "offer-1" };
      mockReq.account = { entity_id: "student-1" };

      const acceptedOffer = { id: "offer-1", status: "ACCEPTED" };
      bookingRequestService.acceptLessonOffer.mockResolvedValue(acceptedOffer);

      await acceptLessonOfferHandler(mockReq, mockRes, mockNext);

      expect(bookingRequestService.acceptLessonOffer).toHaveBeenCalledWith("offer-1", "student-1");
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });

    it("should return 404 for expired offer", async () => {
      mockReq.params = { id: "offer-1" };
      mockReq.account = { entity_id: "student-1" };

      const error = new Error("abgelaufen");
      bookingRequestService.acceptLessonOffer.mockRejectedValue(error);

      await acceptLessonOfferHandler(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(404);
    });

    it("should return 409 for conflict errors", async () => {
      mockReq.params = { id: "offer-1" };
      mockReq.account = { entity_id: "student-1" };

      const error = new Error("Terminkonflikt");
      bookingRequestService.acceptLessonOffer.mockRejectedValue(error);

      await acceptLessonOfferHandler(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(409);
    });
  });

  describe("declineLessonOfferHandler", () => {
    it("should decline a lesson offer successfully", async () => {
      mockReq.params = { id: "offer-1" };
      mockReq.account = { entity_id: "student-1" };
      mockReq.body = { reason: "Not available" };

      const declinedOffer = { id: "offer-1", status: "DECLINED" };
      bookingRequestService.declineLessonOffer.mockResolvedValue(declinedOffer);

      await declineLessonOfferHandler(mockReq, mockRes, mockNext);

      expect(bookingRequestService.declineLessonOffer).toHaveBeenCalledWith(
        "offer-1",
        "student-1",
        "Not available"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });

    it("should return 404 for not found errors", async () => {
      mockReq.params = { id: "offer-1" };
      mockReq.account = { entity_id: "student-1" };
      mockReq.body = {};

      const error = new Error("nicht gefunden");
      bookingRequestService.declineLessonOffer.mockRejectedValue(error);

      await declineLessonOfferHandler(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(404);
    });
  });

  // =============================================================================
  // Reschedule Request Tests
  // =============================================================================

  describe("createRescheduleRequestHandler", () => {
    it("should create a reschedule request successfully", async () => {
      mockReq.account = { entity_id: "instructor-1" };
      mockReq.body = {
        appointment_id: "appointment-1",
        proposed_start: "2024-03-02T09:00:00Z",
        proposed_end: "2024-03-02T10:30:00Z",
        notes: "Need to reschedule",
      };

      const mockReschedule = { id: "reschedule-1", status: "PENDING" };
      bookingRequestService.createRescheduleRequest.mockResolvedValue(mockReschedule);

      await createRescheduleRequestHandler(mockReq, mockRes, mockNext);

      expect(bookingRequestService.createRescheduleRequest).toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(201);
    });

    it("should return 400 if required fields are missing", async () => {
      mockReq.account = { entity_id: "instructor-1" };
      mockReq.body = { appointment_id: "appointment-1" };

      await createRescheduleRequestHandler(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should return 409 for conflict errors", async () => {
      mockReq.account = { entity_id: "instructor-1" };
      mockReq.body = {
        appointment_id: "appointment-1",
        proposed_start: "2024-03-02T09:00:00Z",
        proposed_end: "2024-03-02T10:30:00Z",
      };

      const error = new Error("Terminkonflikt");
      bookingRequestService.createRescheduleRequest.mockRejectedValue(error);

      await createRescheduleRequestHandler(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(409);
    });

    it("should return 404 for not found errors", async () => {
      mockReq.account = { entity_id: "instructor-1" };
      mockReq.body = {
        appointment_id: "appointment-1",
        proposed_start: "2024-03-02T09:00:00Z",
        proposed_end: "2024-03-02T10:30:00Z",
      };

      const error = new Error("nicht gefunden");
      bookingRequestService.createRescheduleRequest.mockRejectedValue(error);

      await createRescheduleRequestHandler(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(404);
    });
  });

  describe("approveRescheduleRequestHandler", () => {
    it("should approve a reschedule request successfully", async () => {
      mockReq.params = { id: "reschedule-1" };
      mockReq.account = { entity_id: "student-1" };

      const approvedReschedule = { id: "reschedule-1", status: "APPROVED" };
      bookingRequestService.approveRescheduleRequest.mockResolvedValue(approvedReschedule);

      await approveRescheduleRequestHandler(mockReq, mockRes, mockNext);

      expect(bookingRequestService.approveRescheduleRequest).toHaveBeenCalledWith(
        "reschedule-1",
        "student-1",
        "en"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });

    it("should return 404 for expired requests", async () => {
      mockReq.params = { id: "reschedule-1" };
      mockReq.account = { entity_id: "student-1" };

      const error = new Error("abgelaufen");
      bookingRequestService.approveRescheduleRequest.mockRejectedValue(error);

      await approveRescheduleRequestHandler(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(404);
    });

    it("should return 409 for status conflicts", async () => {
      mockReq.params = { id: "reschedule-1" };
      mockReq.account = { entity_id: "student-1" };

      const error = new Error("Status conflict");
      bookingRequestService.approveRescheduleRequest.mockRejectedValue(error);

      await approveRescheduleRequestHandler(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(409);
    });
  });

  describe("rejectRescheduleRequestHandler", () => {
    it("should reject a reschedule request successfully", async () => {
      mockReq.params = { id: "reschedule-1" };
      mockReq.account = { entity_id: "student-1" };
      mockReq.body = { rejection_reason: "Not convenient" };

      const rejectedReschedule = { id: "reschedule-1", status: "REJECTED" };
      bookingRequestService.rejectRescheduleRequest.mockResolvedValue(rejectedReschedule);

      await rejectRescheduleRequestHandler(mockReq, mockRes, mockNext);

      expect(bookingRequestService.rejectRescheduleRequest).toHaveBeenCalledWith(
        "reschedule-1",
        "student-1",
        { rejection_reason: "Not convenient" },
        "en"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });
  });

  describe("withdrawRescheduleRequestHandler", () => {
    it("should withdraw a reschedule request successfully", async () => {
      mockReq.params = { id: "reschedule-1" };
      mockReq.account = { entity_id: "instructor-1" };

      const withdrawnReschedule = { id: "reschedule-1", status: "WITHDRAWN" };
      bookingRequestService.withdrawRescheduleRequest.mockResolvedValue(withdrawnReschedule);

      await withdrawRescheduleRequestHandler(mockReq, mockRes, mockNext);

      expect(bookingRequestService.withdrawRescheduleRequest).toHaveBeenCalledWith(
        "reschedule-1",
        "instructor-1"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });
  });

  describe("getStudentRescheduleRequestsHandler", () => {
    it("should return reschedule requests for student", async () => {
      mockReq.account = { entity_id: "student-1" };

      const mockResult = { data: [{ id: "reschedule-1" }], count: 1 };
      bookingRequestService.getStudentRescheduleRequests.mockResolvedValue(mockResult);

      await getStudentRescheduleRequestsHandler(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockResult.data,
        count: 1,
      });
    });
  });

  describe("getStudentRescheduleRequestsCountHandler", () => {
    it("should return reschedule requests count", async () => {
      mockReq.account = { entity_id: "student-1" };
      bookingRequestService.getStudentRescheduleRequestsCount.mockResolvedValue(2);

      await getStudentRescheduleRequestsCountHandler(mockReq, mockRes, mockNext);

      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: { count: 2 },
      });
    });
  });

  describe("getInstructorRescheduleRequestsHandler", () => {
    it("should return reschedule requests for instructor", async () => {
      mockReq.account = { entity_id: "instructor-1" };
      mockReq.query = { status: "PENDING" };

      const mockResult = { data: [{ id: "reschedule-1" }], count: 1 };
      bookingRequestService.getInstructorRescheduleRequests.mockResolvedValue(mockResult);

      await getInstructorRescheduleRequestsHandler(mockReq, mockRes, mockNext);

      expect(bookingRequestService.getInstructorRescheduleRequests).toHaveBeenCalledWith(
        "instructor-1",
        "PENDING"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });
  });

  describe("getInstructorRescheduleRequestsCountHandler", () => {
    it("should return instructor reschedule requests count", async () => {
      mockReq.account = { entity_id: "instructor-1" };
      bookingRequestService.getInstructorRescheduleRequestsCount.mockResolvedValue(4);

      await getInstructorRescheduleRequestsCountHandler(mockReq, mockRes, mockNext);

      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: { count: 4 },
      });
    });
  });

  // =============================================================================
  // Admin Appointment Request Tests
  // =============================================================================

  describe("createAdminAppointmentRequestHandler", () => {
    it("should create an admin appointment request successfully", async () => {
      mockReq.account = { id: "admin-1" };
      mockReq.body = {
        student_id: "student-1",
        instructor_id: "instructor-1",
        class_id: "class-1",
        product_id: "product-1",
        requested_start: "2024-03-01T09:00:00Z",
        requested_end: "2024-03-01T10:30:00Z",
        price: 75,
        requires_instructor_approval: true,
        requires_student_approval: true,
      };

      const mockRequest = { id: "admin-request-1", status: "PENDING" };
      bookingRequestService.createAdminAppointmentRequest.mockResolvedValue(mockRequest);

      await createAdminAppointmentRequestHandler(mockReq, mockRes, mockNext);

      expect(bookingRequestService.createAdminAppointmentRequest).toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(201);
    });

    it("should return 400 if no approver is selected", async () => {
      mockReq.account = { id: "admin-1" };
      mockReq.body = {
        student_id: "student-1",
        instructor_id: "instructor-1",
        requested_start: "2024-03-01T09:00:00Z",
        requested_end: "2024-03-01T10:30:00Z",
        requires_instructor_approval: false,
        requires_student_approval: false,
      };

      await createAdminAppointmentRequestHandler(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should return 409 for conflict errors", async () => {
      mockReq.account = { id: "admin-1" };
      mockReq.body = {
        student_id: "student-1",
        instructor_id: "instructor-1",
        requested_start: "2024-03-01T09:00:00Z",
        requested_end: "2024-03-01T10:30:00Z",
        requires_instructor_approval: true,
        requires_student_approval: false,
      };

      const error = new Error("Terminkonflikt");
      bookingRequestService.createAdminAppointmentRequest.mockRejectedValue(error);

      await createAdminAppointmentRequestHandler(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(409);
    });
  });

  describe("approveAdminRequestAsInstructorHandler", () => {
    it("should approve admin request as instructor", async () => {
      mockReq.params = { id: "admin-request-1" };
      mockReq.account = { entity_id: "instructor-1" };
      mockReq.body = { notes: "Approved" };

      const result = { id: "admin-request-1", status: "APPROVED" };
      bookingRequestService.approveAdminRequest.mockResolvedValue(result);

      await approveAdminRequestAsInstructorHandler(mockReq, mockRes, mockNext);

      expect(bookingRequestService.approveAdminRequest).toHaveBeenCalledWith(
        "admin-request-1",
        "instructor-1",
        { approver_role: "INSTRUCTOR", notes: "Approved" }
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });

    it("should return 404 for not found errors", async () => {
      mockReq.params = { id: "admin-request-1" };
      mockReq.account = { entity_id: "instructor-1" };
      mockReq.body = {};

      const error = new Error("not found");
      bookingRequestService.approveAdminRequest.mockRejectedValue(error);

      await approveAdminRequestAsInstructorHandler(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(404);
    });

    it("should return 403 for authorization errors", async () => {
      mockReq.params = { id: "admin-request-1" };
      mockReq.account = { entity_id: "instructor-1" };
      mockReq.body = {};

      const error = new Error("not authorized");
      bookingRequestService.approveAdminRequest.mockRejectedValue(error);

      await approveAdminRequestAsInstructorHandler(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(403);
    });
  });

  describe("approveAdminRequestAsStudentHandler", () => {
    it("should approve admin request as student", async () => {
      mockReq.params = { id: "admin-request-1" };
      mockReq.account = { entity_id: "student-1" };
      mockReq.body = { notes: "Confirmed" };

      const result = { id: "admin-request-1", status: "APPROVED" };
      bookingRequestService.approveAdminRequest.mockResolvedValue(result);

      await approveAdminRequestAsStudentHandler(mockReq, mockRes, mockNext);

      expect(bookingRequestService.approveAdminRequest).toHaveBeenCalledWith(
        "admin-request-1",
        "student-1",
        { approver_role: "STUDENT", notes: "Confirmed" }
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });
  });

  describe("rejectAdminRequestAsInstructorHandler", () => {
    it("should reject admin request as instructor", async () => {
      mockReq.params = { id: "admin-request-1" };
      mockReq.account = { entity_id: "instructor-1" };
      mockReq.body = { rejection_reason: "Schedule conflict" };

      const result = { id: "admin-request-1", status: "REJECTED" };
      bookingRequestService.rejectAdminRequest.mockResolvedValue(result);

      await rejectAdminRequestAsInstructorHandler(mockReq, mockRes, mockNext);

      expect(bookingRequestService.rejectAdminRequest).toHaveBeenCalledWith(
        "admin-request-1",
        "instructor-1",
        { approver_role: "INSTRUCTOR", rejection_reason: "Schedule conflict" }
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });
  });

  describe("rejectAdminRequestAsStudentHandler", () => {
    it("should reject admin request as student", async () => {
      mockReq.params = { id: "admin-request-1" };
      mockReq.account = { entity_id: "student-1" };
      mockReq.body = { rejection_reason: "Not available" };

      const result = { id: "admin-request-1", status: "REJECTED" };
      bookingRequestService.rejectAdminRequest.mockResolvedValue(result);

      await rejectAdminRequestAsStudentHandler(mockReq, mockRes, mockNext);

      expect(bookingRequestService.rejectAdminRequest).toHaveBeenCalledWith(
        "admin-request-1",
        "student-1",
        { approver_role: "STUDENT", rejection_reason: "Not available" }
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });
  });

  describe("getAdminRequestsForInstructorHandler", () => {
    it("should return admin requests for instructor", async () => {
      mockReq.account = { entity_id: "instructor-1" };

      const mockResult = { data: [{ id: "admin-request-1" }], count: 1 };
      bookingRequestService.getAdminRequestsForInstructor.mockResolvedValue(mockResult);

      await getAdminRequestsForInstructorHandler(mockReq, mockRes, mockNext);

      expect(bookingRequestService.getAdminRequestsForInstructor).toHaveBeenCalledWith(
        "instructor-1"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockResult.data,
        count: 1,
      });
    });
  });

  describe("getAdminRequestsCountForInstructorHandler", () => {
    it("should return admin requests count for instructor", async () => {
      mockReq.account = { entity_id: "instructor-1" };
      bookingRequestService.getAdminRequestsCountForInstructor.mockResolvedValue(3);

      await getAdminRequestsCountForInstructorHandler(mockReq, mockRes, mockNext);

      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: { count: 3 },
      });
    });
  });

  describe("getAdminRequestsForStudentHandler", () => {
    it("should return admin requests for student", async () => {
      mockReq.account = { entity_id: "student-1" };

      const mockResult = { data: [{ id: "admin-request-1" }], count: 1 };
      bookingRequestService.getAdminRequestsForStudent.mockResolvedValue(mockResult);

      await getAdminRequestsForStudentHandler(mockReq, mockRes, mockNext);

      expect(bookingRequestService.getAdminRequestsForStudent).toHaveBeenCalledWith("student-1");
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });
  });

  describe("getAdminRequestsCountForStudentHandler", () => {
    it("should return admin requests count for student", async () => {
      mockReq.account = { entity_id: "student-1" };
      bookingRequestService.getAdminRequestsCountForStudent.mockResolvedValue(2);

      await getAdminRequestsCountForStudentHandler(mockReq, mockRes, mockNext);

      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: { count: 2 },
      });
    });
  });
});
