/**
 * Lesson Attendance Validation Middleware Tests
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
      required: (field: string) => `${field} is required`,
      validationFailed: () => "Validation failed",
    },
    id: {
      required: () => "ID is required",
      invalidFormat: () => "Invalid ID format",
    },
    attendance: {
      statusInvalid: (statuses: string) => `Invalid status. Must be one of: ${statuses}`,
      atLeastOneUpdateRequired: () => "At least one update is required",
    },
    file: {
      signatureRequired: () => "Signature file is required",
    },
  })),
}));

// Mock @prisma/client
jest.unstable_mockModule("@prisma/client", () => ({
  __esModule: true,
  AttendanceStatus: {
    PRESENT: "PRESENT",
    ABSENT: "ABSENT",
    LATE: "LATE",
    EXCUSED: "EXCUSED",
  },
}));

describe("Lesson Attendance Validation Middleware", () => {
  let updateAttendanceValidatorMiddleware: any;
  let bulkUpdateAttendancesValidatorMiddleware: any;
  let signAttendanceValidatorMiddleware: any;

  const mockNext = jest.fn();
  const mockJson = jest.fn();
  const mockStatus = jest.fn(() => ({ json: mockJson }));

  const createMockRequest = (body: any = {}, files: any = null) => ({
    body,
    files,
    getLanguage: () => "en",
  });

  const createMockResponse = () => ({
    status: mockStatus,
    json: mockJson,
  });

  beforeAll(async () => {
    const middleware = await import(
      "../../../../src/middleware/validators/fahrschule/lessonAttendanceValidationMiddleware.js"
    );
    updateAttendanceValidatorMiddleware = middleware.updateAttendanceValidatorMiddleware;
    bulkUpdateAttendancesValidatorMiddleware = middleware.bulkUpdateAttendancesValidatorMiddleware;
    signAttendanceValidatorMiddleware = middleware.signAttendanceValidatorMiddleware;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockStatus.mockReturnValue({ json: mockJson });
  });

  // =============================================================================
  // Update Attendance Validator
  // =============================================================================
  describe("updateAttendanceValidatorMiddleware", () => {
    describe("Valid Input", () => {
      it("should call next() for valid PRESENT status", async () => {
        const req = createMockRequest({ status: "PRESENT" });
        const res = createMockResponse();

        await updateAttendanceValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for valid ABSENT status", async () => {
        const req = createMockRequest({ status: "ABSENT" });
        const res = createMockResponse();

        await updateAttendanceValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for valid LATE status", async () => {
        const req = createMockRequest({ status: "LATE" });
        const res = createMockResponse();

        await updateAttendanceValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for valid EXCUSED status", async () => {
        const req = createMockRequest({ status: "EXCUSED" });
        const res = createMockResponse();

        await updateAttendanceValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for empty body (status is optional)", async () => {
        const req = createMockRequest({});
        const res = createMockResponse();

        await updateAttendanceValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });
    });

    describe("Invalid Input", () => {
      it("should return 400 for invalid status value", async () => {
        const req = createMockRequest({ status: "INVALID_STATUS" });
        const res = createMockResponse();

        await updateAttendanceValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockJson).toHaveBeenCalledWith(
          expect.objectContaining({
            success: false,
            message: expect.any(String),
          })
        );
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for status as number", async () => {
        const req = createMockRequest({ status: 123 });
        const res = createMockResponse();

        await updateAttendanceValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for lowercase status", async () => {
        const req = createMockRequest({ status: "present" });
        const res = createMockResponse();

        await updateAttendanceValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for null status", async () => {
        const req = createMockRequest({ status: null });
        const res = createMockResponse();

        await updateAttendanceValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });
    });
  });

  // =============================================================================
  // Bulk Update Attendances Validator
  // =============================================================================
  describe("bulkUpdateAttendancesValidatorMiddleware", () => {
    describe("Valid Input", () => {
      it("should call next() for single valid update", async () => {
        const req = createMockRequest({
          updates: [{ studentId: "student-123", status: "PRESENT" }],
        });
        const res = createMockResponse();

        await bulkUpdateAttendancesValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for multiple valid updates", async () => {
        const req = createMockRequest({
          updates: [
            { studentId: "student-1", status: "PRESENT" },
            { studentId: "student-2", status: "ABSENT" },
            { studentId: "student-3", status: "LATE" },
            { studentId: "student-4", status: "EXCUSED" },
          ],
        });
        const res = createMockResponse();

        await bulkUpdateAttendancesValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() with max length studentId (36 chars)", async () => {
        const req = createMockRequest({
          updates: [{ studentId: "a".repeat(36), status: "PRESENT" }],
        });
        const res = createMockResponse();

        await bulkUpdateAttendancesValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });
    });

    describe("Invalid Input", () => {
      it("should return 400 for empty updates array", async () => {
        const req = createMockRequest({ updates: [] });
        const res = createMockResponse();

        await bulkUpdateAttendancesValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockJson).toHaveBeenCalledWith(
          expect.objectContaining({
            success: false,
            message: expect.any(String),
          })
        );
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for missing updates field", async () => {
        const req = createMockRequest({});
        const res = createMockResponse();

        await bulkUpdateAttendancesValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for updates not being an array", async () => {
        const req = createMockRequest({ updates: "not-an-array" });
        const res = createMockResponse();

        await bulkUpdateAttendancesValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for missing studentId in update", async () => {
        const req = createMockRequest({
          updates: [{ status: "PRESENT" }],
        });
        const res = createMockResponse();

        await bulkUpdateAttendancesValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for empty studentId", async () => {
        const req = createMockRequest({
          updates: [{ studentId: "", status: "PRESENT" }],
        });
        const res = createMockResponse();

        await bulkUpdateAttendancesValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for studentId exceeding 36 characters", async () => {
        const req = createMockRequest({
          updates: [{ studentId: "a".repeat(37), status: "PRESENT" }],
        });
        const res = createMockResponse();

        await bulkUpdateAttendancesValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for missing status in update", async () => {
        const req = createMockRequest({
          updates: [{ studentId: "student-123" }],
        });
        const res = createMockResponse();

        await bulkUpdateAttendancesValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for invalid status in bulk update", async () => {
        const req = createMockRequest({
          updates: [{ studentId: "student-123", status: "INVALID" }],
        });
        const res = createMockResponse();

        await bulkUpdateAttendancesValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 if any update in array is invalid", async () => {
        const req = createMockRequest({
          updates: [
            { studentId: "student-1", status: "PRESENT" },
            { studentId: "student-2", status: "INVALID" }, // Invalid
          ],
        });
        const res = createMockResponse();

        await bulkUpdateAttendancesValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });
    });
  });

  // =============================================================================
  // Sign Attendance Validator
  // =============================================================================
  describe("signAttendanceValidatorMiddleware", () => {
    describe("Valid Input", () => {
      it("should call next() when signature file is present", async () => {
        const req = createMockRequest(
          {},
          { signature: { name: "signature.png", data: Buffer.from("test") } }
        );
        const res = createMockResponse();

        await signAttendanceValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() with valid signature file object", async () => {
        const req = createMockRequest(
          {},
          {
            signature: {
              name: "student_signature.jpg",
              mimetype: "image/jpeg",
              size: 12345,
              data: Buffer.from("test-signature"),
            },
          }
        );
        const res = createMockResponse();

        await signAttendanceValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });
    });

    describe("Invalid Input", () => {
      it("should return 400 when no files are present", async () => {
        const req = createMockRequest({}, null);
        const res = createMockResponse();

        await signAttendanceValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockJson).toHaveBeenCalledWith(
          expect.objectContaining({
            success: false,
            message: expect.any(String),
          })
        );
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 when files object is empty", async () => {
        const req = createMockRequest({}, {});
        const res = createMockResponse();

        await signAttendanceValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 when signature field is missing from files", async () => {
        const req = createMockRequest({}, { otherFile: { name: "other.png" } });
        const res = createMockResponse();

        await signAttendanceValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 when signature is undefined", async () => {
        const req = createMockRequest({}, { signature: undefined });
        const res = createMockResponse();

        await signAttendanceValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 when signature is null", async () => {
        const req = createMockRequest({}, { signature: null });
        const res = createMockResponse();

        await signAttendanceValidatorMiddleware(req, res, mockNext);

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
        body: { status: "INVALID" },
        files: null,
        getLanguage: () => "de",
      };
      const res = createMockResponse();

      await updateAttendanceValidatorMiddleware(req, res, mockNext);

      expect(mockStatus).toHaveBeenCalledWith(400);
    });

    it("should default to English when no language function", async () => {
      const req = {
        body: { status: "INVALID" },
        files: null,
      };
      const res = createMockResponse();

      await updateAttendanceValidatorMiddleware(req, res, mockNext);

      expect(mockStatus).toHaveBeenCalledWith(400);
    });
  });
});
