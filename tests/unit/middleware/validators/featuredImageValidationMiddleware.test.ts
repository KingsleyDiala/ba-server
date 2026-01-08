/**
 * Featured Image Validation Middleware Tests
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// Mock BadRequestError
class MockBadRequestError extends Error {
  statusCode: number;
  details: any;
  constructor(message: string, details?: any) {
    super(message);
    this.name = "BadRequestError";
    this.statusCode = 400;
    this.details = details;
  }
}

// Mock appError
jest.unstable_mockModule("@/middleware/appError.js", () => ({
  __esModule: true,
  BadRequestError: MockBadRequestError,
}));

// Mock validation translation helper
jest.unstable_mockModule("@/utils/validation-translation-helper.js", () => ({
  __esModule: true,
  createValidationMessages: jest.fn(() => ({
    id: {
      uuidRequired: () => "Valid UUID is required",
    },
    general: {
      validationFailed: () => "Validation failed",
    },
  })),
}));

describe("Featured Image Validation Middleware", () => {
  let validateCreateFeaturedImage: any;
  let validateUpdateFeaturedImage: any;
  let validateFeaturedImageIdParam: any;

  const mockNext = jest.fn();
  const mockJson = jest.fn();
  const mockStatus = jest.fn(() => ({ json: mockJson }));

  const createMockRequest = (body: any = {}, params: any = {}) => ({
    body,
    params,
    getLanguage: () => "en",
  });

  const createMockResponse = () => ({
    status: mockStatus,
    json: mockJson,
  });

  const validUUID = "123e4567-e89b-12d3-a456-426614174000";
  const anotherValidUUID = "550e8400-e29b-41d4-a716-446655440000";

  beforeAll(async () => {
    const middleware = await import(
      "../../../../src/middleware/validators/fahrschule/featured-image-validation-middleware.js"
    );
    validateCreateFeaturedImage = middleware.validateCreateFeaturedImage;
    validateUpdateFeaturedImage = middleware.validateUpdateFeaturedImage;
    validateFeaturedImageIdParam = middleware.validateFeaturedImageIdParam;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockStatus.mockReturnValue({ json: mockJson });
  });

  // =============================================================================
  // validateCreateFeaturedImage
  // =============================================================================
  describe("validateCreateFeaturedImage", () => {
    describe("Valid Input", () => {
      it("should call next() for valid UUID file_id", () => {
        const req = createMockRequest({ file_id: validUUID });
        const res = createMockResponse();

        validateCreateFeaturedImage(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
      });

      it("should call next() for another valid UUID format", () => {
        const req = createMockRequest({ file_id: anotherValidUUID });
        const res = createMockResponse();

        validateCreateFeaturedImage(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
      });

      it("should call next() for UUID with uppercase letters", () => {
        const req = createMockRequest({ file_id: "123E4567-E89B-12D3-A456-426614174000" });
        const res = createMockResponse();

        validateCreateFeaturedImage(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
      });
    });

    describe("Invalid Input", () => {
      it("should throw BadRequestError for missing file_id", () => {
        const req = createMockRequest({});
        const res = createMockResponse();

        expect(() => validateCreateFeaturedImage(req, res, mockNext)).toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should throw BadRequestError for null file_id", () => {
        const req = createMockRequest({ file_id: null });
        const res = createMockResponse();

        expect(() => validateCreateFeaturedImage(req, res, mockNext)).toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should throw BadRequestError for empty string file_id", () => {
        const req = createMockRequest({ file_id: "" });
        const res = createMockResponse();

        expect(() => validateCreateFeaturedImage(req, res, mockNext)).toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should throw BadRequestError for invalid UUID format", () => {
        const req = createMockRequest({ file_id: "invalid-uuid" });
        const res = createMockResponse();

        expect(() => validateCreateFeaturedImage(req, res, mockNext)).toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should throw BadRequestError for UUID with wrong length", () => {
        const req = createMockRequest({ file_id: "123e4567-e89b-12d3-a456" });
        const res = createMockResponse();

        expect(() => validateCreateFeaturedImage(req, res, mockNext)).toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should throw BadRequestError for UUID with invalid characters", () => {
        const req = createMockRequest({ file_id: "123g4567-e89b-12d3-a456-426614174000" });
        const res = createMockResponse();

        expect(() => validateCreateFeaturedImage(req, res, mockNext)).toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should throw BadRequestError for numeric file_id", () => {
        const req = createMockRequest({ file_id: 12345 });
        const res = createMockResponse();

        expect(() => validateCreateFeaturedImage(req, res, mockNext)).toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should throw BadRequestError for UUID without hyphens", () => {
        const req = createMockRequest({ file_id: "123e4567e89b12d3a456426614174000" });
        const res = createMockResponse();

        expect(() => validateCreateFeaturedImage(req, res, mockNext)).toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });
    });

    describe("Language Support", () => {
      it("should use language from request", () => {
        const req = {
          body: { file_id: "invalid" },
          getLanguage: () => "de",
        };
        const res = createMockResponse();

        expect(() => validateCreateFeaturedImage(req, res, mockNext)).toThrow(MockBadRequestError);
      });

      it("should default to English when no language function", () => {
        const req = {
          body: { file_id: "invalid" },
        };
        const res = createMockResponse();

        expect(() => validateCreateFeaturedImage(req, res, mockNext)).toThrow(MockBadRequestError);
      });
    });
  });

  // =============================================================================
  // validateUpdateFeaturedImage
  // =============================================================================
  describe("validateUpdateFeaturedImage", () => {
    describe("Valid Input", () => {
      it("should call next() for valid UUID file_id", () => {
        const req = createMockRequest({ file_id: validUUID });
        const res = createMockResponse();

        validateUpdateFeaturedImage(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
      });

      it("should call next() for another valid UUID format", () => {
        const req = createMockRequest({ file_id: anotherValidUUID });
        const res = createMockResponse();

        validateUpdateFeaturedImage(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
      });
    });

    describe("Invalid Input", () => {
      it("should throw BadRequestError for missing file_id", () => {
        const req = createMockRequest({});
        const res = createMockResponse();

        expect(() => validateUpdateFeaturedImage(req, res, mockNext)).toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should throw BadRequestError for invalid UUID format", () => {
        const req = createMockRequest({ file_id: "not-a-uuid" });
        const res = createMockResponse();

        expect(() => validateUpdateFeaturedImage(req, res, mockNext)).toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should throw BadRequestError for empty string file_id", () => {
        const req = createMockRequest({ file_id: "" });
        const res = createMockResponse();

        expect(() => validateUpdateFeaturedImage(req, res, mockNext)).toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should throw BadRequestError for null file_id", () => {
        const req = createMockRequest({ file_id: null });
        const res = createMockResponse();

        expect(() => validateUpdateFeaturedImage(req, res, mockNext)).toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should throw BadRequestError for array file_id", () => {
        const req = createMockRequest({ file_id: [validUUID] });
        const res = createMockResponse();

        expect(() => validateUpdateFeaturedImage(req, res, mockNext)).toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });
    });
  });

  // =============================================================================
  // validateFeaturedImageIdParam
  // =============================================================================
  describe("validateFeaturedImageIdParam", () => {
    describe("Valid Input", () => {
      it("should call next() for valid UUID id in params", () => {
        const req = createMockRequest({}, { id: validUUID });
        const res = createMockResponse();

        validateFeaturedImageIdParam(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
      });

      it("should call next() for another valid UUID format", () => {
        const req = createMockRequest({}, { id: anotherValidUUID });
        const res = createMockResponse();

        validateFeaturedImageIdParam(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
      });

      it("should call next() for UUID with mixed case", () => {
        const req = createMockRequest({}, { id: "123E4567-e89B-12D3-a456-426614174000" });
        const res = createMockResponse();

        validateFeaturedImageIdParam(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
      });
    });

    describe("Invalid Input", () => {
      it("should throw BadRequestError for missing id param", () => {
        const req = createMockRequest({}, {});
        const res = createMockResponse();

        expect(() => validateFeaturedImageIdParam(req, res, mockNext)).toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should throw BadRequestError for invalid UUID in params", () => {
        const req = createMockRequest({}, { id: "invalid-id" });
        const res = createMockResponse();

        expect(() => validateFeaturedImageIdParam(req, res, mockNext)).toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should throw BadRequestError for empty string id", () => {
        const req = createMockRequest({}, { id: "" });
        const res = createMockResponse();

        expect(() => validateFeaturedImageIdParam(req, res, mockNext)).toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should throw BadRequestError for numeric id", () => {
        const req = createMockRequest({}, { id: "12345" });
        const res = createMockResponse();

        expect(() => validateFeaturedImageIdParam(req, res, mockNext)).toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should throw BadRequestError for UUID-like but wrong format", () => {
        const req = createMockRequest({}, { id: "123e4567-e89b-12d3-a456" });
        const res = createMockResponse();

        expect(() => validateFeaturedImageIdParam(req, res, mockNext)).toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should throw BadRequestError for extra characters in UUID", () => {
        const req = createMockRequest({}, { id: "123e4567-e89b-12d3-a456-426614174000-extra" });
        const res = createMockResponse();

        expect(() => validateFeaturedImageIdParam(req, res, mockNext)).toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });
    });

    describe("Language Support", () => {
      it("should use language from request for error messages", () => {
        const req = {
          body: {},
          params: { id: "invalid" },
          getLanguage: () => "de",
        };
        const res = createMockResponse();

        expect(() => validateFeaturedImageIdParam(req, res, mockNext)).toThrow(MockBadRequestError);
      });

      it("should default to English when no getLanguage function", () => {
        const req = {
          body: {},
          params: { id: "invalid" },
        };
        const res = createMockResponse();

        expect(() => validateFeaturedImageIdParam(req, res, mockNext)).toThrow(MockBadRequestError);
      });
    });
  });

  // =============================================================================
  // Edge Cases
  // =============================================================================
  describe("Edge Cases", () => {
    it("should handle request with both valid body and params", () => {
      const req = createMockRequest({ file_id: validUUID }, { id: anotherValidUUID });
      const res = createMockResponse();

      // validateCreateFeaturedImage only cares about body
      validateCreateFeaturedImage(req, res, mockNext);
      expect(mockNext).toHaveBeenCalled();

      mockNext.mockClear();

      // validateFeaturedImageIdParam only cares about params
      validateFeaturedImageIdParam(req, res, mockNext);
      expect(mockNext).toHaveBeenCalled();
    });

    it("should reject UUID v1 format if strict v4 is required", () => {
      // UUID v1 (time-based) - typically has specific version bits
      // Most UUID validators accept any valid UUID format
      const uuidV1 = "6ba7b810-9dad-11d1-80b4-00c04fd430c8";
      const req = createMockRequest({ file_id: uuidV1 });
      const res = createMockResponse();

      // This should still pass as Zod's uuid() accepts all UUID versions
      validateCreateFeaturedImage(req, res, mockNext);
      expect(mockNext).toHaveBeenCalled();
    });

    it("should handle undefined file_id", () => {
      const req = createMockRequest({ file_id: undefined });
      const res = createMockResponse();

      expect(() => validateCreateFeaturedImage(req, res, mockNext)).toThrow(MockBadRequestError);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should handle object file_id", () => {
      const req = createMockRequest({ file_id: { id: validUUID } });
      const res = createMockResponse();

      expect(() => validateCreateFeaturedImage(req, res, mockNext)).toThrow(MockBadRequestError);
      expect(mockNext).not.toHaveBeenCalled();
    });
  });
});
