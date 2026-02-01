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
    general: {
      required: () => "This field is required",
      maxLength: (len: number) => `Maximum ${len} characters allowed`,
    },
    email: {
      invalid: () => "Invalid email address",
    },
    id: {
      required: () => "ID is required",
    },
  })),
}));

// Import validators
const { validateCreateCostEstimate, validateUpdateCostEstimate, validateSendEmail } =
  await import(
    "../../../../src/middleware/validators/fahrschule/cost-estimate-validation-middleware.js"
  );

describe("Cost Estimate Validation Middleware Tests", () => {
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

  describe("validateCreateCostEstimate", () => {
    const validCostEstimate = {
      type: "STUDENT",
      recipient_name: "John Doe",
      class_id: "class-123",
      price_list_id: "price-list-456",
      line_items: [
        {
          description: "Driving lesson",
          quantity: 1,
          unit_price: 50,
          total: 50,
        },
      ],
    };

    it("should pass validation with valid student cost estimate", async () => {
      mockReq.body = validCostEstimate;

      await validateCreateCostEstimate(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockRes.status).not.toHaveBeenCalled();
    });

    it("should pass validation with custom type cost estimate", async () => {
      mockReq.body = {
        ...validCostEstimate,
        type: "CUSTOM",
        recipient_email: "custom@example.com",
      };

      await validateCreateCostEstimate(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should pass validation with all optional fields", async () => {
      mockReq.body = {
        ...validCostEstimate,
        student_id: "student-123",
        recipient_email: "john@example.com",
        recipient_phone: "+49123456789",
        recipient_address: "Main Street 1",
        recipient_city: "Berlin",
        recipient_postcode: "10115",
        discount_type: "PERCENTAGE",
        discount_value: 10,
        notes: "Special discount for loyal customer",
        valid_days: 30,
      };

      await validateCreateCostEstimate(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should pass validation with multiple line items", async () => {
      mockReq.body = {
        ...validCostEstimate,
        line_items: [
          { description: "Theory lesson", quantity: 5, unit_price: 20, total: 100 },
          { description: "Practice lesson", quantity: 10, unit_price: 50, total: 500 },
          { description: "Exam fee", quantity: 1, unit_price: 150, total: 150 },
        ],
      };

      await validateCreateCostEstimate(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should fail validation when type is missing", async () => {
      const { type, ...bodyWithoutType } = validCostEstimate;
      mockReq.body = bodyWithoutType;

      await validateCreateCostEstimate(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should fail validation with invalid type", async () => {
      mockReq.body = {
        ...validCostEstimate,
        type: "INVALID_TYPE",
      };

      await validateCreateCostEstimate(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should fail validation when recipient_name is missing", async () => {
      const { recipient_name, ...bodyWithoutName } = validCostEstimate;
      mockReq.body = bodyWithoutName;

      await validateCreateCostEstimate(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should fail validation when class_id is missing", async () => {
      const { class_id, ...bodyWithoutClassId } = validCostEstimate;
      mockReq.body = bodyWithoutClassId;

      await validateCreateCostEstimate(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should fail validation when line_items is empty", async () => {
      mockReq.body = {
        ...validCostEstimate,
        line_items: [],
      };

      await validateCreateCostEstimate(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should fail validation with invalid discount_type", async () => {
      mockReq.body = {
        ...validCostEstimate,
        discount_type: "INVALID_DISCOUNT",
      };

      await validateCreateCostEstimate(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should fail validation when valid_days is not positive", async () => {
      mockReq.body = {
        ...validCostEstimate,
        valid_days: 0,
      };

      await validateCreateCostEstimate(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should transform string numbers to actual numbers", async () => {
      mockReq.body = {
        ...validCostEstimate,
        discount_value: "15",
        valid_days: "30",
        line_items: [
          {
            description: "Test",
            quantity: "2",
            unit_price: "50.5",
            total: "101",
          },
        ],
      };

      await validateCreateCostEstimate(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
      // Body should be transformed
      expect(typeof mockReq.body.valid_days).toBe("number");
    });
  });

  describe("validateUpdateCostEstimate", () => {
    it("should pass validation with partial update data", async () => {
      mockReq.body = {
        recipient_name: "Updated Name",
      };

      await validateUpdateCostEstimate(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should pass validation with empty body", async () => {
      mockReq.body = {};

      await validateUpdateCostEstimate(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should pass validation when updating line items", async () => {
      mockReq.body = {
        line_items: [
          { description: "New item", quantity: 1, unit_price: 100, total: 100 },
        ],
      };

      await validateUpdateCostEstimate(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should fail validation with empty line_items array", async () => {
      mockReq.body = {
        line_items: [],
      };

      await validateUpdateCostEstimate(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should pass validation when updating notes", async () => {
      mockReq.body = {
        notes: "Updated notes for the estimate",
      };

      await validateUpdateCostEstimate(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should fail validation when notes exceed max length", async () => {
      mockReq.body = {
        notes: "a".repeat(2001),
      };

      await validateUpdateCostEstimate(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });
  });

  describe("validateSendEmail", () => {
    it("should pass validation with valid email", async () => {
      mockReq.body = {
        email: "recipient@example.com",
      };

      await validateSendEmail(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should pass validation with email and message", async () => {
      mockReq.body = {
        email: "recipient@example.com",
        message: "Please review the attached cost estimate",
      };

      await validateSendEmail(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should fail validation when email is missing", async () => {
      mockReq.body = {};

      await validateSendEmail(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should fail validation with invalid email format", async () => {
      mockReq.body = {
        email: "not-an-email",
      };

      await validateSendEmail(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should fail validation when message exceeds max length", async () => {
      mockReq.body = {
        email: "recipient@example.com",
        message: "a".repeat(2001),
      };

      await validateSendEmail(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });
  });
});
