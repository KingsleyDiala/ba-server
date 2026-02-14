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
      required: (field: string) => `${field} is required`,
      maxLength: (len: number) => `Maximum ${len} characters allowed`,
    },
  })),
}));

// Import validators
const {
  createBenefactorConfigValidatorMiddleware,
  updateBenefactorConfigValidatorMiddleware,
  calculateCoverageValidatorMiddleware,
} = await import(
  "../../../../src/middleware/validators/fahrschule/benefactor-config-validation-middleware.js"
);

describe("Benefactor Config Validation Middleware Tests", () => {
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

  describe("createBenefactorConfigValidatorMiddleware", () => {
    const validConfig = {
      benefactor_id: "benefactor-123",
      coverage_type: "FULL",
      is_active: true,
    };

    it("should pass validation with valid full coverage config", async () => {
      mockReq.body = validConfig;

      await createBenefactorConfigValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockRes.status).not.toHaveBeenCalled();
    });

    it("should pass validation with percentage coverage", async () => {
      mockReq.body = {
        ...validConfig,
        coverage_type: "PERCENTAGE",
        coverage_percentage: 50,
      };

      await createBenefactorConfigValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should pass validation with fixed amount coverage", async () => {
      mockReq.body = {
        ...validConfig,
        coverage_type: "FIXED_AMOUNT",
        fixed_amount: 1000,
      };

      await createBenefactorConfigValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should pass validation with all optional fields", async () => {
      mockReq.body = {
        ...validConfig,
        coverage_percentage: 80,
        fixed_amount: 500,
        max_amount: 2000,
        used_amount: 100,
        valid_from: new Date().toISOString(),
        valid_until: new Date(Date.now() + 86400000).toISOString(),
        priority: 2,
        notes: "Special agreement",
      };

      await createBenefactorConfigValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should fail validation when benefactor_id is missing", async () => {
      const { benefactor_id, ...bodyWithoutBenefactorId } = validConfig;
      mockReq.body = bodyWithoutBenefactorId;

      await createBenefactorConfigValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: expect.any(String),
        errors: expect.any(Array),
      });
    });

    it("should fail validation with invalid coverage_type", async () => {
      mockReq.body = {
        ...validConfig,
        coverage_type: "INVALID_TYPE",
      };

      await createBenefactorConfigValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should fail validation when coverage_percentage exceeds 100", async () => {
      mockReq.body = {
        ...validConfig,
        coverage_type: "PERCENTAGE",
        coverage_percentage: 150,
      };

      await createBenefactorConfigValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should fail validation when coverage_percentage is negative", async () => {
      mockReq.body = {
        ...validConfig,
        coverage_type: "PERCENTAGE",
        coverage_percentage: -10,
      };

      await createBenefactorConfigValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should fail validation when fixed_amount is negative", async () => {
      mockReq.body = {
        ...validConfig,
        coverage_type: "FIXED_AMOUNT",
        fixed_amount: -100,
      };

      await createBenefactorConfigValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should fail validation when notes exceed max length", async () => {
      mockReq.body = {
        ...validConfig,
        notes: "a".repeat(1001),
      };

      await createBenefactorConfigValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });
  });

  describe("updateBenefactorConfigValidatorMiddleware", () => {
    it("should pass validation with partial update data", async () => {
      mockReq.body = {
        coverage_percentage: 75,
      };

      await updateBenefactorConfigValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should pass validation with empty body (all fields optional)", async () => {
      mockReq.body = {};

      await updateBenefactorConfigValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should pass validation when updating is_active", async () => {
      mockReq.body = { is_active: false };

      await updateBenefactorConfigValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should fail validation with invalid coverage_percentage", async () => {
      mockReq.body = { coverage_percentage: 200 };

      await updateBenefactorConfigValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should fail validation with extra unknown fields (strict)", async () => {
      mockReq.body = { unknown_field: "value" };

      await updateBenefactorConfigValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });
  });

  describe("calculateCoverageValidatorMiddleware", () => {
    it("should pass validation with valid line item", async () => {
      mockReq.body = {
        line_item: {
          category: "THEORY",
          line_total: 100,
        },
      };

      await calculateCoverageValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should pass validation without category (optional)", async () => {
      mockReq.body = {
        line_item: {
          line_total: 50,
        },
      };

      await calculateCoverageValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should fail validation when line_total is missing", async () => {
      mockReq.body = {
        line_item: {
          category: "PRACTICE",
        },
      };

      await calculateCoverageValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should fail validation when line_total is negative", async () => {
      mockReq.body = {
        line_item: {
          line_total: -50,
        },
      };

      await calculateCoverageValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should fail validation with invalid category", async () => {
      mockReq.body = {
        line_item: {
          category: "INVALID_CATEGORY",
          line_total: 100,
        },
      };

      await calculateCoverageValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should accept all valid categories", async () => {
      const validCategories = [
        "THEORY",
        "PRACTICE",
        "SPECIAL_TRIP",
        "FEE",
        "EXAM",
        "MATERIAL",
        "ALL",
      ];

      for (const category of validCategories) {
        mockReq.body = {
          line_item: { category, line_total: 100 },
        };
        mockRes.status.mockClear();
        mockNext.mockClear();

        await calculateCoverageValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      }
    });
  });
});
