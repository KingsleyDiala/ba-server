/**
 * Lesson Template Validation Middleware Tests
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
      requiredField: () => "This field is required",
      numericRequired: () => "Must be a positive number",
      maxLength: (max: number) => `Maximum ${max} characters allowed`,
      validationFailed: () => "Validation failed",
    },
    id: {
      required: () => "ID is required",
      invalidFormat: () => "Invalid ID format",
    },
  })),
}));

describe("Lesson Template Validation Middleware", () => {
  let createLessonTemplateValidatorMiddleware: any;
  let updateLessonTemplateValidatorMiddleware: any;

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
      "../../../../src/middleware/validators/fahrschule/lessonTemplateValidationMiddleware.js"
    );
    createLessonTemplateValidatorMiddleware = middleware.createLessonTemplateValidatorMiddleware;
    updateLessonTemplateValidatorMiddleware = middleware.updateLessonTemplateValidatorMiddleware;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockStatus.mockReturnValue({ json: mockJson });
  });

  describe("createLessonTemplateValidatorMiddleware", () => {
    const validTemplateData = {
      name: "Standard Fahrstunde",
      duration_minutes: 45,
    };

    describe("Valid Input", () => {
      it("should call next() for valid template with required fields", async () => {
        const req = createMockRequest(validTemplateData);
        const res = createMockResponse();
        await createLessonTemplateValidatorMiddleware(req, res, mockNext);
        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for valid template with all fields", async () => {
        const req = createMockRequest({
          ...validTemplateData,
          description: "Eine standardmäßige 45-minütige Fahrstunde",
          chapter_ids: ["chapter-1", "chapter-2"],
          instructor_id: "instructor-123",
        });
        const res = createMockResponse();
        await createLessonTemplateValidatorMiddleware(req, res, mockNext);
        expect(mockNext).toHaveBeenCalled();
      });

      it("should accept name at maximum length (200 chars)", async () => {
        const req = createMockRequest({ ...validTemplateData, name: "N".repeat(200) });
        const res = createMockResponse();
        await createLessonTemplateValidatorMiddleware(req, res, mockNext);
        expect(mockNext).toHaveBeenCalled();
      });

      it("should accept description at maximum length (1000 chars)", async () => {
        const req = createMockRequest({ ...validTemplateData, description: "D".repeat(1000) });
        const res = createMockResponse();
        await createLessonTemplateValidatorMiddleware(req, res, mockNext);
        expect(mockNext).toHaveBeenCalled();
      });

      it("should accept null description", async () => {
        const req = createMockRequest({ ...validTemplateData, description: null });
        const res = createMockResponse();
        await createLessonTemplateValidatorMiddleware(req, res, mockNext);
        expect(mockNext).toHaveBeenCalled();
      });

      it("should accept duration_minutes at maximum (600 mins)", async () => {
        const req = createMockRequest({ ...validTemplateData, duration_minutes: 600 });
        const res = createMockResponse();
        await createLessonTemplateValidatorMiddleware(req, res, mockNext);
        expect(mockNext).toHaveBeenCalled();
      });

      it("should accept null chapter_ids", async () => {
        const req = createMockRequest({ ...validTemplateData, chapter_ids: null });
        const res = createMockResponse();
        await createLessonTemplateValidatorMiddleware(req, res, mockNext);
        expect(mockNext).toHaveBeenCalled();
      });

      it("should accept null instructor_id", async () => {
        const req = createMockRequest({ ...validTemplateData, instructor_id: null });
        const res = createMockResponse();
        await createLessonTemplateValidatorMiddleware(req, res, mockNext);
        expect(mockNext).toHaveBeenCalled();
      });
    });

    describe("Invalid Input", () => {
      it("should return 400 for missing name", async () => {
        const { name, ...dataWithoutName } = validTemplateData;
        const req = createMockRequest(dataWithoutName);
        const res = createMockResponse();
        await createLessonTemplateValidatorMiddleware(req, res, mockNext);
        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for empty name", async () => {
        const req = createMockRequest({ ...validTemplateData, name: "" });
        const res = createMockResponse();
        await createLessonTemplateValidatorMiddleware(req, res, mockNext);
        expect(mockStatus).toHaveBeenCalledWith(400);
      });

      it("should return 400 for missing duration_minutes", async () => {
        const { duration_minutes, ...data } = validTemplateData;
        const req = createMockRequest(data);
        const res = createMockResponse();
        await createLessonTemplateValidatorMiddleware(req, res, mockNext);
        expect(mockStatus).toHaveBeenCalledWith(400);
      });

      it("should return 400 for name exceeding 200 characters", async () => {
        const req = createMockRequest({ ...validTemplateData, name: "N".repeat(201) });
        const res = createMockResponse();
        await createLessonTemplateValidatorMiddleware(req, res, mockNext);
        expect(mockStatus).toHaveBeenCalledWith(400);
      });

      it("should return 400 for description exceeding 1000 characters", async () => {
        const req = createMockRequest({ ...validTemplateData, description: "D".repeat(1001) });
        const res = createMockResponse();
        await createLessonTemplateValidatorMiddleware(req, res, mockNext);
        expect(mockStatus).toHaveBeenCalledWith(400);
      });

      it("should return 400 for non-integer duration_minutes", async () => {
        const req = createMockRequest({ ...validTemplateData, duration_minutes: 45.5 });
        const res = createMockResponse();
        await createLessonTemplateValidatorMiddleware(req, res, mockNext);
        expect(mockStatus).toHaveBeenCalledWith(400);
      });

      it("should return 400 for zero duration_minutes", async () => {
        const req = createMockRequest({ ...validTemplateData, duration_minutes: 0 });
        const res = createMockResponse();
        await createLessonTemplateValidatorMiddleware(req, res, mockNext);
        expect(mockStatus).toHaveBeenCalledWith(400);
      });

      it("should return 400 for negative duration_minutes", async () => {
        const req = createMockRequest({ ...validTemplateData, duration_minutes: -45 });
        const res = createMockResponse();
        await createLessonTemplateValidatorMiddleware(req, res, mockNext);
        expect(mockStatus).toHaveBeenCalledWith(400);
      });

      it("should return 400 for duration_minutes exceeding 600", async () => {
        const req = createMockRequest({ ...validTemplateData, duration_minutes: 601 });
        const res = createMockResponse();
        await createLessonTemplateValidatorMiddleware(req, res, mockNext);
        expect(mockStatus).toHaveBeenCalledWith(400);
      });

      it("should return 400 for empty string in chapter_ids array", async () => {
        const req = createMockRequest({ ...validTemplateData, chapter_ids: ["valid-id", ""] });
        const res = createMockResponse();
        await createLessonTemplateValidatorMiddleware(req, res, mockNext);
        expect(mockStatus).toHaveBeenCalledWith(400);
      });

      it("should return 400 for instructor_id exceeding 36 characters", async () => {
        const req = createMockRequest({ ...validTemplateData, instructor_id: "I".repeat(37) });
        const res = createMockResponse();
        await createLessonTemplateValidatorMiddleware(req, res, mockNext);
        expect(mockStatus).toHaveBeenCalledWith(400);
      });
    });
  });

  describe("updateLessonTemplateValidatorMiddleware", () => {
    describe("Valid Input", () => {
      it("should call next() for empty body (all fields optional)", async () => {
        const req = createMockRequest({});
        const res = createMockResponse();
        await updateLessonTemplateValidatorMiddleware(req, res, mockNext);
        expect(mockNext).toHaveBeenCalled();
      });

      it("should call next() for partial update with name only", async () => {
        const req = createMockRequest({ name: "Updated Template Name" });
        const res = createMockResponse();
        await updateLessonTemplateValidatorMiddleware(req, res, mockNext);
        expect(mockNext).toHaveBeenCalled();
      });

      it("should call next() for partial update with duration_minutes only", async () => {
        const req = createMockRequest({ duration_minutes: 90 });
        const res = createMockResponse();
        await updateLessonTemplateValidatorMiddleware(req, res, mockNext);
        expect(mockNext).toHaveBeenCalled();
      });

      it("should accept null values for optional fields", async () => {
        const req = createMockRequest({ description: null, chapter_ids: null, instructor_id: null });
        const res = createMockResponse();
        await updateLessonTemplateValidatorMiddleware(req, res, mockNext);
        expect(mockNext).toHaveBeenCalled();
      });
    });

    describe("Invalid Input", () => {
      it("should return 400 for empty name", async () => {
        const req = createMockRequest({ name: "" });
        const res = createMockResponse();
        await updateLessonTemplateValidatorMiddleware(req, res, mockNext);
        expect(mockStatus).toHaveBeenCalledWith(400);
      });

      it("should return 400 for name exceeding 200 characters", async () => {
        const req = createMockRequest({ name: "N".repeat(201) });
        const res = createMockResponse();
        await updateLessonTemplateValidatorMiddleware(req, res, mockNext);
        expect(mockStatus).toHaveBeenCalledWith(400);
      });

      it("should return 400 for negative duration_minutes", async () => {
        const req = createMockRequest({ duration_minutes: -30 });
        const res = createMockResponse();
        await updateLessonTemplateValidatorMiddleware(req, res, mockNext);
        expect(mockStatus).toHaveBeenCalledWith(400);
      });

      it("should return 400 for duration_minutes exceeding 600", async () => {
        const req = createMockRequest({ duration_minutes: 700 });
        const res = createMockResponse();
        await updateLessonTemplateValidatorMiddleware(req, res, mockNext);
        expect(mockStatus).toHaveBeenCalledWith(400);
      });
    });
  });

  describe("Language Support", () => {
    it("should use language from request for create", async () => {
      const req = { body: { name: "" }, getLanguage: () => "de" };
      const res = createMockResponse();
      await createLessonTemplateValidatorMiddleware(req, res, mockNext);
      expect(mockStatus).toHaveBeenCalledWith(400);
    });

    it("should default to English when no language function", async () => {
      const req = { body: { name: "" } };
      const res = createMockResponse();
      await createLessonTemplateValidatorMiddleware(req, res, mockNext);
      expect(mockStatus).toHaveBeenCalledWith(400);
    });
  });
});
