import { jest } from "@jest/globals";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock validation translation helper
jest.unstable_mockModule("../../../../../src/utils/validation-translation-helper.js", () => ({
  __esModule: true,
  createValidationMessages: jest.fn(() => ({
    id: {
      required: () => "ID is required",
      arrayRequired: () => "At least one ID is required",
    },
    general: {
      requiredField: () => "This field is required",
      maxLength: (len: number) => `Maximum ${len} characters allowed`,
      positiveNumber: () => "Must be a positive number",
      validationFailed: () => "Validation failed",
    },
    email: {
      invalid: () => "Invalid email address",
    },
  })),
}));

// Import validators
const {
  createInvoiceValidatorMiddleware,
  updateInvoiceValidatorMiddleware,
  sendInvoiceValidatorMiddleware,
  markPaidValidatorMiddleware,
  voidInvoiceValidatorMiddleware,
  deleteInvoicesValidatorMiddleware,
} = await import("../../../../../src/middleware/validators/standalone/invoice-validation.js");

describe("Standalone Invoice Validation Middleware Tests", () => {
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

  describe("createInvoiceValidatorMiddleware", () => {
    const validLineItem = {
      quantity: 1,
      unit_price: 45.0,
    };

    const validInvoiceData = {
      business_id: "business-uuid-123",
      customer_id: "customer-uuid-456",
      line_items: [validLineItem],
    };

    describe("Valid Input", () => {
      it("should pass validation with minimum required fields", async () => {
        mockReq.body = validInvoiceData;

        await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
        expect(mockRes.status).not.toHaveBeenCalled();
      });

      it("should pass validation with all optional fields", async () => {
        mockReq.body = {
          ...validInvoiceData,
          invoice_type: "STANDARD",
          due_date: "2025-02-15",
          notes: "Thank you for your business",
          internal_notes: "VIP customer - priority handling",
          payment_terms: "Payment due within 14 days",
        };

        await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should accept all invoice types", async () => {
        const types = ["STANDARD", "PROFORMA", "CREDIT_NOTE"];

        for (const invoice_type of types) {
          mockReq.body = { ...validInvoiceData, invoice_type };
          await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);
          expect(mockNext).toHaveBeenCalled();
          mockNext.mockClear();
        }
      });

      it("should accept complete line item data", async () => {
        mockReq.body = {
          ...validInvoiceData,
          line_items: [
            {
              product_id: "product-uuid-789",
              description: "Driving lesson - 45 minutes",
              quantity: 2,
              unit_price: 45.0,
              tax_rate: 0.19,
              discount_percent: 10,
            },
          ],
        };

        await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should accept multiple line items", async () => {
        mockReq.body = {
          ...validInvoiceData,
          line_items: [
            { quantity: 5, unit_price: 45.0, description: "Fahrstunden" },
            { quantity: 1, unit_price: 60.0, description: "Uberlandfahrt" },
            { quantity: 1, unit_price: 55.0, description: "Autobahnfahrt" },
          ],
        };

        await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should accept null for optional nullable fields", async () => {
        mockReq.body = {
          ...validInvoiceData,
          notes: null,
          internal_notes: null,
          payment_terms: null,
        };

        await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should accept null product_id in line item", async () => {
        mockReq.body = {
          ...validInvoiceData,
          line_items: [
            {
              product_id: null,
              quantity: 1,
              unit_price: 100,
              description: "Custom service",
            },
          ],
        };

        await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should accept zero discount", async () => {
        mockReq.body = {
          ...validInvoiceData,
          line_items: [{ ...validLineItem, discount_percent: 0 }],
        };

        await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should accept 100% discount", async () => {
        mockReq.body = {
          ...validInvoiceData,
          line_items: [{ ...validLineItem, discount_percent: 100 }],
        };

        await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should accept zero unit_price", async () => {
        mockReq.body = {
          ...validInvoiceData,
          line_items: [{ quantity: 1, unit_price: 0 }],
        };

        await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });

    describe("Invalid Input", () => {
      it("should reject missing business_id", async () => {
        mockReq.body = {
          customer_id: "customer-uuid-456",
          line_items: [validLineItem],
        };

        await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject empty business_id", async () => {
        mockReq.body = {
          ...validInvoiceData,
          business_id: "",
        };

        await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject missing customer_id", async () => {
        mockReq.body = {
          business_id: "business-uuid-123",
          line_items: [validLineItem],
        };

        await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject empty customer_id", async () => {
        mockReq.body = {
          ...validInvoiceData,
          customer_id: "",
        };

        await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject missing line_items", async () => {
        mockReq.body = {
          business_id: "business-uuid-123",
          customer_id: "customer-uuid-456",
        };

        await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject empty line_items array", async () => {
        mockReq.body = {
          ...validInvoiceData,
          line_items: [],
        };

        await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject invalid invoice_type", async () => {
        mockReq.body = {
          ...validInvoiceData,
          invoice_type: "QUOTE",
        };

        await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject notes exceeding 2000 characters", async () => {
        mockReq.body = {
          ...validInvoiceData,
          notes: "a".repeat(2001),
        };

        await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject internal_notes exceeding 2000 characters", async () => {
        mockReq.body = {
          ...validInvoiceData,
          internal_notes: "a".repeat(2001),
        };

        await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject payment_terms exceeding 500 characters", async () => {
        mockReq.body = {
          ...validInvoiceData,
          payment_terms: "a".repeat(501),
        };

        await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject line item with quantity below 0.01", async () => {
        mockReq.body = {
          ...validInvoiceData,
          line_items: [{ quantity: 0, unit_price: 45 }],
        };

        await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject line item with negative unit_price", async () => {
        mockReq.body = {
          ...validInvoiceData,
          line_items: [{ quantity: 1, unit_price: -10 }],
        };

        await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject line item with negative tax_rate", async () => {
        mockReq.body = {
          ...validInvoiceData,
          line_items: [{ ...validLineItem, tax_rate: -0.1 }],
        };

        await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject line item with tax_rate above 1", async () => {
        mockReq.body = {
          ...validInvoiceData,
          line_items: [{ ...validLineItem, tax_rate: 1.5 }],
        };

        await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject line item with negative discount_percent", async () => {
        mockReq.body = {
          ...validInvoiceData,
          line_items: [{ ...validLineItem, discount_percent: -5 }],
        };

        await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject line item with discount_percent above 100", async () => {
        mockReq.body = {
          ...validInvoiceData,
          line_items: [{ ...validLineItem, discount_percent: 105 }],
        };

        await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject line item description exceeding 500 characters", async () => {
        mockReq.body = {
          ...validInvoiceData,
          line_items: [{ ...validLineItem, description: "a".repeat(501) }],
        };

        await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });
    });

    describe("Edge Cases", () => {
      it("should handle empty object", async () => {
        mockReq.body = {};

        await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should handle null input", async () => {
        mockReq.body = null;

        await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should use default language when getLanguage is not available", async () => {
        mockReq.getLanguage = undefined;
        mockReq.body = validInvoiceData;

        await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe("updateInvoiceValidatorMiddleware", () => {
    describe("Valid Input", () => {
      it("should pass validation with minimum required fields", async () => {
        mockReq.body = { business_id: "business-uuid-123" };

        await updateInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with single field update", async () => {
        mockReq.body = {
          business_id: "business-uuid-123",
          notes: "Updated notes",
        };

        await updateInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with updated line items", async () => {
        mockReq.body = {
          business_id: "business-uuid-123",
          line_items: [{ quantity: 3, unit_price: 50.0 }],
        };

        await updateInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with customer_id update", async () => {
        mockReq.body = {
          business_id: "business-uuid-123",
          customer_id: "new-customer-uuid",
        };

        await updateInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });

    describe("Invalid Input", () => {
      it("should reject missing business_id", async () => {
        mockReq.body = { notes: "Updated notes" };

        await updateInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject empty business_id", async () => {
        mockReq.body = { business_id: "", notes: "Updated notes" };

        await updateInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject empty line_items array if provided", async () => {
        mockReq.body = {
          business_id: "business-uuid-123",
          line_items: [],
        };

        await updateInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject notes exceeding max length", async () => {
        mockReq.body = {
          business_id: "business-uuid-123",
          notes: "a".repeat(2001),
        };

        await updateInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });
    });
  });

  describe("sendInvoiceValidatorMiddleware", () => {
    describe("Valid Input", () => {
      it("should pass validation with minimum required fields", async () => {
        mockReq.body = { business_id: "business-uuid-123" };

        await sendInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with email override", async () => {
        mockReq.body = {
          business_id: "business-uuid-123",
          email: "override@example.com",
        };

        await sendInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });

    describe("Invalid Input", () => {
      it("should reject missing business_id", async () => {
        mockReq.body = { email: "test@example.com" };

        await sendInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject empty business_id", async () => {
        mockReq.body = { business_id: "" };

        await sendInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject invalid email format", async () => {
        mockReq.body = {
          business_id: "business-uuid-123",
          email: "not-an-email",
        };

        await sendInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });
    });
  });

  describe("markPaidValidatorMiddleware", () => {
    describe("Valid Input", () => {
      it("should pass validation with minimum required fields", async () => {
        mockReq.body = { business_id: "business-uuid-123" };

        await markPaidValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with all optional fields", async () => {
        mockReq.body = {
          business_id: "business-uuid-123",
          payment_method: "BANK_TRANSFER",
          payment_reference: "TXN-2025-001",
          amount: 450.0,
        };

        await markPaidValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should accept partial payment amount", async () => {
        mockReq.body = {
          business_id: "business-uuid-123",
          amount: 100.0,
        };

        await markPaidValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });

    describe("Invalid Input", () => {
      it("should reject missing business_id", async () => {
        mockReq.body = { payment_method: "CASH" };

        await markPaidValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject empty business_id", async () => {
        mockReq.body = { business_id: "" };

        await markPaidValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject payment_method exceeding 50 characters", async () => {
        mockReq.body = {
          business_id: "business-uuid-123",
          payment_method: "a".repeat(51),
        };

        await markPaidValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject payment_reference exceeding 100 characters", async () => {
        mockReq.body = {
          business_id: "business-uuid-123",
          payment_reference: "a".repeat(101),
        };

        await markPaidValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject amount below 0.01", async () => {
        mockReq.body = {
          business_id: "business-uuid-123",
          amount: 0,
        };

        await markPaidValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject negative amount", async () => {
        mockReq.body = {
          business_id: "business-uuid-123",
          amount: -50,
        };

        await markPaidValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });
    });
  });

  describe("voidInvoiceValidatorMiddleware", () => {
    describe("Valid Input", () => {
      it("should pass validation with minimum required fields", async () => {
        mockReq.body = { business_id: "business-uuid-123" };

        await voidInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with reason", async () => {
        mockReq.body = {
          business_id: "business-uuid-123",
          reason: "Customer requested cancellation",
        };

        await voidInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });

    describe("Invalid Input", () => {
      it("should reject missing business_id", async () => {
        mockReq.body = { reason: "Cancelled" };

        await voidInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject empty business_id", async () => {
        mockReq.body = { business_id: "" };

        await voidInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject reason exceeding 500 characters", async () => {
        mockReq.body = {
          business_id: "business-uuid-123",
          reason: "a".repeat(501),
        };

        await voidInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });
    });
  });

  describe("deleteInvoicesValidatorMiddleware", () => {
    describe("Valid Input", () => {
      it("should pass validation with valid data", async () => {
        mockReq.body = {
          ids: ["invoice-uuid-123"],
          business_id: "business-uuid-456",
        };

        await deleteInvoicesValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with multiple ids", async () => {
        mockReq.body = {
          ids: ["invoice-uuid-1", "invoice-uuid-2", "invoice-uuid-3"],
          business_id: "business-uuid-456",
        };

        await deleteInvoicesValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });

    describe("Invalid Input", () => {
      it("should reject missing ids field", async () => {
        mockReq.body = { business_id: "business-uuid-456" };

        await deleteInvoicesValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject missing business_id", async () => {
        mockReq.body = { ids: ["invoice-uuid-123"] };

        await deleteInvoicesValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject empty ids array", async () => {
        mockReq.body = {
          ids: [],
          business_id: "business-uuid-456",
        };

        await deleteInvoicesValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject ids as non-array", async () => {
        mockReq.body = {
          ids: "invoice-uuid-123",
          business_id: "business-uuid-456",
        };

        await deleteInvoicesValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject empty string in ids array", async () => {
        mockReq.body = {
          ids: ["valid-id", ""],
          business_id: "business-uuid-456",
        };

        await deleteInvoicesValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should reject empty business_id", async () => {
        mockReq.body = {
          ids: ["invoice-uuid-123"],
          business_id: "",
        };

        await deleteInvoicesValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });
    });
  });

  describe("German-specific Invoice Scenarios", () => {
    const validInvoiceData = {
      business_id: "business-uuid-123",
      customer_id: "customer-uuid-456",
      line_items: [{ quantity: 1, unit_price: 45 }],
    };

    it("should accept German invoice notes", async () => {
      mockReq.body = {
        ...validInvoiceData,
        notes: "Vielen Dank fur Ihren Auftrag. Zahlbar innerhalb von 14 Tagen.",
        payment_terms: "Zahlbar sofort ohne Abzug",
      };

      await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should accept typical German driving school line items", async () => {
      mockReq.body = {
        ...validInvoiceData,
        line_items: [
          { quantity: 10, unit_price: 45, description: "Fahrstunde a 45 Min" },
          { quantity: 5, unit_price: 65, description: "Uberlandfahrt 90 Min" },
          { quantity: 4, unit_price: 60, description: "Autobahnfahrt 90 Min" },
          { quantity: 1, unit_price: 55, description: "Nachtfahrt 45 Min" },
          { quantity: 1, unit_price: 145, description: "Praktische Prufung" },
        ],
      };

      await createInvoiceValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should accept German payment methods", async () => {
      const methods = ["Uberweisung", "Bar", "EC-Karte", "Lastschrift"];

      for (const payment_method of methods) {
        mockReq.body = {
          business_id: "business-uuid-123",
          payment_method,
        };
        await markPaidValidatorMiddleware(mockReq, mockRes, mockNext);
        expect(mockNext).toHaveBeenCalled();
        mockNext.mockClear();
      }
    });
  });
});
