import { jest } from "@jest/globals";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock validation translation helper
jest.unstable_mockModule("../../../../src/utils/validation-translation-helper.js", () => ({
  __esModule: true,
  createValidationMessages: jest.fn(() => ({
    id: {
      uuidRequired: () => "Valid UUID is required",
    },
    general: {
      requiredField: () => "This field is required",
      maxLength: (len: number) => `Maximum ${len} characters allowed`,
      minLength: (len: number) => `Minimum ${len} characters required`,
      invalidFormat: () => "Invalid format",
      validationFailed: () => "Validation failed",
    },
    email: {
      invalid: () => "Invalid email address",
    },
    password: {
      minLength: (len: number) => `Password must be at least ${len} characters`,
    },
    file: {
      signatureRequired: () => "Signature file is required",
      invalidImageType: () => "File must be an image",
      tooLarge: (size: number) => `File exceeds ${size}MB limit`,
    },
  })),
}));

// Mock BadRequestError
const mockBadRequestError = jest.fn().mockImplementation((message: string) => {
  const error = new Error(message);
  (error as any).statusCode = 400;
  (error as any).name = "BadRequestError";
  return error;
});

jest.unstable_mockModule("../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  BadRequestError: mockBadRequestError,
}));

// Import validators
const {
  validateRegisterStudent,
  validateUpdateStudent,
  validateGetStudent,
  validateDeleteStudents,
  validateGenerateDocuments,
  validateGenerateSpecificDocument,
  validateSignDocument,
  validateGetStudentDocuments,
  validateGetAvailableInstructors,
  validateStudentEmail,
  validateSignatureFileUpload,
} = await import("../../../../src/middleware/validators/student-validators.js");

