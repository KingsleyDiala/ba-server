/**
 * Payment Reminder Validation Middleware Tests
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
      validationFailed: () => "Validation failed",
    },
  })),
}));

describe("Payment Reminder Validation Middleware", () => {
  let createReminderValidatorMiddleware: any;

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
      "../../../../src/middleware/validators/fahrschule/payment-reminder-validation-middleware.js"
    );
    createReminderValidatorMiddleware = middleware.createReminderValidatorMiddleware;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockStatus.mockReturnValue({ json: mockJson });
  });

  // =============================================================================
  // Create Reminder Validator
  // =============================================================================
  describe("createReminderValidatorMiddleware", () => {
    describe("Valid Input", () => {
      it("should call next() for FIRST_REMINDER type", async () => {
        const req = createMockRequest({ reminder_type: "FIRST_REMINDER" });
        const res = createMockResponse();

        await createReminderValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for SECOND_REMINDER type", async () => {
        const req = createMockRequest({ reminder_type: "SECOND_REMINDER" });
        const res = createMockResponse();

        await createReminderValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for THIRD_REMINDER type", async () => {
        const req = createMockRequest({ reminder_type: "THIRD_REMINDER" });
        const res = createMockResponse();

        await createReminderValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for FINAL_NOTICE type", async () => {
        const req = createMockRequest({ reminder_type: "FINAL_NOTICE" });
        const res = createMockResponse();

        await createReminderValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });
    });

    describe("Invalid Input", () => {
      it("should return 400 for missing reminder_type", async () => {
        const req = createMockRequest({});
        const res = createMockResponse();

        await createReminderValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockJson).toHaveBeenCalledWith(
          expect.objectContaining({
            success: false,
          })
        );
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for invalid reminder_type value", async () => {
        const req = createMockRequest({ reminder_type: "INVALID_TYPE" });
        const res = createMockResponse();

        await createReminderValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for lowercase reminder_type", async () => {
        const req = createMockRequest({ reminder_type: "first_reminder" });
        const res = createMockResponse();

        await createReminderValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for reminder_type as number", async () => {
        const req = createMockRequest({ reminder_type: 1 });
        const res = createMockResponse();

        await createReminderValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for null reminder_type", async () => {
        const req = createMockRequest({ reminder_type: null });
        const res = createMockResponse();

        await createReminderValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for empty string reminder_type", async () => {
        const req = createMockRequest({ reminder_type: "" });
        const res = createMockResponse();

        await createReminderValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for reminder_type with trailing space", async () => {
        const req = createMockRequest({ reminder_type: "FIRST_REMINDER " });
        const res = createMockResponse();

        await createReminderValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for reminder_type with leading space", async () => {
        const req = createMockRequest({ reminder_type: " FIRST_REMINDER" });
        const res = createMockResponse();

        await createReminderValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });
    });

    describe("Strict Mode - Extra Fields", () => {
      it("should return 400 for extra fields in strict mode", async () => {
        const req = createMockRequest({
          reminder_type: "FIRST_REMINDER",
          extra_field: "not_allowed",
        });
        const res = createMockResponse();

        await createReminderValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for multiple extra fields", async () => {
        const req = createMockRequest({
          reminder_type: "SECOND_REMINDER",
          field1: "value1",
          field2: "value2",
        });
        const res = createMockResponse();

        await createReminderValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });
    });

    describe("Error Response Format", () => {
      it("should return proper error structure", async () => {
        const req = createMockRequest({ reminder_type: "INVALID" });
        const res = createMockResponse();

        await createReminderValidatorMiddleware(req, res, mockNext);

        expect(mockJson).toHaveBeenCalledWith(
          expect.objectContaining({
            success: false,
            message: expect.any(String),
            errors: expect.any(Array),
          })
        );
      });

      it("should include validation errors array", async () => {
        const req = createMockRequest({});
        const res = createMockResponse();

        await createReminderValidatorMiddleware(req, res, mockNext);

        expect(mockJson).toHaveBeenCalledWith(
          expect.objectContaining({
            errors: expect.arrayContaining([
              expect.objectContaining({
                message: expect.any(String),
              }),
            ]),
          })
        );
      });
    });
  });

  // =============================================================================
  // Language Support
  // =============================================================================
  describe("Language Support", () => {
    it("should use language from request", async () => {
      const req = {
        body: { reminder_type: "INVALID" },
        getLanguage: () => "de",
      };
      const res = createMockResponse();

      await createReminderValidatorMiddleware(req, res, mockNext);

      expect(mockStatus).toHaveBeenCalledWith(400);
    });

    it("should default to English when no language function", async () => {
      const req = {
        body: { reminder_type: "INVALID" },
      };
      const res = createMockResponse();

      await createReminderValidatorMiddleware(req, res, mockNext);

      expect(mockStatus).toHaveBeenCalledWith(400);
    });
  });

  // =============================================================================
  // Reminder Type Business Logic
  // =============================================================================
  describe("Reminder Type Progression", () => {
    it("should validate typical reminder progression order", async () => {
      const reminderProgression = [
        "FIRST_REMINDER",
        "SECOND_REMINDER",
        "THIRD_REMINDER",
        "FINAL_NOTICE",
      ];

      for (const reminderType of reminderProgression) {
        const req = createMockRequest({ reminder_type: reminderType });
        const res = createMockResponse();
        jest.clearAllMocks();
        mockStatus.mockReturnValue({ json: mockJson });

        await createReminderValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      }
    });
  });
});
