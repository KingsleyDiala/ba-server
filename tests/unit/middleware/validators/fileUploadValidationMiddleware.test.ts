/**
 * File Upload Validation Middleware Tests
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// Mock BadRequestError
class MockBadRequestError extends Error {
  statusCode: number;
  constructor(message: string) {
    super(message);
    this.name = "BadRequestError";
    this.statusCode = 400;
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
      required: () => "ID is required",
      atLeastOneRequired: () => "At least one ID is required",
    },
    file: {
      nameRequired: () => "File is required",
      invalidFileId: () => "Invalid file ID",
    },
    general: {
      validationFailed: () => "Validation failed",
    },
  })),
}));

describe("File Upload Validation Middleware", () => {
  let validateUploadFile: any;
  let validateUpdateFile: any;
  let validateDeleteFiles: any;

  const mockNext = jest.fn();
  const mockJson = jest.fn();
  const mockStatus = jest.fn(() => ({ json: mockJson }));

  const createMockRequest = (options: {
    body?: any;
    params?: any;
    query?: any;
    files?: any;
  } = {}) => ({
    body: options.body || {},
    params: options.params || {},
    query: options.query || {},
    files: options.files,
    getLanguage: () => "en",
  });

  const createMockResponse = () => ({
    status: mockStatus,
    json: mockJson,
  });

  const mockFile = {
    name: "test-file.pdf",
    size: 1024,
    mimetype: "application/pdf",
  };

  beforeAll(async () => {
    const middleware = await import(
      "../../../../src/middleware/validators/fahrschule/file-upload-validation-middleware.js"
    );
    validateUploadFile = middleware.validateUploadFile;
    validateUpdateFile = middleware.validateUpdateFile;
    validateDeleteFiles = middleware.validateDeleteFiles;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockStatus.mockReturnValue({ json: mockJson });
  });

  // =============================================================================
  // validateUploadFile
  // =============================================================================
  describe("validateUploadFile", () => {
    describe("Valid Input", () => {
      it("should call next() when file is present", () => {
        const req = createMockRequest({ files: { file: mockFile } });
        const res = createMockResponse();

        validateUploadFile(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
      });

      it("should call next() when file has minimal properties", () => {
        const req = createMockRequest({ files: { file: { name: "test.txt" } } });
        const res = createMockResponse();

        validateUploadFile(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
      });

      it("should call next() when multiple files are present", () => {
        const req = createMockRequest({
          files: {
            file: mockFile,
            otherFile: { name: "other.txt" },
          },
        });
        const res = createMockResponse();

        validateUploadFile(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
      });
    });

    describe("Invalid Input", () => {
      it("should throw BadRequestError when files object is missing", () => {
        const req = createMockRequest({});
        const res = createMockResponse();

        expect(() => validateUploadFile(req, res, mockNext)).toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should throw BadRequestError when files object is null", () => {
        const req = createMockRequest({ files: null });
        const res = createMockResponse();

        expect(() => validateUploadFile(req, res, mockNext)).toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should throw BadRequestError when files object is empty", () => {
        const req = createMockRequest({ files: {} });
        const res = createMockResponse();

        expect(() => validateUploadFile(req, res, mockNext)).toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should throw BadRequestError when file key is missing", () => {
        const req = createMockRequest({ files: { otherFile: mockFile } });
        const res = createMockResponse();

        expect(() => validateUploadFile(req, res, mockNext)).toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should throw BadRequestError when file is null", () => {
        const req = createMockRequest({ files: { file: null } });
        const res = createMockResponse();

        expect(() => validateUploadFile(req, res, mockNext)).toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should throw BadRequestError when file is undefined", () => {
        const req = createMockRequest({ files: { file: undefined } });
        const res = createMockResponse();

        expect(() => validateUploadFile(req, res, mockNext)).toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });
    });

    describe("Language Support", () => {
      it("should use language from request for error messages", () => {
        const req = {
          body: {},
          params: {},
          query: {},
          files: undefined,
          getLanguage: () => "de",
        };
        const res = createMockResponse();

        expect(() => validateUploadFile(req, res, mockNext)).toThrow(MockBadRequestError);
      });

      it("should default to English when no getLanguage function", () => {
        const req = {
          body: {},
          params: {},
          query: {},
          files: undefined,
        };
        const res = createMockResponse();

        expect(() => validateUploadFile(req, res, mockNext)).toThrow(MockBadRequestError);
      });
    });
  });

  // =============================================================================
  // validateUpdateFile
  // =============================================================================
  describe("validateUpdateFile", () => {
    describe("Valid Input", () => {
      it("should call next() with valid id and file", () => {
        const req = createMockRequest({
          params: { id: "file-123" },
          files: { file: mockFile },
        });
        const res = createMockResponse();

        validateUpdateFile(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
      });

      it("should call next() with UUID id and file", () => {
        const req = createMockRequest({
          params: { id: "123e4567-e89b-12d3-a456-426614174000" },
          files: { file: mockFile },
        });
        const res = createMockResponse();

        validateUpdateFile(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
      });

      it("should call next() with numeric string id and file", () => {
        const req = createMockRequest({
          params: { id: "12345" },
          files: { file: mockFile },
        });
        const res = createMockResponse();

        validateUpdateFile(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
      });
    });

    describe("Invalid Input - Missing ID", () => {
      it("should throw BadRequestError for missing id param", () => {
        const req = createMockRequest({
          params: {},
          files: { file: mockFile },
        });
        const res = createMockResponse();

        expect(() => validateUpdateFile(req, res, mockNext)).toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should throw BadRequestError for empty id param", () => {
        const req = createMockRequest({
          params: { id: "" },
          files: { file: mockFile },
        });
        const res = createMockResponse();

        expect(() => validateUpdateFile(req, res, mockNext)).toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });
    });

    describe("Invalid Input - Missing File", () => {
      it("should throw BadRequestError when file is missing", () => {
        const req = createMockRequest({
          params: { id: "file-123" },
          files: undefined,
        });
        const res = createMockResponse();

        expect(() => validateUpdateFile(req, res, mockNext)).toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should throw BadRequestError when files object is empty", () => {
        const req = createMockRequest({
          params: { id: "file-123" },
          files: {},
        });
        const res = createMockResponse();

        expect(() => validateUpdateFile(req, res, mockNext)).toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should throw BadRequestError when file key is null", () => {
        const req = createMockRequest({
          params: { id: "file-123" },
          files: { file: null },
        });
        const res = createMockResponse();

        expect(() => validateUpdateFile(req, res, mockNext)).toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });
    });
  });

  // =============================================================================
  // validateDeleteFiles
  // =============================================================================
  describe("validateDeleteFiles", () => {
    describe("Single Deletion via URL Parameter", () => {
      it("should call next() for valid fileId in params", () => {
        const req = createMockRequest({
          params: { fileId: "file-123" },
        });
        const res = createMockResponse();

        validateDeleteFiles(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for UUID fileId in params", () => {
        const req = createMockRequest({
          params: { fileId: "123e4567-e89b-12d3-a456-426614174000" },
        });
        const res = createMockResponse();

        validateDeleteFiles(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
      });

      it("should return 400 for empty fileId in params", () => {
        const req = createMockRequest({
          params: { fileId: "" },
        });
        const res = createMockResponse();

        validateDeleteFiles(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockJson).toHaveBeenCalledWith(
          expect.objectContaining({
            success: false,
          })
        );
        expect(mockNext).not.toHaveBeenCalled();
      });
    });

    describe("Multiple Deletion via Body", () => {
      it("should call next() for valid fileIds array", () => {
        const req = createMockRequest({
          body: { fileIds: ["file-1", "file-2", "file-3"] },
        });
        const res = createMockResponse();

        validateDeleteFiles(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for single item fileIds array", () => {
        const req = createMockRequest({
          body: { fileIds: ["file-1"] },
        });
        const res = createMockResponse();

        validateDeleteFiles(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
      });

      it("should return 400 for empty fileIds array", () => {
        const req = createMockRequest({
          body: { fileIds: [] },
        });
        const res = createMockResponse();

        validateDeleteFiles(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockJson).toHaveBeenCalledWith(
          expect.objectContaining({
            success: false,
            message: expect.any(String),
            errors: expect.any(Array),
          })
        );
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for fileIds array with empty strings", () => {
        const req = createMockRequest({
          body: { fileIds: [""] },
        });
        const res = createMockResponse();

        validateDeleteFiles(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for fileIds with mixed valid and empty", () => {
        const req = createMockRequest({
          body: { fileIds: ["file-1", "", "file-3"] },
        });
        const res = createMockResponse();

        validateDeleteFiles(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });
    });

    describe("Single Deletion via Query Parameter", () => {
      it("should call next() for valid fileId in query", () => {
        const req = createMockRequest({
          query: { fileId: "file-123" },
        });
        const res = createMockResponse();

        validateDeleteFiles(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for UUID fileId in query", () => {
        const req = createMockRequest({
          query: { fileId: "123e4567-e89b-12d3-a456-426614174000" },
        });
        const res = createMockResponse();

        validateDeleteFiles(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
      });

      it("should return 400 for empty fileId in query", () => {
        const req = createMockRequest({
          query: { fileId: "" },
        });
        const res = createMockResponse();

        validateDeleteFiles(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockJson).toHaveBeenCalledWith(
          expect.objectContaining({
            success: false,
          })
        );
        expect(mockNext).not.toHaveBeenCalled();
      });
    });

    describe("No Valid Input", () => {
      it("should return 400 when no fileId source is provided", () => {
        const req = createMockRequest({});
        const res = createMockResponse();

        validateDeleteFiles(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockJson).toHaveBeenCalledWith(
          expect.objectContaining({
            success: false,
          })
        );
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for array fileId in query", () => {
        const req = createMockRequest({
          query: { fileId: ["file-1", "file-2"] },
        });
        const res = createMockResponse();

        validateDeleteFiles(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for numeric fileId in query", () => {
        const req = createMockRequest({
          query: { fileId: 123 },
        });
        const res = createMockResponse();

        validateDeleteFiles(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });
    });

    describe("Priority Order", () => {
      it("should prioritize params over body", () => {
        const req = createMockRequest({
          params: { fileId: "param-file" },
          body: { fileIds: ["body-file-1", "body-file-2"] },
        });
        const res = createMockResponse();

        validateDeleteFiles(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        // Params should be checked first
      });

      it("should prioritize body array over query string", () => {
        const req = createMockRequest({
          body: { fileIds: ["body-file-1"] },
          query: { fileId: "query-file" },
        });
        const res = createMockResponse();

        validateDeleteFiles(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        // Body array should be checked before query
      });

      it("should fall back to query when params and body are invalid", () => {
        const req = createMockRequest({
          params: {},
          body: {},
          query: { fileId: "query-file" },
        });
        const res = createMockResponse();

        validateDeleteFiles(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
      });
    });

    describe("Language Support", () => {
      it("should use language from request for error messages", () => {
        const req = {
          body: {},
          params: {},
          query: {},
          files: undefined,
          getLanguage: () => "de",
        };
        const res = createMockResponse();

        validateDeleteFiles(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
      });

      it("should default to English when no getLanguage function", () => {
        const req = {
          body: {},
          params: {},
          query: {},
          files: undefined,
        };
        const res = createMockResponse();

        validateDeleteFiles(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
      });
    });
  });

  // =============================================================================
  // Edge Cases
  // =============================================================================
  describe("Edge Cases", () => {
    it("should handle fileIds as non-array in body", () => {
      const req = createMockRequest({
        body: { fileIds: "not-an-array" },
      });
      const res = createMockResponse();

      validateDeleteFiles(req, res, mockNext);

      // Should fall through to query check, then return 400
      expect(mockStatus).toHaveBeenCalledWith(400);
    });

    it("should handle fileIds as object in body", () => {
      const req = createMockRequest({
        body: { fileIds: { id: "file-1" } },
      });
      const res = createMockResponse();

      validateDeleteFiles(req, res, mockNext);

      expect(mockStatus).toHaveBeenCalledWith(400);
    });

    it("should handle large fileIds array", () => {
      const largeArray = Array.from({ length: 100 }, (_, i) => `file-${i}`);
      const req = createMockRequest({
        body: { fileIds: largeArray },
      });
      const res = createMockResponse();

      validateDeleteFiles(req, res, mockNext);

      expect(mockNext).toHaveBeenCalled();
    });

    it("should handle special characters in fileId", () => {
      const req = createMockRequest({
        params: { fileId: "file_with-special.chars123" },
      });
      const res = createMockResponse();

      validateDeleteFiles(req, res, mockNext);

      expect(mockNext).toHaveBeenCalled();
    });

    it("should handle whitespace-only fileId", () => {
      const req = createMockRequest({
        params: { fileId: "   " },
      });
      const res = createMockResponse();

      validateDeleteFiles(req, res, mockNext);

      // Non-empty string passes the typeof check
      expect(mockNext).toHaveBeenCalled();
    });
  });
});
