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
    email: {
      invalid: () => "Invalid email address",
    },
    password: {
      required: () => "Password is required",
      minLength: (len: number) => `Password must be at least ${len} characters`,
      maxLength: (len: number) => `Password must be at most ${len} characters`,
      confirmRequired: () => "Password confirmation is required",
      confirmMismatch: () => "Passwords do not match",
      currentRequired: () => "Current password is required",
      differentRequired: () => "New password must be different from current",
    },
    name: {
      firstNameRequired: () => "First name is required",
      lastNameRequired: () => "Last name is required",
      maxLength: (len: number) => `Name must be at most ${len} characters`,
    },
    token: {
      resetTokenRequired: () => "Reset token is required",
      verificationTokenRequired: () => "Verification token is required",
    },
    id: {
      required: () => "ID is required",
      resourceIdRequired: () => "Resource ID is required",
      invalidFormat: () => "Invalid ID format",
      arrayRequired: () => "IDs array is required",
      maxDeleteLimit: (limit: number) =>
        `Cannot delete more than ${limit} items at once`,
    },
    payment: {
      unitRequired: () => "Unit is required",
      priceRequired: () => "Price must be positive",
      driveTypeRequired: () => "Drive type is required",
      paymentMethodRequired: () => "Payment method is required",
    },
    general: {
      maxLength: (len: number) => `Maximum ${len} characters allowed`,
      validationFailed: () => "Validation failed",
    },
  })),
}));

// Import validators
const {
  loginValidator,
  signupValidator,
  passwordResetRequestValidator,
  passwordResetValidator,
  changePasswordValidator,
  resourceValidator,
  deleteValidator,
  emailVerificationValidator,
  paymentValidator,
} = await import(
  "../../../../src/middleware/validators/auth/reqValidatorMiddleware.js"
);

describe("Auth Request Validator Middleware Tests", () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();

    mockReq = {
      body: {},
      params: {},
      query: {},
      getLanguage: jest.fn().mockReturnValue("en"),
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    mockNext = jest.fn();
  });

  describe("loginValidator", () => {
    it("should pass validation with valid email and password", async () => {
      mockReq.body = {
        email: "test@example.com",
        password: "password123",
      };

      await loginValidator(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockNext).toHaveBeenCalledWith();
      expect(mockRes.status).not.toHaveBeenCalled();
    });

    it("should fail validation with invalid email", async () => {
      mockReq.body = {
        email: "invalid-email",
        password: "password123",
      };

      await loginValidator(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: expect.any(String),
        errors: expect.any(Array),
      });
    });

    it("should fail validation with missing password", async () => {
      mockReq.body = {
        email: "test@example.com",
      };

      await loginValidator(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should fail validation with empty password", async () => {
      mockReq.body = {
        email: "test@example.com",
        password: "",
      };

      await loginValidator(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });
  });

  describe("signupValidator", () => {
    const validSignupData = {
      first_name: "John",
      last_name: "Doe",
      email: "john@example.com",
      password: "password123",
      confirm_password: "password123",
    };

    it("should pass validation with valid signup data", async () => {
      mockReq.body = validSignupData;

      await signupValidator(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith();
    });

    it("should fail validation when passwords do not match", async () => {
      mockReq.body = {
        ...validSignupData,
        confirm_password: "differentpassword",
      };

      await signupValidator(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should fail validation with password less than 8 characters", async () => {
      mockReq.body = {
        ...validSignupData,
        password: "short",
        confirm_password: "short",
      };

      await signupValidator(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should fail validation with missing first name", async () => {
      const { first_name, ...bodyWithoutFirstName } = validSignupData;
      mockReq.body = bodyWithoutFirstName;

      await signupValidator(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should fail validation with missing last name", async () => {
      const { last_name, ...bodyWithoutLastName } = validSignupData;
      mockReq.body = bodyWithoutLastName;

      await signupValidator(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });
  });

  describe("passwordResetRequestValidator", () => {
    it("should pass validation with valid email", async () => {
      mockReq.body = { email: "test@example.com" };

      await passwordResetRequestValidator(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith();
    });

    it("should fail validation with invalid email", async () => {
      mockReq.body = { email: "not-an-email" };

      await passwordResetRequestValidator(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });
  });

  describe("passwordResetValidator", () => {
    it("should pass validation with valid data", async () => {
      mockReq.body = {
        reset_token: "valid-token-123",
        new_password: "newpassword123",
        confirm_password: "newpassword123",
      };

      await passwordResetValidator(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith();
    });

    it("should fail validation when passwords do not match", async () => {
      mockReq.body = {
        reset_token: "valid-token-123",
        new_password: "newpassword123",
        confirm_password: "differentpassword",
      };

      await passwordResetValidator(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should fail validation with missing reset token", async () => {
      mockReq.body = {
        new_password: "newpassword123",
        confirm_password: "newpassword123",
      };

      await passwordResetValidator(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });
  });

  describe("changePasswordValidator", () => {
    it("should pass validation with valid data", async () => {
      mockReq.body = {
        current_password: "oldpassword123",
        new_password: "newpassword456",
        confirm_password: "newpassword456",
      };

      await changePasswordValidator(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith();
    });

    it("should fail validation when new password same as current", async () => {
      mockReq.body = {
        current_password: "samepassword123",
        new_password: "samepassword123",
        confirm_password: "samepassword123",
      };

      await changePasswordValidator(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });
  });

  describe("resourceValidator", () => {
    it("should pass validation with valid UUID", async () => {
      mockReq.params = { id: "123456789012345678901234567890123456" };

      await resourceValidator(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith();
    });

    it("should fail validation with empty ID", async () => {
      mockReq.params = { id: "" };

      await resourceValidator(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });
  });

  describe("deleteValidator", () => {
    it("should pass validation with valid IDs array", async () => {
      mockReq.body = { ids: ["id-1", "id-2", "id-3"] };

      await deleteValidator(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith();
    });

    it("should fail validation with empty IDs array", async () => {
      mockReq.body = { ids: [] };

      await deleteValidator(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should fail validation with too many IDs", async () => {
      mockReq.body = { ids: Array(101).fill("id") };

      await deleteValidator(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });
  });

  describe("emailVerificationValidator", () => {
    it("should pass validation with valid token", async () => {
      mockReq.body = { token: "verification-token-123" };

      await emailVerificationValidator(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith();
    });

    it("should fail validation with missing token", async () => {
      mockReq.body = {};

      await emailVerificationValidator(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });
  });

  describe("paymentValidator", () => {
    it("should pass validation with valid payment data", async () => {
      mockReq.body = {
        unit: "lesson",
        price: 50,
        drive_type: "AUTOMATIC",
        payment_method_id: "pm_123456",
      };

      await paymentValidator(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith();
    });

    it("should fail validation with negative price", async () => {
      mockReq.body = {
        unit: "lesson",
        price: -10,
        drive_type: "AUTOMATIC",
        payment_method_id: "pm_123456",
      };

      await paymentValidator(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should fail validation with missing drive type", async () => {
      mockReq.body = {
        unit: "lesson",
        price: 50,
        payment_method_id: "pm_123456",
      };

      await paymentValidator(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });
  });
});
