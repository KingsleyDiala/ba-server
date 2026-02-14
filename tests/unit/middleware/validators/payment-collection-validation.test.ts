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
      required: () => "ID is required",
    },
    general: {
      minLength: (len: number) => `Minimum ${len} characters required`,
      maxLength: (len: number) => `Maximum ${len} characters allowed`,
      validationFailed: () => "Validation failed",
    },
  })),
}));

// Import validators
const {
  processPaymentValidatorMiddleware,
  voidPaymentValidatorMiddleware,
  getPayerInfoValidatorMiddleware,
} = await import("../../../../src/middleware/validators/fahrschule/paymentCollectionValidationMiddleware.js");

describe("Payment Collection Validation Middleware Tests", () => {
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

  describe("processPaymentValidatorMiddleware", () => {
    const validPaymentData = {
      payerType: "student",
      payerId: "payer-uuid-123",
      invoiceIds: ["invoice-uuid-1", "invoice-uuid-2"],
    };

    describe("Valid Input", () => {
      it("should pass validation with minimum required fields", async () => {
        mockReq.body = validPaymentData;

        await processPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
        expect(mockRes.status).not.toHaveBeenCalled();
      });

      it("should pass validation with all optional fields", async () => {
        mockReq.body = {
          ...validPaymentData,
          applyCredit: true,
          paymentMethods: [
            { method: "CASH", amount: 100 },
            { method: "CARD", amount: 50 },
          ],
          isAdvancePayment: false,
          advancePaymentAmount: undefined,
          calculationData: {
            amountGiven: 200,
            changeDue: 50,
            denominationBreakdown: { 100: 1, 50: 1 },
          },
          notes: "Payment for driving lessons",
        };

        await processPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should accept student payer type", async () => {
        mockReq.body = { ...validPaymentData, payerType: "student" };

        await processPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should accept benefactor payer type", async () => {
        mockReq.body = { ...validPaymentData, payerType: "benefactor" };

        await processPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should accept all valid payment methods", async () => {
        const methods = ["CASH", "CARD", "BANK_TRANSFER", "ONLINE"];

        for (const method of methods) {
          mockReq.body = {
            ...validPaymentData,
            paymentMethods: [{ method, amount: 50 }],
          };
          await processPaymentValidatorMiddleware(mockReq, mockRes, mockNext);
          expect(mockNext).toHaveBeenCalled();
          mockNext.mockClear();
        }
      });

      it("should accept split payment with multiple methods", async () => {
        mockReq.body = {
          ...validPaymentData,
          paymentMethods: [
            { method: "CASH", amount: 100 },
            { method: "CARD", amount: 50 },
            { method: "BANK_TRANSFER", amount: 25 },
          ],
        };

        await processPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should accept advance payment", async () => {
        mockReq.body = {
          payerType: "student",
          payerId: "payer-uuid-123",
          isAdvancePayment: true,
          advancePaymentAmount: 500,
          paymentMethods: [{ method: "CASH", amount: 500 }],
        };

        await processPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should accept payment with credit only (empty paymentMethods)", async () => {
        mockReq.body = {
          ...validPaymentData,
          applyCredit: true,
          paymentMethods: [],
        };

        await processPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should accept amount as string (transforms to number)", async () => {
        mockReq.body = {
          ...validPaymentData,
          paymentMethods: [{ method: "CASH", amount: "100.50" }],
        };

        await processPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should accept calculation data with string amounts", async () => {
        mockReq.body = {
          ...validPaymentData,
          calculationData: {
            amountGiven: "200.00",
            changeDue: "50.00",
          },
        };

        await processPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should accept null notes", async () => {
        mockReq.body = {
          ...validPaymentData,
          notes: null,
        };

        await processPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should accept empty invoiceIds for advance payment", async () => {
        mockReq.body = {
          payerType: "student",
          payerId: "payer-uuid-123",
          isAdvancePayment: true,
          advancePaymentAmount: 200,
        };

        await processPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });

    describe("Invalid Input", () => {
      it("should reject invalid payer type", async () => {
        mockReq.body = { ...validPaymentData, payerType: "company" };

        await processPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
        expect(mockRes.json).toHaveBeenCalledWith(
          expect.objectContaining({
            success: false,
          })
        );
      });

      it("should reject missing payerType", async () => {
        const { payerType, ...data } = validPaymentData;
        mockReq.body = data;

        await processPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject missing payerId", async () => {
        const { payerId, ...data } = validPaymentData;
        mockReq.body = data;

        await processPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject empty payerId", async () => {
        mockReq.body = { ...validPaymentData, payerId: "" };

        await processPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject invalid payment method enum", async () => {
        mockReq.body = {
          ...validPaymentData,
          paymentMethods: [{ method: "PAYPAL", amount: 50 }],
        };

        await processPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject non-positive amount in payment method", async () => {
        mockReq.body = {
          ...validPaymentData,
          paymentMethods: [{ method: "CASH", amount: 0 }],
        };

        await processPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject negative amount in payment method", async () => {
        mockReq.body = {
          ...validPaymentData,
          paymentMethods: [{ method: "CASH", amount: -50 }],
        };

        await processPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject notes exceeding 500 characters", async () => {
        mockReq.body = {
          ...validPaymentData,
          notes: "a".repeat(501),
        };

        await processPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });
    });

    describe("Edge Cases", () => {
      it("should handle empty object", async () => {
        mockReq.body = {};

        await processPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should handle null input", async () => {
        mockReq.body = null;

        await processPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should use default language when getLanguage is not available", async () => {
        mockReq.getLanguage = undefined;
        mockReq.body = validPaymentData;

        await processPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should accept decimal amounts", async () => {
        mockReq.body = {
          ...validPaymentData,
          paymentMethods: [{ method: "CASH", amount: 45.99 }],
        };

        await processPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe("voidPaymentValidatorMiddleware", () => {
    describe("Valid Input", () => {
      it("should pass validation with valid reason", async () => {
        mockReq.body = { reason: "Customer requested refund" };

        await voidPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with minimum length reason (3 chars)", async () => {
        mockReq.body = { reason: "Bad" };

        await voidPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with maximum length reason (500 chars)", async () => {
        mockReq.body = { reason: "a".repeat(500) };

        await voidPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });

    describe("Invalid Input", () => {
      it("should reject missing reason", async () => {
        mockReq.body = {};

        await voidPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject reason too short (less than 3 chars)", async () => {
        mockReq.body = { reason: "ab" };

        await voidPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject reason exceeding 500 characters", async () => {
        mockReq.body = { reason: "a".repeat(501) };

        await voidPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject empty reason string", async () => {
        mockReq.body = { reason: "" };

        await voidPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });
    });

    describe("Edge Cases", () => {
      it("should handle null input", async () => {
        mockReq.body = null;

        await voidPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should use default language when getLanguage is not available", async () => {
        mockReq.getLanguage = undefined;
        mockReq.body = { reason: "Valid reason" };

        await voidPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe("getPayerInfoValidatorMiddleware", () => {
    describe("Valid Input", () => {
      it("should pass validation with student type", async () => {
        mockReq.params = { type: "student", id: "payer-uuid-123" };

        await getPayerInfoValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with benefactor type", async () => {
        mockReq.params = { type: "benefactor", id: "benefactor-uuid-456" };

        await getPayerInfoValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });

    describe("Invalid Input", () => {
      it("should reject invalid type enum", async () => {
        mockReq.params = { type: "company", id: "payer-uuid-123" };

        await getPayerInfoValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject missing type", async () => {
        mockReq.params = { id: "payer-uuid-123" };

        await getPayerInfoValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject missing id", async () => {
        mockReq.params = { type: "student" };

        await getPayerInfoValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject empty id", async () => {
        mockReq.params = { type: "student", id: "" };

        await getPayerInfoValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });
    });

    describe("Edge Cases", () => {
      it("should handle missing params object", async () => {
        mockReq.params = {};

        await getPayerInfoValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should handle null params", async () => {
        mockReq.params = null;

        await getPayerInfoValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should use default language when getLanguage is not available", async () => {
        mockReq.getLanguage = undefined;
        mockReq.params = { type: "student", id: "payer-uuid-123" };

        await getPayerInfoValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe("German Driving School Payment Scenarios", () => {
    describe("Typical Payment Scenarios", () => {
      it("should validate student lesson payment", async () => {
        mockReq.body = {
          payerType: "student",
          payerId: "student-123",
          invoiceIds: ["invoice-fahrstunden-001"],
          paymentMethods: [{ method: "CASH", amount: 450 }],
          calculationData: {
            amountGiven: 500,
            changeDue: 50,
          },
          notes: "Zahlung fur 10 Fahrstunden",
        };

        await processPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should validate benefactor payment for student", async () => {
        mockReq.body = {
          payerType: "benefactor",
          payerId: "benefactor-parent-456",
          invoiceIds: ["invoice-fahrstunden-001", "invoice-prufung-002"],
          paymentMethods: [{ method: "BANK_TRANSFER", amount: 1500 }],
          notes: "Zahlung durch Eltern",
        };

        await processPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should validate split payment (cash + card)", async () => {
        mockReq.body = {
          payerType: "student",
          payerId: "student-789",
          invoiceIds: ["invoice-001"],
          paymentMethods: [
            { method: "CASH", amount: 200 },
            { method: "CARD", amount: 250 },
          ],
        };

        await processPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should validate advance payment (Vorauszahlung)", async () => {
        mockReq.body = {
          payerType: "student",
          payerId: "student-new-001",
          isAdvancePayment: true,
          advancePaymentAmount: 1000,
          paymentMethods: [{ method: "BANK_TRANSFER", amount: 1000 }],
          notes: "Vorauszahlung fur Fuhrerschein Klasse B",
        };

        await processPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should validate void payment with German reason", async () => {
        mockReq.body = {
          reason: "Fehlerhafte Buchung - Kunde hat bereits bezahlt",
        };

        await voidPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe("Language Support", () => {
    it("should use German validation messages when language is de", async () => {
      mockReq.getLanguage = jest.fn().mockReturnValue("de");
      mockReq.body = { payerType: "invalid" };

      await processPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockReq.getLanguage).toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should default to English when getLanguage returns undefined", async () => {
      mockReq.getLanguage = jest.fn().mockReturnValue(undefined);
      mockReq.body = {
        payerType: "student",
        payerId: "test-id",
      };

      await processPaymentValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });
  });
});