describe("Student Validators Middleware Tests", () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();

    mockReq = {
      body: {},
      params: {},
      query: {},
      files: null,
      getLanguage: jest.fn().mockReturnValue("en"),
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    mockNext = jest.fn();
  });

  describe("validateRegisterStudent", () => {
    const validStudentData = {
      email: "student@example.de",
      password: "SecurePass123!",
      first_name: "Max",
      last_name: "Mustermann",
      telephone: "+49 30 12345678",
      address: "Musterstrasse 123",
      city: "Berlin",
      postcode: "10115",
      birthday: "1995-05-15",
      gender: "male",
    };

    describe("Valid Input", () => {
      it("should pass validation with all required fields", async () => {
        mockReq.body = validStudentData;

        await validateRegisterStudent(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with optional middle_name", async () => {
        mockReq.body = {
          ...validStudentData,
          middle_name: "Johannes",
        };

        await validateRegisterStudent(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should accept all valid gender values", async () => {
        const genders = ["male", "female", "other"];

        for (const gender of genders) {
          mockReq.body = { ...validStudentData, gender };
          await validateRegisterStudent(mockReq, mockRes, mockNext);
          expect(mockNext).toHaveBeenCalled();
          mockNext.mockClear();
        }
      });

      it("should accept various email formats", async () => {
        const emails = [
          "simple@example.com",
          "user.name@domain.org",
          "user+tag@example.de",
        ];

        for (const email of emails) {
          mockReq.body = { ...validStudentData, email };
          await validateRegisterStudent(mockReq, mockRes, mockNext);
          expect(mockNext).toHaveBeenCalled();
          mockNext.mockClear();
        }
      });
    });

    describe("Invalid Input", () => {
      it("should throw error for missing email", async () => {
        const { email, ...data } = validStudentData;
        mockReq.body = data;

        await expect(validateRegisterStudent(mockReq, mockRes, mockNext)).rejects.toThrow();
      });

      it("should throw error for invalid email format", async () => {
        mockReq.body = { ...validStudentData, email: "not-an-email" };

        await expect(validateRegisterStudent(mockReq, mockRes, mockNext)).rejects.toThrow();
      });

      it("should throw error for password less than 8 characters", async () => {
        mockReq.body = { ...validStudentData, password: "Short1!" };

        await expect(validateRegisterStudent(mockReq, mockRes, mockNext)).rejects.toThrow();
      });

      it("should throw error for missing first_name", async () => {
        const { first_name, ...data } = validStudentData;
        mockReq.body = data;

        await expect(validateRegisterStudent(mockReq, mockRes, mockNext)).rejects.toThrow();
      });

      it("should throw error for empty first_name", async () => {
        mockReq.body = { ...validStudentData, first_name: "" };

        await expect(validateRegisterStudent(mockReq, mockRes, mockNext)).rejects.toThrow();
      });

      it("should throw error for first_name exceeding 100 characters", async () => {
        mockReq.body = { ...validStudentData, first_name: "a".repeat(101) };

        await expect(validateRegisterStudent(mockReq, mockRes, mockNext)).rejects.toThrow();
      });

      it("should throw error for missing last_name", async () => {
        const { last_name, ...data } = validStudentData;
        mockReq.body = data;

        await expect(validateRegisterStudent(mockReq, mockRes, mockNext)).rejects.toThrow();
      });

      it("should throw error for invalid gender value", async () => {
        mockReq.body = { ...validStudentData, gender: "invalid" };

        await expect(validateRegisterStudent(mockReq, mockRes, mockNext)).rejects.toThrow();
      });

      it("should throw error for telephone exceeding 20 characters", async () => {
        mockReq.body = { ...validStudentData, telephone: "1".repeat(21) };

        await expect(validateRegisterStudent(mockReq, mockRes, mockNext)).rejects.toThrow();
      });

      it("should throw error for address exceeding 500 characters", async () => {
        mockReq.body = { ...validStudentData, address: "a".repeat(501) };

        await expect(validateRegisterStudent(mockReq, mockRes, mockNext)).rejects.toThrow();
      });

      it("should throw error for postcode exceeding 10 characters", async () => {
        mockReq.body = { ...validStudentData, postcode: "1".repeat(11) };

        await expect(validateRegisterStudent(mockReq, mockRes, mockNext)).rejects.toThrow();
      });
    });
  });

  describe("validateUpdateStudent", () => {
    const validUUID = "550e8400-e29b-41d4-a716-446655440000";

    describe("Valid Input", () => {
      it("should pass validation with valid UUID and optional fields", async () => {
        mockReq.params = { id: validUUID };
        mockReq.body = { first_name: "Updated" };

        await validateUpdateStudent(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with empty body (all optional)", async () => {
        mockReq.params = { id: validUUID };
        mockReq.body = {};

        await validateUpdateStudent(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with multiple fields", async () => {
        mockReq.params = { id: validUUID };
        mockReq.body = {
          first_name: "Updated",
          last_name: "Name",
          email: "updated@example.com",
        };

        await validateUpdateStudent(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });

    describe("Invalid Input", () => {
      it("should throw error for invalid UUID in params", async () => {
        mockReq.params = { id: "not-a-uuid" };
        mockReq.body = {};

        await expect(validateUpdateStudent(mockReq, mockRes, mockNext)).rejects.toThrow();
      });

      it("should throw error for missing id param", async () => {
        mockReq.params = {};
        mockReq.body = {};

        await expect(validateUpdateStudent(mockReq, mockRes, mockNext)).rejects.toThrow();
      });

      it("should throw error for invalid email format in body", async () => {
        mockReq.params = { id: validUUID };
        mockReq.body = { email: "invalid-email" };

        await expect(validateUpdateStudent(mockReq, mockRes, mockNext)).rejects.toThrow();
      });
    });
  });

  describe("validateGetStudent", () => {
    const validUUID = "550e8400-e29b-41d4-a716-446655440000";

    describe("Valid Input", () => {
      it("should pass validation with valid UUID", async () => {
        mockReq.params = { id: validUUID };
        mockReq.query = {};

        await validateGetStudent(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with optional email query", async () => {
        mockReq.params = { id: validUUID };
        mockReq.query = { email: "test@example.com" };

        await validateGetStudent(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });

    describe("Invalid Input", () => {
      it("should throw error for invalid UUID", async () => {
        mockReq.params = { id: "invalid" };
        mockReq.query = {};

        await expect(validateGetStudent(mockReq, mockRes, mockNext)).rejects.toThrow();
      });

      it("should throw error for invalid email query", async () => {
        mockReq.params = { id: validUUID };
        mockReq.query = { email: "not-an-email" };

        await expect(validateGetStudent(mockReq, mockRes, mockNext)).rejects.toThrow();
      });
    });
  });

  describe("validateDeleteStudents", () => {
    describe("Valid Input", () => {
      it("should pass validation with valid ids string", async () => {
        mockReq.body = { ids: "uuid-1,uuid-2,uuid-3" };

        await validateDeleteStudents(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with single id", async () => {
        mockReq.body = { ids: "single-uuid" };

        await validateDeleteStudents(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });

    describe("Invalid Input", () => {
      it("should throw error for missing ids", async () => {
        mockReq.body = {};

        await expect(validateDeleteStudents(mockReq, mockRes, mockNext)).rejects.toThrow();
      });

      it("should throw error for empty ids", async () => {
        mockReq.body = { ids: "" };

        await expect(validateDeleteStudents(mockReq, mockRes, mockNext)).rejects.toThrow();
      });
    });
  });

  describe("validateGenerateDocuments", () => {
    const validUUID = "550e8400-e29b-41d4-a716-446655440000";

    describe("Valid Input", () => {
      it("should pass validation with valid studentId", async () => {
        mockReq.params = { studentId: validUUID };
        mockReq.body = {};

        await validateGenerateDocuments(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with all optional body fields", async () => {
        mockReq.params = { studentId: validUUID };
        mockReq.body = {
          templateIds: [validUUID, "550e8400-e29b-41d4-a716-446655440001"],
          skipExisting: true,
          forceRegenerate: false,
          customVariables: { name: "Test" },
        };

        await validateGenerateDocuments(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });

    describe("Invalid Input", () => {
      it("should throw error for invalid studentId UUID", async () => {
        mockReq.params = { studentId: "invalid" };
        mockReq.body = {};

        await expect(validateGenerateDocuments(mockReq, mockRes, mockNext)).rejects.toThrow();
      });

      it("should throw error for invalid templateIds UUID", async () => {
        mockReq.params = { studentId: validUUID };
        mockReq.body = {
          templateIds: ["not-a-uuid"],
        };

        await expect(validateGenerateDocuments(mockReq, mockRes, mockNext)).rejects.toThrow();
      });
    });
  });

  describe("validateGenerateSpecificDocument", () => {
    const validUUID = "550e8400-e29b-41d4-a716-446655440000";
    const validUUID2 = "550e8400-e29b-41d4-a716-446655440001";

    describe("Valid Input", () => {
      it("should pass validation with valid UUIDs", async () => {
        mockReq.params = { studentId: validUUID, templateId: validUUID2 };
        mockReq.body = {};

        await validateGenerateSpecificDocument(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with body options", async () => {
        mockReq.params = { studentId: validUUID, templateId: validUUID2 };
        mockReq.body = {
          forceRegenerate: true,
          customVariables: { field: "value" },
        };

        await validateGenerateSpecificDocument(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });

    describe("Invalid Input", () => {
      it("should throw error for invalid studentId", async () => {
        mockReq.params = { studentId: "invalid", templateId: validUUID };
        mockReq.body = {};

        await expect(validateGenerateSpecificDocument(mockReq, mockRes, mockNext)).rejects.toThrow();
      });

      it("should throw error for invalid templateId", async () => {
        mockReq.params = { studentId: validUUID, templateId: "invalid" };
        mockReq.body = {};

        await expect(validateGenerateSpecificDocument(mockReq, mockRes, mockNext)).rejects.toThrow();
      });
    });
  });

  describe("validateSignDocument", () => {
    const validUUID = "550e8400-e29b-41d4-a716-446655440000";
    const validUUID2 = "550e8400-e29b-41d4-a716-446655440001";

    describe("Valid Input", () => {
      it("should pass validation with valid UUIDs", async () => {
        mockReq.params = { studentId: validUUID, documentId: validUUID2 };

        await validateSignDocument(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });

    describe("Invalid Input", () => {
      it("should throw error for invalid studentId", async () => {
        mockReq.params = { studentId: "invalid", documentId: validUUID };

        await expect(validateSignDocument(mockReq, mockRes, mockNext)).rejects.toThrow();
      });

      it("should throw error for invalid documentId", async () => {
        mockReq.params = { studentId: validUUID, documentId: "invalid" };

        await expect(validateSignDocument(mockReq, mockRes, mockNext)).rejects.toThrow();
      });
    });
  });

  describe("validateGetStudentDocuments", () => {
    const validUUID = "550e8400-e29b-41d4-a716-446655440000";

    describe("Valid Input", () => {
      it("should pass validation with valid studentId", async () => {
        mockReq.params = { studentId: validUUID };
        mockReq.query = {};

        await validateGetStudentDocuments(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with pagination query params", async () => {
        mockReq.params = { studentId: validUUID };
        mockReq.query = { page: "2", limit: "10" };

        await validateGetStudentDocuments(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with status filter", async () => {
        mockReq.params = { studentId: validUUID };
        mockReq.query = { status: "SIGNED" };

        await validateGetStudentDocuments(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });

    describe("Invalid Input", () => {
      it("should throw error for invalid studentId", async () => {
        mockReq.params = { studentId: "invalid" };
        mockReq.query = {};

        await expect(validateGetStudentDocuments(mockReq, mockRes, mockNext)).rejects.toThrow();
      });
    });
  });

  describe("validateGetAvailableInstructors", () => {
    const validUUID = "550e8400-e29b-41d4-a716-446655440000";

    describe("Valid Input", () => {
      it("should pass validation with valid params and query", async () => {
        mockReq.params = { id: validUUID };
        mockReq.query = {
          start: "2025-01-15T09:00:00Z",
          end: "2025-01-15T10:00:00Z",
        };

        await validateGetAvailableInstructors(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });

    describe("Invalid Input", () => {
      it("should throw error for invalid id", async () => {
        mockReq.params = { id: "invalid" };
        mockReq.query = {
          start: "2025-01-15T09:00:00Z",
          end: "2025-01-15T10:00:00Z",
        };

        await expect(validateGetAvailableInstructors(mockReq, mockRes, mockNext)).rejects.toThrow();
      });

      it("should throw error for missing start", async () => {
        mockReq.params = { id: validUUID };
        mockReq.query = { end: "2025-01-15T10:00:00Z" };

        await expect(validateGetAvailableInstructors(mockReq, mockRes, mockNext)).rejects.toThrow();
      });

      it("should throw error for missing end", async () => {
        mockReq.params = { id: validUUID };
        mockReq.query = { start: "2025-01-15T09:00:00Z" };

        await expect(validateGetAvailableInstructors(mockReq, mockRes, mockNext)).rejects.toThrow();
      });

      it("should throw error for empty start", async () => {
        mockReq.params = { id: validUUID };
        mockReq.query = { start: "", end: "2025-01-15T10:00:00Z" };

        await expect(validateGetAvailableInstructors(mockReq, mockRes, mockNext)).rejects.toThrow();
      });
    });
  });

  describe("validateStudentEmail", () => {
    describe("Valid Input", () => {
      it("should pass validation with valid email", async () => {
        mockReq.query = { email: "student@example.com" };

        await validateStudentEmail(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });

    describe("Invalid Input", () => {
      it("should throw error for invalid email", async () => {
        mockReq.query = { email: "not-an-email" };

        await expect(validateStudentEmail(mockReq, mockRes, mockNext)).rejects.toThrow();
      });

      it("should throw error for missing email", async () => {
        mockReq.query = {};

        await expect(validateStudentEmail(mockReq, mockRes, mockNext)).rejects.toThrow();
      });
    });
  });

  describe("validateSignatureFileUpload", () => {
    describe("Valid Input", () => {
      it("should pass validation with valid image file", async () => {
        mockReq.files = {
          signature: {
            mimetype: "image/png",
            size: 1024 * 1024, // 1MB
            name: "signature.png",
          },
        };

        await validateSignatureFileUpload(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with image array (first file)", async () => {
        mockReq.files = {
          signature: [
            {
              mimetype: "image/jpeg",
              size: 500 * 1024, // 500KB
              name: "signature.jpg",
            },
          ],
        };

        await validateSignatureFileUpload(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with various image types", async () => {
        const mimetypes = ["image/png", "image/jpeg", "image/gif", "image/webp"];

        for (const mimetype of mimetypes) {
          mockReq.files = {
            signature: { mimetype, size: 1024, name: "test" },
          };
          await validateSignatureFileUpload(mockReq, mockRes, mockNext);
          expect(mockNext).toHaveBeenCalled();
          mockNext.mockClear();
        }
      });
    });

    describe("Invalid Input", () => {
      it("should throw error for missing files", async () => {
        mockReq.files = null;

        await expect(validateSignatureFileUpload(mockReq, mockRes, mockNext)).rejects.toThrow();
      });

      it("should throw error for missing signature field", async () => {
        mockReq.files = { otherFile: { mimetype: "image/png", size: 1024 } };

        await expect(validateSignatureFileUpload(mockReq, mockRes, mockNext)).rejects.toThrow();
      });

      it("should throw error for non-image file", async () => {
        mockReq.files = {
          signature: {
            mimetype: "application/pdf",
            size: 1024,
            name: "document.pdf",
          },
        };

        await expect(validateSignatureFileUpload(mockReq, mockRes, mockNext)).rejects.toThrow();
      });

      it("should throw error for file exceeding 5MB", async () => {
        mockReq.files = {
          signature: {
            mimetype: "image/png",
            size: 6 * 1024 * 1024, // 6MB
            name: "large.png",
          },
        };

        await expect(validateSignatureFileUpload(mockReq, mockRes, mockNext)).rejects.toThrow();
      });
    });
  });

  describe("Language Support", () => {
    const validStudentData = {
      email: "student@example.de",
      password: "SecurePass123!",
      first_name: "Max",
      last_name: "Mustermann",
      telephone: "+49 30 12345678",
      address: "Musterstrasse 123",
      city: "Berlin",
      postcode: "10115",
      birthday: "1995-05-15",
      gender: "male",
    };

    it("should use German language when specified", async () => {
      mockReq.getLanguage = jest.fn().mockReturnValue("de");
      mockReq.body = validStudentData;

      await validateRegisterStudent(mockReq, mockRes, mockNext);

      expect(mockReq.getLanguage).toHaveBeenCalled();
      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should default to English when getLanguage is not available", async () => {
      mockReq.getLanguage = undefined;
      mockReq.body = validStudentData;

      await validateRegisterStudent(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });
  });
});
