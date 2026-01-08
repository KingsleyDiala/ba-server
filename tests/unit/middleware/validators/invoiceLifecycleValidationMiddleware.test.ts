/**
 * Invoice Lifecycle Validation Middleware Tests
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
      required: (field: string) => `${field} is required`,
      maxLength: (max: number) => `Maximum ${max} characters allowed`,
      numericRequired: () => "Must be a valid number",
      validationFailed: () => "Validation failed",
    },
    payment: {
      amountPositive: () => "Amount must be positive",
    },
  })),
}));

describe("Invoice Lifecycle Validation Middleware", () => {
  let voidInvoiceValidatorMiddleware: any;
  let createCreditNoteValidatorMiddleware: any;

  const mockNext = jest.fn();
  const mockJson = jest.fn();
  const mockStatus = jest.fn(() => ({ json: mockJson }));

  const createMockRequest = (body: any = {}) => ({
    body,
    getLanguage: () => "en",
  });

  const createMockResponse = () => ({
    status: mockStatus,
    json: mockJson,
  });

  beforeAll(async () => {
    const middleware = await import(
      "../../../../src/middleware/validators/fahrschule/invoice-lifecycle-validation-middleware.js"
    );
    voidInvoiceValidatorMiddleware = middleware.voidInvoiceValidatorMiddleware;
    createCreditNoteValidatorMiddleware = middleware.createCreditNoteValidatorMiddleware;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockStatus.mockReturnValue({ json: mockJson });
  });

  // =============================================================================
  // voidInvoiceValidatorMiddleware
  // =============================================================================
  describe("voidInvoiceValidatorMiddleware", () => {
    describe("Valid Input", () => {
      it("should call next() for valid reason", async () => {
        const req = createMockRequest({ reason: "Customer requested cancellation" });
        const res = createMockResponse();

        await voidInvoiceValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for reason with minimum length (1 char)", async () => {
        const req = createMockRequest({ reason: "X" });
        const res = createMockResponse();

        await voidInvoiceValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for reason at maximum length (500 chars)", async () => {
        const req = createMockRequest({ reason: "R".repeat(500) });
        const res = createMockResponse();

        await voidInvoiceValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for reason with German characters", async () => {
        const req = createMockRequest({
          reason: "Stornierung wegen Fehler in der Rechnungsstellung - äöüß",
        });
        const res = createMockResponse();

        await voidInvoiceValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
      });

      it("should call next() for reason with special characters", async () => {
        const req = createMockRequest({
          reason: "Cancelled: Invoice #123 - duplicate billing (see ref: ABC-456)",
        });
        const res = createMockResponse();

        await voidInvoiceValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
      });
    });

    describe("Invalid Input - Missing Reason", () => {
      it("should return 400 for missing reason", async () => {
        const req = createMockRequest({});
        const res = createMockResponse();

        await voidInvoiceValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockJson).toHaveBeenCalledWith(
          expect.objectContaining({
            success: false,
          })
        );
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for null reason", async () => {
        const req = createMockRequest({ reason: null });
        const res = createMockResponse();

        await voidInvoiceValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for undefined reason", async () => {
        const req = createMockRequest({ reason: undefined });
        const res = createMockResponse();

        await voidInvoiceValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for empty string reason", async () => {
        const req = createMockRequest({ reason: "" });
        const res = createMockResponse();

        await voidInvoiceValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });
    });

    describe("Invalid Input - Reason Length", () => {
      it("should return 400 for reason exceeding 500 characters", async () => {
        const req = createMockRequest({ reason: "R".repeat(501) });
        const res = createMockResponse();

        await voidInvoiceValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for very long reason (1000 chars)", async () => {
        const req = createMockRequest({ reason: "X".repeat(1000) });
        const res = createMockResponse();

        await voidInvoiceValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });
    });

    describe("Invalid Input - Type Errors", () => {
      it("should return 400 for numeric reason", async () => {
        const req = createMockRequest({ reason: 12345 });
        const res = createMockResponse();

        await voidInvoiceValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for boolean reason", async () => {
        const req = createMockRequest({ reason: true });
        const res = createMockResponse();

        await voidInvoiceValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for array reason", async () => {
        const req = createMockRequest({ reason: ["reason1", "reason2"] });
        const res = createMockResponse();

        await voidInvoiceValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for object reason", async () => {
        const req = createMockRequest({ reason: { text: "reason" } });
        const res = createMockResponse();

        await voidInvoiceValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });
    });

    describe("Strict Mode - Extra Fields", () => {
      it("should return 400 for extra fields", async () => {
        const req = createMockRequest({
          reason: "Valid reason",
          extra_field: "not_allowed",
        });
        const res = createMockResponse();

        await voidInvoiceValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for multiple extra fields", async () => {
        const req = createMockRequest({
          reason: "Valid reason",
          field1: "value1",
          field2: "value2",
        });
        const res = createMockResponse();

        await voidInvoiceValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });
    });

    describe("Error Response Format", () => {
      it("should return proper error structure", async () => {
        const req = createMockRequest({});
        const res = createMockResponse();

        await voidInvoiceValidatorMiddleware(req, res, mockNext);

        expect(mockJson).toHaveBeenCalledWith(
          expect.objectContaining({
            success: false,
            message: expect.any(String),
            errors: expect.any(Array),
          })
        );
      });
    });
  });

  // =============================================================================
  // createCreditNoteValidatorMiddleware
  // =============================================================================
  describe("createCreditNoteValidatorMiddleware", () => {
    describe("Valid Input - Reason Only", () => {
      it("should call next() for valid reason only", async () => {
        const req = createMockRequest({ reason: "Partial refund for service" });
        const res = createMockResponse();

        await createCreditNoteValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for reason with minimum length", async () => {
        const req = createMockRequest({ reason: "A" });
        const res = createMockResponse();

        await createCreditNoteValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
      });

      it("should call next() for reason at maximum length", async () => {
        const req = createMockRequest({ reason: "C".repeat(500) });
        const res = createMockResponse();

        await createCreditNoteValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
      });
    });

    describe("Valid Input - With Line Items", () => {
      it("should call next() for valid credit note with one line item", async () => {
        const req = createMockRequest({
          reason: "Refund for cancelled lesson",
          line_items: [
            {
              description: "Fahrstunde B - Stornierung",
              quantity: 1,
              unit_price: 50,
            },
          ],
        });
        const res = createMockResponse();

        await createCreditNoteValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
        expect(mockStatus).not.toHaveBeenCalled();
      });

      it("should call next() for credit note with multiple line items", async () => {
        const req = createMockRequest({
          reason: "Multiple service refund",
          line_items: [
            { description: "Lesson 1 refund", quantity: 1, unit_price: 50 },
            { description: "Lesson 2 refund", quantity: 2, unit_price: 45 },
            { description: "Material refund", quantity: 1, unit_price: 20 },
          ],
        });
        const res = createMockResponse();

        await createCreditNoteValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
      });

      it("should call next() for line item with optional tax_rate", async () => {
        const req = createMockRequest({
          reason: "Tax inclusive refund",
          line_items: [
            {
              description: "Service refund with tax",
              quantity: 1,
              unit_price: 100,
              tax_rate: 0.19,
            },
          ],
        });
        const res = createMockResponse();

        await createCreditNoteValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
      });

      it("should call next() for line item with zero tax_rate", async () => {
        const req = createMockRequest({
          reason: "Tax-free refund",
          line_items: [
            {
              description: "Tax exempt service",
              quantity: 1,
              unit_price: 100,
              tax_rate: 0,
            },
          ],
        });
        const res = createMockResponse();

        await createCreditNoteValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
      });

      it("should call next() for line item with optional category", async () => {
        const req = createMockRequest({
          reason: "Categorized refund",
          line_items: [
            {
              description: "Theory lesson refund",
              quantity: 1,
              unit_price: 30,
              category: "THEORY",
            },
          ],
        });
        const res = createMockResponse();

        await createCreditNoteValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
      });

      it("should call next() for all valid coverage categories", async () => {
        const categories = ["THEORY", "PRACTICE", "SPECIAL_TRIP", "FEE", "EXAM", "MATERIAL", "ALL"];

        for (const category of categories) {
          const req = createMockRequest({
            reason: `Refund for ${category}`,
            line_items: [
              {
                description: `${category} refund`,
                quantity: 1,
                unit_price: 50,
                category,
              },
            ],
          });
          const res = createMockResponse();
          jest.clearAllMocks();
          mockStatus.mockReturnValue({ json: mockJson });

          await createCreditNoteValidatorMiddleware(req, res, mockNext);

          expect(mockNext).toHaveBeenCalled();
        }
      });

      it("should call next() for empty line_items array", async () => {
        const req = createMockRequest({
          reason: "Refund without items",
          line_items: [],
        });
        const res = createMockResponse();

        await createCreditNoteValidatorMiddleware(req, res, mockNext);

        expect(mockNext).toHaveBeenCalled();
      });
    });

    describe("Invalid Input - Missing Reason", () => {
      it("should return 400 for missing reason", async () => {
        const req = createMockRequest({
          line_items: [{ description: "Test", quantity: 1, unit_price: 50 }],
        });
        const res = createMockResponse();

        await createCreditNoteValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for empty reason", async () => {
        const req = createMockRequest({
          reason: "",
          line_items: [{ description: "Test", quantity: 1, unit_price: 50 }],
        });
        const res = createMockResponse();

        await createCreditNoteValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for reason exceeding max length", async () => {
        const req = createMockRequest({
          reason: "X".repeat(501),
        });
        const res = createMockResponse();

        await createCreditNoteValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });
    });

    describe("Invalid Input - Line Item Validation", () => {
      it("should return 400 for line item missing description", async () => {
        const req = createMockRequest({
          reason: "Valid reason",
          line_items: [{ quantity: 1, unit_price: 50 }],
        });
        const res = createMockResponse();

        await createCreditNoteValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for line item with empty description", async () => {
        const req = createMockRequest({
          reason: "Valid reason",
          line_items: [{ description: "", quantity: 1, unit_price: 50 }],
        });
        const res = createMockResponse();

        await createCreditNoteValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for line item with description exceeding 500 chars", async () => {
        const req = createMockRequest({
          reason: "Valid reason",
          line_items: [{ description: "D".repeat(501), quantity: 1, unit_price: 50 }],
        });
        const res = createMockResponse();

        await createCreditNoteValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for line item missing quantity", async () => {
        const req = createMockRequest({
          reason: "Valid reason",
          line_items: [{ description: "Test", unit_price: 50 }],
        });
        const res = createMockResponse();

        await createCreditNoteValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for line item with non-integer quantity", async () => {
        const req = createMockRequest({
          reason: "Valid reason",
          line_items: [{ description: "Test", quantity: 1.5, unit_price: 50 }],
        });
        const res = createMockResponse();

        await createCreditNoteValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for line item missing unit_price", async () => {
        const req = createMockRequest({
          reason: "Valid reason",
          line_items: [{ description: "Test", quantity: 1 }],
        });
        const res = createMockResponse();

        await createCreditNoteValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for line item with zero unit_price", async () => {
        const req = createMockRequest({
          reason: "Valid reason",
          line_items: [{ description: "Test", quantity: 1, unit_price: 0 }],
        });
        const res = createMockResponse();

        await createCreditNoteValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for line item with negative unit_price", async () => {
        const req = createMockRequest({
          reason: "Valid reason",
          line_items: [{ description: "Test", quantity: 1, unit_price: -50 }],
        });
        const res = createMockResponse();

        await createCreditNoteValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for line item with tax_rate below 0", async () => {
        const req = createMockRequest({
          reason: "Valid reason",
          line_items: [{ description: "Test", quantity: 1, unit_price: 50, tax_rate: -0.1 }],
        });
        const res = createMockResponse();

        await createCreditNoteValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for line item with tax_rate above 1", async () => {
        const req = createMockRequest({
          reason: "Valid reason",
          line_items: [{ description: "Test", quantity: 1, unit_price: 50, tax_rate: 1.1 }],
        });
        const res = createMockResponse();

        await createCreditNoteValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for line item with invalid category", async () => {
        const req = createMockRequest({
          reason: "Valid reason",
          line_items: [
            { description: "Test", quantity: 1, unit_price: 50, category: "INVALID" },
          ],
        });
        const res = createMockResponse();

        await createCreditNoteValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });
    });

    describe("Strict Mode - Extra Fields", () => {
      it("should return 400 for extra fields in body", async () => {
        const req = createMockRequest({
          reason: "Valid reason",
          extra_field: "not_allowed",
        });
        const res = createMockResponse();

        await createCreditNoteValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should return 400 for multiple extra fields", async () => {
        const req = createMockRequest({
          reason: "Valid reason",
          field1: "value1",
          field2: "value2",
        });
        const res = createMockResponse();

        await createCreditNoteValidatorMiddleware(req, res, mockNext);

        expect(mockStatus).toHaveBeenCalledWith(400);
        expect(mockNext).not.toHaveBeenCalled();
      });
    });

    describe("Error Response Format", () => {
      it("should return proper error structure", async () => {
        const req = createMockRequest({});
        const res = createMockResponse();

        await createCreditNoteValidatorMiddleware(req, res, mockNext);

        expect(mockJson).toHaveBeenCalledWith(
          expect.objectContaining({
            success: false,
            message: expect.any(String),
            errors: expect.any(Array),
          })
        );
      });

      it("should include validation errors array", async () => {
        const req = createMockRequest({ reason: "" });
        const res = createMockResponse();

        await createCreditNoteValidatorMiddleware(req, res, mockNext);

        expect(mockJson).toHaveBeenCalledWith(
          expect.objectContaining({
            errors: expect.arrayContaining([
              expect.objectContaining({
                message: expect.any(String),
              }),
            ]),
          })
        );
      });
    });
  });

  // =============================================================================
  // Language Support
  // =============================================================================
  describe("Language Support", () => {
    it("should use language from request for void invoice", async () => {
      const req = {
        body: {},
        getLanguage: () => "de",
      };
      const res = createMockResponse();

      await voidInvoiceValidatorMiddleware(req, res, mockNext);

      expect(mockStatus).toHaveBeenCalledWith(400);
    });

    it("should use language from request for credit note", async () => {
      const req = {
        body: {},
        getLanguage: () => "de",
      };
      const res = createMockResponse();

      await createCreditNoteValidatorMiddleware(req, res, mockNext);

      expect(mockStatus).toHaveBeenCalledWith(400);
    });

    it("should default to English when no language function for void invoice", async () => {
      const req = {
        body: {},
      };
      const res = createMockResponse();

      await voidInvoiceValidatorMiddleware(req, res, mockNext);

      expect(mockStatus).toHaveBeenCalledWith(400);
    });

    it("should default to English when no language function for credit note", async () => {
      const req = {
        body: {},
      };
      const res = createMockResponse();

      await createCreditNoteValidatorMiddleware(req, res, mockNext);

      expect(mockStatus).toHaveBeenCalledWith(400);
    });
  });

  // =============================================================================
  // Edge Cases
  // =============================================================================
  describe("Edge Cases", () => {
    it("should handle whitespace-only reason", async () => {
      const req = createMockRequest({ reason: "   " });
      const res = createMockResponse();

      await voidInvoiceValidatorMiddleware(req, res, mockNext);

      // Whitespace is still a valid string, passes min(1)
      expect(mockNext).toHaveBeenCalled();
    });

    it("should handle line_items as non-array", async () => {
      const req = createMockRequest({
        reason: "Valid reason",
        line_items: "not-an-array",
      });
      const res = createMockResponse();

      await createCreditNoteValidatorMiddleware(req, res, mockNext);

      expect(mockStatus).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should handle line item with string quantity", async () => {
      const req = createMockRequest({
        reason: "Valid reason",
        line_items: [{ description: "Test", quantity: "1", unit_price: 50 }],
      });
      const res = createMockResponse();

      await createCreditNoteValidatorMiddleware(req, res, mockNext);

      expect(mockStatus).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should handle line item with string unit_price", async () => {
      const req = createMockRequest({
        reason: "Valid reason",
        line_items: [{ description: "Test", quantity: 1, unit_price: "50" }],
      });
      const res = createMockResponse();

      await createCreditNoteValidatorMiddleware(req, res, mockNext);

      expect(mockStatus).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should accept tax_rate at exactly 1 (100%)", async () => {
      const req = createMockRequest({
        reason: "Valid reason",
        line_items: [{ description: "Test", quantity: 1, unit_price: 50, tax_rate: 1 }],
      });
      const res = createMockResponse();

      await createCreditNoteValidatorMiddleware(req, res, mockNext);

      expect(mockNext).toHaveBeenCalled();
    });

    it("should handle large quantity values", async () => {
      const req = createMockRequest({
        reason: "Bulk refund",
        line_items: [{ description: "Multiple items", quantity: 1000, unit_price: 10 }],
      });
      const res = createMockResponse();

      await createCreditNoteValidatorMiddleware(req, res, mockNext);

      expect(mockNext).toHaveBeenCalled();
    });

    it("should handle decimal unit_price", async () => {
      const req = createMockRequest({
        reason: "Precise refund",
        line_items: [{ description: "Item with cents", quantity: 1, unit_price: 49.99 }],
      });
      const res = createMockResponse();

      await createCreditNoteValidatorMiddleware(req, res, mockNext);

      expect(mockNext).toHaveBeenCalled();
    });
  });
});
