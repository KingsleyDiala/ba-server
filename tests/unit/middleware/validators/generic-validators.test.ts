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
      maxLength: (len: number) => `Maximum ${len} characters allowed`,
      validationFailed: () => "Validation failed",
    },
    description: {
      maxLength: (len: number) => `Description must be at most ${len} characters`,
    },
    status: {
      maxLength: (len: number) => `Status must be at most ${len} characters`,
    },
  })),
}));

// Import validators
const {
  updateValidatorMiddleware,
  deleteValidatorMiddleware,
  registerTicketValidatorMiddleware,
} = await import("../../../../src/middleware/validators/generic-validators.js");

describe("Generic Validators Tests", () => {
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

  describe("updateValidatorMiddleware", () => {
    it("should pass validation with valid UUID id", async () => {
      mockReq.body = {
        id: "550e8400-e29b-41d4-a716-446655440000",
        name: "Updated Name",
      };

      await updateValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should pass validation without id (optional)", async () => {
      mockReq.body = {
        name: "Some Name",
        description: "Some description",
      };

      await updateValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should pass validation and preserve additional fields", async () => {
      mockReq.body = {
        id: "550e8400-e29b-41d4-a716-446655440000",
        custom_field: "custom value",
        another_field: 123,
      };

      await updateValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockReq.body.custom_field).toBe("custom value");
    });

    it("should fail validation with invalid UUID", async () => {
      mockReq.body = {
        id: "not-a-valid-uuid",
      };

      await updateValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "Validation failed",
        errors: expect.any(Array),
      });
    });

    it("should attach image file if present in request.files", async () => {
      mockReq.body = { name: "Test" };
      mockReq.files = {
        image: {
          mimetype: "image/png",
          name: "test.png",
          data: Buffer.from("test"),
        },
      };

      await updateValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockReq.body.imageFile).toBeDefined();
      expect(mockReq.body.imageFile.name).toBe("test.png");
    });

    it("should handle array of files and pick first image", async () => {
      mockReq.body = { name: "Test" };
      mockReq.files = {
        uploads: [
          { mimetype: "application/pdf", name: "doc.pdf" },
          { mimetype: "image/jpeg", name: "photo.jpg", data: Buffer.from("test") },
        ],
      };

      await updateValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockReq.body.imageFile.name).toBe("photo.jpg");
    });

    it("should not attach file if not an image", async () => {
      mockReq.body = { name: "Test" };
      mockReq.files = {
        document: {
          mimetype: "application/pdf",
          name: "test.pdf",
        },
      };

      await updateValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockReq.body.imageFile).toBeUndefined();
    });
  });

  describe("deleteValidatorMiddleware", () => {
    it("should pass validation with valid UUID", async () => {
      mockReq.body = {
        id: "550e8400-e29b-41d4-a716-446655440000",
      };

      await deleteValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should fail validation when id is missing", async () => {
      mockReq.body = {};

      await deleteValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should fail validation with invalid UUID", async () => {
      mockReq.body = {
        id: "invalid-uuid",
      };

      await deleteValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should fail validation with empty id", async () => {
      mockReq.body = {
        id: "",
      };

      await deleteValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });
  });

  describe("registerTicketValidatorMiddleware", () => {
    it("should pass validation with valid ticket data", async () => {
      mockReq.body = {
        title: "Bug Report",
        description: "Found a bug in the login page",
        priority: "HIGH",
        status: "OPEN",
        category: "BUG",
      };

      await registerTicketValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should pass validation with minimal data (only required)", async () => {
      mockReq.body = {
        title: "Simple Ticket",
      };

      await registerTicketValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should fail validation when title exceeds max length", async () => {
      mockReq.body = {
        title: "a".repeat(201),
      };

      await registerTicketValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should fail validation when description exceeds max length", async () => {
      mockReq.body = {
        title: "Valid Title",
        description: "a".repeat(1001),
      };

      await registerTicketValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should fail validation when priority exceeds max length", async () => {
      mockReq.body = {
        title: "Valid Title",
        priority: "a".repeat(21),
      };

      await registerTicketValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should fail validation when status exceeds max length", async () => {
      mockReq.body = {
        title: "Valid Title",
        status: "a".repeat(21),
      };

      await registerTicketValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should fail validation when category exceeds max length", async () => {
      mockReq.body = {
        title: "Valid Title",
        category: "a".repeat(101),
      };

      await registerTicketValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should pass validation with image file", async () => {
      mockReq.body = {
        title: "Ticket with Screenshot",
      };
      mockReq.files = {
        screenshot: {
          mimetype: "image/png",
          name: "screenshot.png",
          data: Buffer.from("test"),
        },
      };

      await registerTicketValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockReq.body.imageFile).toBeDefined();
    });
  });
});
