import { jest, describe, it, expect, beforeAll, beforeEach, afterAll } from "@jest/globals";
import type { Request, Response, NextFunction } from "express";

// Silence console output during tests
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
  default: jest.fn((fn: any) => fn),
}));

// Helper to create mock request/response
function createMockReqRes(body: Record<string, any> = {}) {
  const req = {
    body,
  } as unknown as Request;

  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  } as unknown as Response;

  const next = jest.fn() as NextFunction;

  return { req, res, next };
}

// Helper to get future date
function getFutureDate(hoursFromNow: number): string {
  const date = new Date();
  date.setHours(date.getHours() + hoursFromNow);
  return date.toISOString();
}

describe("Booking Request Validation Middleware", () => {
  let middleware: any;

  beforeAll(async () => {
    middleware = await import(
      "../../../../src/middleware/validators/fahrschule/booking-request-validation-middleware.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ==========================================================================
  // CREATE BOOKING REQUEST VALIDATION
  // ==========================================================================

  describe("createBookingRequestValidatorMiddleware", () => {
    const validPayload = {
      instructor_id: "instructor-1",
      class_id: "class-B",
      lesson_type: "NORMAL",
      requested_start: getFutureDate(2),
      requested_end: getFutureDate(3),
      price: 50,
    };

    it("should call next() for valid payload", async () => {
      const { req, res, next } = createMockReqRes(validPayload);

      await middleware.createBookingRequestValidatorMiddleware(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      expect(res.status).not.toHaveBeenCalled();
    });

    it("should return 400 for missing instructor_id", async () => {
      const { req, res, next } = createMockReqRes({
        ...validPayload,
        instructor_id: undefined,
      });

      await middleware.createBookingRequestValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
        })
      );
    });

    it("should return 400 for empty instructor_id", async () => {
      const { req, res, next } = createMockReqRes({
        ...validPayload,
        instructor_id: "",
      });

      await middleware.createBookingRequestValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 for missing class_id", async () => {
      const { req, res, next } = createMockReqRes({
        ...validPayload,
        class_id: undefined,
      });

      await middleware.createBookingRequestValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 for missing lesson_type", async () => {
      const { req, res, next } = createMockReqRes({
        ...validPayload,
        lesson_type: undefined,
      });

      await middleware.createBookingRequestValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 for missing requested_start", async () => {
      const { req, res, next } = createMockReqRes({
        ...validPayload,
        requested_start: undefined,
      });

      await middleware.createBookingRequestValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 for invalid requested_start date format", async () => {
      const { req, res, next } = createMockReqRes({
        ...validPayload,
        requested_start: "not-a-date",
      });

      await middleware.createBookingRequestValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 for missing requested_end", async () => {
      const { req, res, next } = createMockReqRes({
        ...validPayload,
        requested_end: undefined,
      });

      await middleware.createBookingRequestValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 for invalid requested_end date format", async () => {
      const { req, res, next } = createMockReqRes({
        ...validPayload,
        requested_end: "invalid-date",
      });

      await middleware.createBookingRequestValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 when end time is before start time", async () => {
      const { req, res, next } = createMockReqRes({
        ...validPayload,
        requested_start: getFutureDate(3),
        requested_end: getFutureDate(2),
      });

      await middleware.createBookingRequestValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringContaining("before"),
        })
      );
    });

    it("should return 400 for missing price", async () => {
      const { req, res, next } = createMockReqRes({
        ...validPayload,
        price: undefined,
      });

      await middleware.createBookingRequestValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 for negative price", async () => {
      const { req, res, next } = createMockReqRes({
        ...validPayload,
        price: -50,
      });

      await middleware.createBookingRequestValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 for zero price", async () => {
      const { req, res, next } = createMockReqRes({
        ...validPayload,
        price: 0,
      });

      await middleware.createBookingRequestValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should accept valid payload with optional pickup_location", async () => {
      const { req, res, next } = createMockReqRes({
        ...validPayload,
        pickup_location: "Hauptbahnhof Berlin",
      });

      await middleware.createBookingRequestValidatorMiddleware(req, res, next);

      expect(next).toHaveBeenCalledWith();
    });

    it("should return 400 for pickup_location exceeding max length", async () => {
      const { req, res, next } = createMockReqRes({
        ...validPayload,
        pickup_location: "a".repeat(201),
      });

      await middleware.createBookingRequestValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should accept valid payload with optional notes", async () => {
      const { req, res, next } = createMockReqRes({
        ...validPayload,
        notes: "Please bring ID card",
      });

      await middleware.createBookingRequestValidatorMiddleware(req, res, next);

      expect(next).toHaveBeenCalledWith();
    });

    it("should return 400 for notes exceeding max length", async () => {
      const { req, res, next } = createMockReqRes({
        ...validPayload,
        notes: "a".repeat(501),
      });

      await middleware.createBookingRequestValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 for extra fields (strict mode)", async () => {
      const { req, res, next } = createMockReqRes({
        ...validPayload,
        extra_field: "should not be allowed",
      });

      await middleware.createBookingRequestValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });
  });

  // ==========================================================================
  // APPROVE BOOKING REQUEST VALIDATION
  // ==========================================================================

  describe("approveBookingRequestValidatorMiddleware", () => {
    it("should call next() for empty body (approve with defaults)", async () => {
      const { req, res, next } = createMockReqRes({});

      await middleware.approveBookingRequestValidatorMiddleware(req, res, next);

      expect(next).toHaveBeenCalledWith();
    });

    it("should call next() for valid approval with new times", async () => {
      const { req, res, next } = createMockReqRes({
        approved_start: getFutureDate(2),
        approved_end: getFutureDate(3),
      });

      await middleware.approveBookingRequestValidatorMiddleware(req, res, next);

      expect(next).toHaveBeenCalledWith();
    });

    it("should return 400 when only approved_start is provided", async () => {
      const { req, res, next } = createMockReqRes({
        approved_start: getFutureDate(2),
      });

      await middleware.approveBookingRequestValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringContaining("together"),
        })
      );
    });

    it("should return 400 when only approved_end is provided", async () => {
      const { req, res, next } = createMockReqRes({
        approved_end: getFutureDate(3),
      });

      await middleware.approveBookingRequestValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 when approved_end is before approved_start", async () => {
      const { req, res, next } = createMockReqRes({
        approved_start: getFutureDate(3),
        approved_end: getFutureDate(2),
      });

      await middleware.approveBookingRequestValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringContaining("after"),
        })
      );
    });

    it("should accept valid approved_lesson_type", async () => {
      const { req, res, next } = createMockReqRes({
        approved_lesson_type: "HIGHWAY",
      });

      await middleware.approveBookingRequestValidatorMiddleware(req, res, next);

      expect(next).toHaveBeenCalledWith();
    });

    it("should return 400 for invalid approved_lesson_type", async () => {
      const { req, res, next } = createMockReqRes({
        approved_lesson_type: "INVALID_TYPE",
      });

      await middleware.approveBookingRequestValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should accept optional vehicle_id", async () => {
      const { req, res, next } = createMockReqRes({
        vehicle_id: "vehicle-1",
      });

      await middleware.approveBookingRequestValidatorMiddleware(req, res, next);

      expect(next).toHaveBeenCalledWith();
    });

    it("should accept optional instructor_notes", async () => {
      const { req, res, next } = createMockReqRes({
        instructor_notes: "Student should practice parking",
      });

      await middleware.approveBookingRequestValidatorMiddleware(req, res, next);

      expect(next).toHaveBeenCalledWith();
    });

    it("should return 400 for instructor_notes exceeding max length", async () => {
      const { req, res, next } = createMockReqRes({
        instructor_notes: "a".repeat(501),
      });

      await middleware.approveBookingRequestValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 for extra fields (strict mode)", async () => {
      const { req, res, next } = createMockReqRes({
        unknown_field: "test",
      });

      await middleware.approveBookingRequestValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });
  });

  // ==========================================================================
  // REJECT BOOKING REQUEST VALIDATION
  // ==========================================================================

  describe("rejectBookingRequestValidatorMiddleware", () => {
    it("should call next() for valid rejection with enum reason", async () => {
      const { req, res, next } = createMockReqRes({
        rejection_reason_enum: "NOT_AVAILABLE",
      });

      await middleware.rejectBookingRequestValidatorMiddleware(req, res, next);

      expect(next).toHaveBeenCalledWith();
    });

    it("should return 400 for missing rejection_reason_enum", async () => {
      const { req, res, next } = createMockReqRes({});

      await middleware.rejectBookingRequestValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 for invalid rejection_reason_enum", async () => {
      const { req, res, next } = createMockReqRes({
        rejection_reason_enum: "INVALID_REASON",
      });

      await middleware.rejectBookingRequestValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should accept all valid rejection reason enums", async () => {
      const validReasons = [
        "NOT_AVAILABLE",
        "CHOOSE_DIFFERENT_TIME",
        "VEHICLE_NOT_AVAILABLE",
        "OTHER_PRIORITY",
        "STUDENT_NOT_READY",
        "WEATHER_CONDITIONS",
        "PERSONAL_REASONS",
        "OTHER",
      ];

      for (const reason of validReasons) {
        const { req, res, next } = createMockReqRes({
          rejection_reason_enum: reason,
          // Add custom reason for OTHER
          ...(reason === "OTHER" ? { rejection_reason: "Custom reason with at least 10 chars" } : {}),
        });

        await middleware.rejectBookingRequestValidatorMiddleware(req, res, next);

        if (reason !== "OTHER") {
          expect(next).toHaveBeenCalled();
        }
      }
    });

    it("should return 400 when OTHER selected without custom reason", async () => {
      const { req, res, next } = createMockReqRes({
        rejection_reason_enum: "OTHER",
      });

      await middleware.rejectBookingRequestValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 when OTHER selected with reason less than 10 chars", async () => {
      const { req, res, next } = createMockReqRes({
        rejection_reason_enum: "OTHER",
        rejection_reason: "short",
      });

      await middleware.rejectBookingRequestValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should call next() when OTHER selected with valid custom reason", async () => {
      const { req, res, next } = createMockReqRes({
        rejection_reason_enum: "OTHER",
        rejection_reason: "This is a valid custom reason with enough characters",
      });

      await middleware.rejectBookingRequestValidatorMiddleware(req, res, next);

      expect(next).toHaveBeenCalledWith();
    });

    it("should return 400 for rejection_reason exceeding max length", async () => {
      const { req, res, next } = createMockReqRes({
        rejection_reason_enum: "OTHER",
        rejection_reason: "a".repeat(501),
      });

      await middleware.rejectBookingRequestValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 for extra fields (strict mode)", async () => {
      const { req, res, next } = createMockReqRes({
        rejection_reason_enum: "NOT_AVAILABLE",
        extra_field: "not allowed",
      });

      await middleware.rejectBookingRequestValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });
  });

  // ==========================================================================
  // CREATE LESSON OFFER VALIDATION (Instructor)
  // ==========================================================================

  describe("createLessonOfferValidatorMiddleware", () => {
    const validOfferPayload = {
      student_id: "student-1",
      class_id: "class-B",
      product_id: "product-1",
      requested_start: getFutureDate(2),
      requested_end: getFutureDate(3),
      price: 50,
    };

    it("should call next() for valid offer payload", async () => {
      const { req, res, next } = createMockReqRes(validOfferPayload);

      await middleware.createLessonOfferValidatorMiddleware(req, res, next);

      expect(next).toHaveBeenCalledWith();
    });

    it("should return 400 for missing student_id", async () => {
      const { req, res, next } = createMockReqRes({
        ...validOfferPayload,
        student_id: undefined,
      });

      await middleware.createLessonOfferValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 for missing product_id", async () => {
      const { req, res, next } = createMockReqRes({
        ...validOfferPayload,
        product_id: undefined,
      });

      await middleware.createLessonOfferValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 when lesson starts less than 1 hour from now", async () => {
      const { req, res, next } = createMockReqRes({
        ...validOfferPayload,
        requested_start: new Date(Date.now() + 30 * 60 * 1000).toISOString(), // 30 mins from now
        requested_end: new Date(Date.now() + 90 * 60 * 1000).toISOString(), // 90 mins from now
      });

      await middleware.createLessonOfferValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringContaining("1 hour"),
        })
      );
    });

    it("should accept optional vehicle_id", async () => {
      const { req, res, next } = createMockReqRes({
        ...validOfferPayload,
        vehicle_id: "vehicle-1",
      });

      await middleware.createLessonOfferValidatorMiddleware(req, res, next);

      expect(next).toHaveBeenCalledWith();
    });
  });

  // ==========================================================================
  // DECLINE LESSON OFFER VALIDATION (Student)
  // ==========================================================================

  describe("declineLessonOfferValidatorMiddleware", () => {
    it("should call next() for empty body", async () => {
      const { req, res, next } = createMockReqRes({});

      await middleware.declineLessonOfferValidatorMiddleware(req, res, next);

      expect(next).toHaveBeenCalledWith();
    });

    it("should call next() for valid reason", async () => {
      const { req, res, next } = createMockReqRes({
        reason: "I have another appointment at this time",
      });

      await middleware.declineLessonOfferValidatorMiddleware(req, res, next);

      expect(next).toHaveBeenCalledWith();
    });

    it("should return 400 for reason exceeding max length", async () => {
      const { req, res, next } = createMockReqRes({
        reason: "a".repeat(501),
      });

      await middleware.declineLessonOfferValidatorMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });
  });
});
