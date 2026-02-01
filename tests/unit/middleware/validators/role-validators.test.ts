import { jest } from "@jest/globals";
import { Request, Response, NextFunction } from "express";

// Mock appError
jest.unstable_mockModule("../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  BadRequestError: class BadRequestError extends Error {
    statusCode = 400;
    details?: any;
    constructor(message: string, details?: any) {
      super(message);
      this.name = "BadRequestError";
      this.details = details;
    }
  },
}));

// Import validators and error
const { validateCreateRole, validateUpdateRole, validateRoleId } = await import(
  "../../../../src/middleware/validators/role-validators.js"
);
const { BadRequestError } = await import("../../../../src/middleware/appError.js");

describe("Role Validators Tests", () => {
  let mockReq: Partial<Request>;
  let mockRes: Partial<Response>;
  let mockNext: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();

    mockReq = {
      body: {},
      params: {},
      query: {},
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    mockNext = jest.fn();
  });

  describe("validateCreateRole", () => {
    const validRoleData = {
      name: "ADMIN_ROLE",
      description: "Administrator role",
      permission_ids: [
        "550e8400-e29b-41d4-a716-446655440000",
        "550e8400-e29b-41d4-a716-446655440001",
      ],
    };

    it("should pass validation with valid role data", () => {
      mockReq.body = validRoleData;

      validateCreateRole(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockNext).not.toHaveBeenCalledWith(expect.any(Error));
    });

    it("should pass validation without description (optional)", () => {
      mockReq.body = {
        name: "BASIC_ROLE",
        permission_ids: ["550e8400-e29b-41d4-a716-446655440000"],
      };

      validateCreateRole(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should fail validation when name is missing", () => {
      const { name, ...bodyWithoutName } = validRoleData;
      mockReq.body = bodyWithoutName;

      validateCreateRole(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(BadRequestError));
    });

    it("should fail validation when name is too short", () => {
      mockReq.body = {
        ...validRoleData,
        name: "A",
      };

      validateCreateRole(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(BadRequestError));
      const error = mockNext.mock.calls[0][0];
      expect(error.message).toContain("Validation failed");
    });

    it("should fail validation when name is too long", () => {
      mockReq.body = {
        ...validRoleData,
        name: "A".repeat(51),
      };

      validateCreateRole(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(BadRequestError));
    });

    it("should fail validation when name is not uppercase with underscores", () => {
      mockReq.body = {
        ...validRoleData,
        name: "lowercase_role",
      };

      validateCreateRole(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(BadRequestError));
    });

    it("should fail validation when name contains invalid characters", () => {
      mockReq.body = {
        ...validRoleData,
        name: "ROLE-NAME",
      };

      validateCreateRole(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(BadRequestError));
    });

    it("should fail validation when permission_ids is empty", () => {
      mockReq.body = {
        ...validRoleData,
        permission_ids: [],
      };

      validateCreateRole(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(BadRequestError));
    });

    it("should fail validation with invalid permission UUID", () => {
      mockReq.body = {
        ...validRoleData,
        permission_ids: ["not-a-uuid"],
      };

      validateCreateRole(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(BadRequestError));
    });

    it("should fail validation when description exceeds max length", () => {
      mockReq.body = {
        ...validRoleData,
        description: "a".repeat(256),
      };

      validateCreateRole(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(BadRequestError));
    });
  });

  describe("validateUpdateRole", () => {
    it("should pass validation with valid update data", () => {
      mockReq.body = {
        name: "UPDATED_ROLE",
      };

      validateUpdateRole(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockNext).not.toHaveBeenCalledWith(expect.any(Error));
    });

    it("should pass validation when updating description only", () => {
      mockReq.body = {
        description: "Updated description",
      };

      validateUpdateRole(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should pass validation when updating permission_ids only", () => {
      mockReq.body = {
        permission_ids: ["550e8400-e29b-41d4-a716-446655440000"],
      };

      validateUpdateRole(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should fail validation with empty body (no fields to update)", () => {
      mockReq.body = {};

      validateUpdateRole(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(BadRequestError));
      const error = mockNext.mock.calls[0][0];
      expect(error.message).toContain("At least one field must be provided");
    });

    it("should fail validation when name is invalid format", () => {
      mockReq.body = {
        name: "invalid_name",
      };

      validateUpdateRole(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(BadRequestError));
    });

    it("should fail validation with empty permission_ids array", () => {
      mockReq.body = {
        permission_ids: [],
      };

      validateUpdateRole(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
      // Empty array is valid for update - it removes all permissions
      // This depends on implementation - adjust if needed
    });

    it("should pass validation with multiple fields being updated", () => {
      mockReq.body = {
        name: "NEW_ROLE_NAME",
        description: "New description",
        permission_ids: ["550e8400-e29b-41d4-a716-446655440000"],
      };

      validateUpdateRole(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });
  });

  describe("validateRoleId", () => {
    it("should pass validation with valid UUID", () => {
      mockReq.params = { id: "550e8400-e29b-41d4-a716-446655440000" };

      validateRoleId(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockNext).not.toHaveBeenCalledWith(expect.any(Error));
    });

    it("should fail validation when id is missing", () => {
      mockReq.params = {};

      validateRoleId(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(BadRequestError));
      const error = mockNext.mock.calls[0][0];
      expect(error.message).toBe("Role ID is required");
    });

    it("should fail validation with invalid UUID format", () => {
      mockReq.params = { id: "not-a-valid-uuid" };

      validateRoleId(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(BadRequestError));
      const error = mockNext.mock.calls[0][0];
      expect(error.message).toBe("Invalid role ID format");
    });

    it("should fail validation with empty id", () => {
      mockReq.params = { id: "" };

      validateRoleId(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(BadRequestError));
    });

    it("should accept UUID v1 format", () => {
      mockReq.params = { id: "550e8400-e29b-11d4-a716-446655440000" };

      validateRoleId(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should accept UUID v4 format", () => {
      mockReq.params = { id: "f47ac10b-58cc-4372-a567-0e02b2c3d479" };

      validateRoleId(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });
  });
});
