/**
 * Test Planner Validation Middleware Tests
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn((fn: any) => fn),
}));

// Mock validation translation helper
jest.unstable_mockModule("@/utils/validation-translation-helper.js", () => ({
  __esModule: true,
  createValidationMessages: jest.fn(() => ({
    general: {
      required: (field: string) => `${field} is required`,
      minLength: (min: number) => `Minimum ${min} characters required`,
      maxLength: (max: number) => `Maximum ${max} characters allowed`,
      atLeastOneField: () => "At least one item is required",
      validationFailed: () => "Validation failed",
    },
    date: {
      validDateRequired: () => "A valid date is required",
      invalid: () => "Invalid date format",
    },
  })),
}));

// Mock the Types module with enums
jest.unstable_mockModule("@/services/Types/index.js", () => ({
  __esModule: true,
  TrainingTestType: {
    THEORY: "THEORY",
    PRACTICAL: "PRACTICAL",
  },
  ExamStatus: {
    SCHEDULED: "SCHEDULED",
    COMPLETED: "COMPLETED",
    CANCELLED: "CANCELLED",
    PASSED: "PASSED",
    FAILED: "FAILED",
  },
}));

describe("Test Planner Validation Middleware", () => {
  let createTestPlannerValidatorMiddleware: any;
  let updateTestPlannerValidatorMiddleware: any;

  const mockNext = jest.fn();
  const mockJson = jest.fn();
  const mockStatus = jest.fn(() => ({ json: mockJson }));

  const createMockRequest = (body: any = {}) => ({
    body,
    getLanguage: () => "en",
  });

  const createMockResponse = () => ({
    status: mockStatus,
    json: mockJson,
  });

  beforeAll(async () => {
    const middleware = await import(
      "../../../../src/middleware/validators/fahrschule/testPlannerMiddleware.js"
    );
    createTestPlannerValidatorMiddleware = middleware.createTestPlannerValidatorMiddleware;
    updateTestPlannerValidatorMiddleware = middleware.updateTestPlannerValidatorMiddleware;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockStatus.mockReturnValue({ json: mockJson });
  });

  // =============================================================================
  // Create Test Planner Validator
  // =============================================================================
  describe("createTestPlannerValidatorMiddleware", () => {
    const validTestPlannerData = {
      type: "THEORY",
      test_center: "TÜV Berlin",
      date: "2024-06-15T10:00:00.000Z",
      seats_available: 20,
      classes: ["class-B", "class-BE"],
    };

    describe("Valid Input", () => {
      it("should call next() for valid THEORY test planner", async () => {
        const req = createMockRequest(validTestPlannerData);
        const res = createMockResponse();

        await createTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for valid PRACTICAL test planner", async () => {
        const req = createMockRequest({
          ...validTestPlannerData,
          type: "PRACTICAL",
        });
        const res = createMockResponse();

        await createTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() with optional status field", async () => {
        const req = createMockRequest({
          ...validTestPlannerData,
          status: "SCHEDULED",
        });
        const res = createMockResponse();

        await createTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() with optional seats_booked field", async () => {
        const req = createMockRequest({
          ...validTestPlannerData,
          seats_booked: 5,
        });
        const res = createMockResponse();

        await createTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() with optional notes field", async () => {
        const req = createMockRequest({
          ...validTestPlannerData,
          notes: "Special instructions for the test",
        });
        const res = createMockResponse();

        await createTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should accept notes at maximum length (500 chars)", async () => {
        const req = createMockRequest({
          ...validTestPlannerData,
          notes: "N".repeat(500),
        });
        const res = createMockResponse();

        await createTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should accept test_center at minimum length (6 chars)", async () => {
        const req = createMockRequest({
          ...validTestPlannerData,
          test_center: "TÜV AB",
        });
        const res = createMockResponse();

        await createTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should accept seats_available of 0", async () => {
        const req = createMockRequest({
          ...validTestPlannerData,
          seats_available: 0,
        });
        const res = createMockResponse();

        await createTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should convert seats_available from string to number", async () => {
        const req = createMockRequest({
          ...validTestPlannerData,
          seats_available: "25",
        });
        const res = createMockResponse();

        await createTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(req.body.seats_available).toBe(25);
      });

      it("should convert seats_booked from string to number", async () => {
        const req = createMockRequest({
          ...validTestPlannerData,
          seats_booked: "10",
        });
        const res = createMockResponse();

        await createTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(req.body.seats_booked).toBe(10);
      });

      it("should accept all valid exam statuses", async () => {
        const statuses = ["SCHEDULED", "COMPLETED", "CANCELLED", "PASSED", "FAILED"];
        for (const status of statuses) {
          const req = createMockRequest({
            ...validTestPlannerData,
            status,
          });
          const res = createMockResponse();
          jest.clearAllMocks();
          mockStatus.mockReturnValue({ json: mockJson });

          await createTestPlannerValidatorMiddleware(req, res, mockNext);

          expect(mockNext).toHaveBeenCalled();
        }
      });

      it("should accept single class in classes array", async () => {
        const req = createMockRequest({
          ...validTestPlannerData,
          classes: ["class-B"],
        });
        const res = createMockResponse();

        await createTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should accept multiple classes in classes array", async () => {
        const req = createMockRequest({
          ...validTestPlannerData,
          classes: ["class-A", "class-B", "class-BE", "class-C"],
        });
        const res = createMockResponse();

        await createTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });
    });

    describe("Invalid Input", () => {
      it("should return 400 for missing type", async () => {
        const { type, ...dataWithoutType } = validTestPlannerData;
        const req = createMockRequest(dataWithoutType);
        const res = createMockResponse();

        await createTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockJson).toHaveBeenCalledWith(
          expect.objectContaining({
            success: false,
          })
        );
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for invalid type value", async () => {
        const req = createMockRequest({
          ...validTestPlannerData,
          type: "INVALID_TYPE",
        });
        const res = createMockResponse();

        await createTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for missing test_center", async () => {
        const { test_center, ...dataWithoutCenter } = validTestPlannerData;
        const req = createMockRequest(dataWithoutCenter);
        const res = createMockResponse();

        await createTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for test_center less than 6 characters", async () => {
        const req = createMockRequest({
          ...validTestPlannerData,
          test_center: "TÜV",
        });
        const res = createMockResponse();

        await createTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for missing date", async () => {
        const { date, ...dataWithoutDate } = validTestPlannerData;
        const req = createMockRequest(dataWithoutDate);
        const res = createMockResponse();

        await createTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for invalid date format", async () => {
        const req = createMockRequest({
          ...validTestPlannerData,
          date: "invalid-date",
        });
        const res = createMockResponse();

        await createTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for missing seats_available", async () => {
        const { seats_available, ...dataWithoutSeats } = validTestPlannerData;
        const req = createMockRequest(dataWithoutSeats);
        const res = createMockResponse();

        await createTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for negative seats_available", async () => {
        const req = createMockRequest({
          ...validTestPlannerData,
          seats_available: -5,
        });
        const res = createMockResponse();

        await createTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for non-integer seats_available", async () => {
        const req = createMockRequest({
          ...validTestPlannerData,
          seats_available: 10.5,
        });
        const res = createMockResponse();

        await createTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for negative seats_booked", async () => {
        const req = createMockRequest({
          ...validTestPlannerData,
          seats_booked: -1,
        });
        const res = createMockResponse();

        await createTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for missing classes", async () => {
        const { classes, ...dataWithoutClasses } = validTestPlannerData;
        const req = createMockRequest(dataWithoutClasses);
        const res = createMockResponse();

        await createTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for empty classes array", async () => {
        const req = createMockRequest({
          ...validTestPlannerData,
          classes: [],
        });
        const res = createMockResponse();

        await createTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for notes exceeding 500 characters", async () => {
        const req = createMockRequest({
          ...validTestPlannerData,
          notes: "N".repeat(501),
        });
        const res = createMockResponse();

        await createTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for invalid status value", async () => {
        const req = createMockRequest({
          ...validTestPlannerData,
          status: "INVALID_STATUS",
        });
        const res = createMockResponse();

        await createTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });
    });
  });

  // =============================================================================
  // Update Test Planner Validator
  // =============================================================================
  describe("updateTestPlannerValidatorMiddleware", () => {
    describe("Valid Input", () => {
      it("should call next() for empty body (all fields optional)", async () => {
        const req = createMockRequest({});
        const res = createMockResponse();

        await updateTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for partial update with type only", async () => {
        const req = createMockRequest({ type: "PRACTICAL" });
        const res = createMockResponse();

        await updateTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for partial update with seats_available only", async () => {
        const req = createMockRequest({ seats_available: 30 });
        const res = createMockResponse();

        await updateTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for partial update with status only", async () => {
        const req = createMockRequest({ status: "COMPLETED" });
        const res = createMockResponse();

        await updateTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should accept valid deleted_at datetime", async () => {
        const req = createMockRequest({
          deleted_at: "2024-06-20T12:00:00.000Z",
        });
        const res = createMockResponse();

        await updateTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should accept valid archived_at datetime", async () => {
        const req = createMockRequest({
          archived_at: "2024-06-20T12:00:00.000Z",
        });
        const res = createMockResponse();

        await updateTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should convert seats_available from string to number", async () => {
        const req = createMockRequest({ seats_available: "15" });
        const res = createMockResponse();

        await updateTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(req.body.seats_available).toBe(15);
      });

      it("should convert seats_booked from string to number", async () => {
        const req = createMockRequest({ seats_booked: "8" });
        const res = createMockResponse();

        await updateTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(req.body.seats_booked).toBe(8);
      });

      it("should accept empty string for deleted_at (falsy)", async () => {
        const req = createMockRequest({ deleted_at: "" });
        const res = createMockResponse();

        await updateTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });
    });

    describe("Invalid Input", () => {
      it("should return 400 for invalid type value", async () => {
        const req = createMockRequest({ type: "INVALID_TYPE" });
        const res = createMockResponse();

        await updateTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for negative seats_available", async () => {
        const req = createMockRequest({ seats_available: -10 });
        const res = createMockResponse();

        await updateTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for invalid deleted_at date format", async () => {
        const req = createMockRequest({ deleted_at: "invalid-date" });
        const res = createMockResponse();

        await updateTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for invalid archived_at date format", async () => {
        const req = createMockRequest({ archived_at: "not-a-date" });
        const res = createMockResponse();

        await updateTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for test_center less than 6 characters", async () => {
        const req = createMockRequest({ test_center: "TÜV" });
        const res = createMockResponse();

        await updateTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for empty classes array", async () => {
        const req = createMockRequest({ classes: [] });
        const res = createMockResponse();

        await updateTestPlannerValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });
    });
  });

  // =============================================================================
  // Language Support
  // =============================================================================
  describe("Language Support", () => {
    it("should use language from request", async () => {
      const req = {
        body: { type: "INVALID" },
        getLanguage: () => "de",
      };
      const res = createMockResponse();

      await createTestPlannerValidatorMiddleware(req, res, mockNext);

      expect(mockStatus).toHaveBeenCalledWith(400);
    });

    it("should default to English when no language function", async () => {
      const req = {
        body: { type: "INVALID" },
      };
      const res = createMockResponse();

      await createTestPlannerValidatorMiddleware(req, res, mockNext);

      expect(mockStatus).toHaveBeenCalledWith(400);
    });
  });
});
