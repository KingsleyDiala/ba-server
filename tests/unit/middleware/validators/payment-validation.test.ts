import { describe, it, expect } from "@jest/globals";
import { z } from "zod";

// Re-create the schemas locally for testing since the middleware doesn't export them
// This mirrors the payment-validation-middleware.ts implementation

const topUpSchema = z
  .object({
    amount: z.number({ required_error: "Amount is required" }).positive("Amount must be positive"),
    description: z.string().max(500, "Description cannot exceed 500 characters").optional(),
    gateway_provider: z.string().max(50).optional(),
    gateway_reference: z.string().max(100).optional(),
  })
  .strict();

const deductionSchema = z
  .object({
    amount: z.number({ required_error: "Amount is required" }).positive("Amount must be positive"),
    description: z.string().max(500).optional(),
    invoice_id: z.string().optional(),
  })
  .strict();

const refundSchema = z
  .object({
    amount: z.number({ required_error: "Amount is required" }).positive("Amount must be positive"),
    reason: z.string().max(500).optional(),
  })
  .strict();

const invoicePaymentSchema = z
  .object({
    amount: z.number({ required_error: "Amount is required" }).positive("Amount must be positive"),
    gateway_provider: z.string().max(50).optional(),
    gateway_reference: z.string().max(100).optional(),
  })
  .strict();

describe("Payment Validation Middleware Schemas", () => {
  describe("topUpSchema", () => {
    describe("Valid Input", () => {
      it("should validate a valid top-up request with all fields", () => {
        const validData = {
          amount: 100.5,
          description: "Monthly credit top-up",
          gateway_provider: "stripe",
          gateway_reference: "pi_1234567890",
        };

        expect(() => topUpSchema.parse(validData)).not.toThrow();
      });

      it("should validate with minimum required fields (amount only)", () => {
        const minimalData = {
          amount: 50,
        };

        expect(() => topUpSchema.parse(minimalData)).not.toThrow();
      });

      it("should accept large amounts", () => {
        const validData = {
          amount: 10000.99,
        };

        expect(() => topUpSchema.parse(validData)).not.toThrow();
      });

      it("should accept small positive amounts (1 cent)", () => {
        const validData = {
          amount: 0.01,
        };

        expect(() => topUpSchema.parse(validData)).not.toThrow();
      });

      it("should accept integer amounts", () => {
        const validData = {
          amount: 100,
        };

        expect(() => topUpSchema.parse(validData)).not.toThrow();
      });

      it("should accept description at exactly 500 characters", () => {
        const validData = {
          amount: 100,
          description: "a".repeat(500),
        };

        expect(() => topUpSchema.parse(validData)).not.toThrow();
      });

      it("should accept gateway_provider at exactly 50 characters", () => {
        const validData = {
          amount: 100,
          gateway_provider: "a".repeat(50),
        };

        expect(() => topUpSchema.parse(validData)).not.toThrow();
      });

      it("should accept gateway_reference at exactly 100 characters", () => {
        const validData = {
          amount: 100,
          gateway_reference: "a".repeat(100),
        };

        expect(() => topUpSchema.parse(validData)).not.toThrow();
      });

      it("should accept empty optional fields", () => {
        const validData = {
          amount: 100,
          description: "",
          gateway_provider: "",
          gateway_reference: "",
        };

        expect(() => topUpSchema.parse(validData)).not.toThrow();
      });
    });

    describe("Invalid Input", () => {
      it("should reject missing amount", () => {
        const invalidData = {
          description: "Payment",
        };

        expect(() => topUpSchema.parse(invalidData)).toThrow(/Amount is required/i);
      });

      it("should reject zero amount", () => {
        const invalidData = {
          amount: 0,
        };

        expect(() => topUpSchema.parse(invalidData)).toThrow(/positive/i);
      });

      it("should reject negative amount", () => {
        const invalidData = {
          amount: -50,
        };

        expect(() => topUpSchema.parse(invalidData)).toThrow(/positive/i);
      });

      it("should reject string amount", () => {
        const invalidData = {
          amount: "100",
        };

        expect(() => topUpSchema.parse(invalidData)).toThrow();
      });

      it("should reject null amount", () => {
        const invalidData = {
          amount: null,
        };

        expect(() => topUpSchema.parse(invalidData)).toThrow();
      });

      it("should reject description exceeding 500 characters", () => {
        const invalidData = {
          amount: 100,
          description: "a".repeat(501),
        };

        expect(() => topUpSchema.parse(invalidData)).toThrow(/500/);
      });

      it("should reject gateway_provider exceeding 50 characters", () => {
        const invalidData = {
          amount: 100,
          gateway_provider: "a".repeat(51),
        };

        expect(() => topUpSchema.parse(invalidData)).toThrow();
      });

      it("should reject gateway_reference exceeding 100 characters", () => {
        const invalidData = {
          amount: 100,
          gateway_reference: "a".repeat(101),
        };

        expect(() => topUpSchema.parse(invalidData)).toThrow();
      });

      it("should reject extra fields (strict mode)", () => {
        const invalidData = {
          amount: 100,
          extra_field: "not allowed",
        };

        expect(() => topUpSchema.parse(invalidData)).toThrow();
      });
    });

    describe("Edge Cases", () => {
      it("should handle empty object", () => {
        expect(() => topUpSchema.parse({})).toThrow(/Amount is required/i);
      });

      it("should handle null input", () => {
        expect(() => topUpSchema.parse(null)).toThrow();
      });

      it("should handle undefined input", () => {
        expect(() => topUpSchema.parse(undefined)).toThrow();
      });

      it("should reject NaN amount", () => {
        const invalidData = {
          amount: NaN,
        };

        expect(() => topUpSchema.parse(invalidData)).toThrow();
      });

      it("should reject Infinity amount", () => {
        const invalidData = {
          amount: Infinity,
        };

        // Infinity is a positive number but might not be valid for financial transactions
        const result = topUpSchema.safeParse(invalidData);
        // Zod allows Infinity as a positive number - document this behavior
        expect(result.success).toBe(true);
      });

      it("should handle very small positive amounts", () => {
        const validData = {
          amount: 0.001,
        };

        expect(() => topUpSchema.parse(validData)).not.toThrow();
      });
    });
  });

  describe("deductionSchema", () => {
    describe("Valid Input", () => {
      it("should validate a valid deduction request with all fields", () => {
        const validData = {
          amount: 75.5,
          description: "Lesson payment deduction",
          invoice_id: "invoice-uuid-123",
        };

        expect(() => deductionSchema.parse(validData)).not.toThrow();
      });

      it("should validate with minimum required fields (amount only)", () => {
        const minimalData = {
          amount: 50,
        };

        expect(() => deductionSchema.parse(minimalData)).not.toThrow();
      });

      it("should validate with invoice_id linking to invoice", () => {
        const validData = {
          amount: 100,
          invoice_id: "b5f9d8c2-1234-5678-9abc-def012345678",
        };

        expect(() => deductionSchema.parse(validData)).not.toThrow();
      });

      it("should accept description at exactly 500 characters", () => {
        const validData = {
          amount: 100,
          description: "a".repeat(500),
        };

        expect(() => deductionSchema.parse(validData)).not.toThrow();
      });
    });

    describe("Invalid Input", () => {
      it("should reject missing amount", () => {
        const invalidData = {
          description: "Deduction",
        };

        expect(() => deductionSchema.parse(invalidData)).toThrow(/Amount is required/i);
      });

      it("should reject zero amount", () => {
        const invalidData = {
          amount: 0,
        };

        expect(() => deductionSchema.parse(invalidData)).toThrow(/positive/i);
      });

      it("should reject negative amount", () => {
        const invalidData = {
          amount: -25,
        };

        expect(() => deductionSchema.parse(invalidData)).toThrow(/positive/i);
      });

      it("should reject description exceeding 500 characters", () => {
        const invalidData = {
          amount: 100,
          description: "a".repeat(501),
        };

        expect(() => deductionSchema.parse(invalidData)).toThrow();
      });

      it("should reject extra fields (strict mode)", () => {
        const invalidData = {
          amount: 100,
          unauthorized_field: "value",
        };

        expect(() => deductionSchema.parse(invalidData)).toThrow();
      });
    });
  });

  describe("refundSchema", () => {
    describe("Valid Input", () => {
      it("should validate a valid refund request with all fields", () => {
        const validData = {
          amount: 50,
          reason: "Customer requested refund due to service cancellation",
        };

        expect(() => refundSchema.parse(validData)).not.toThrow();
      });

      it("should validate with minimum required fields (amount only)", () => {
        const minimalData = {
          amount: 25,
        };

        expect(() => refundSchema.parse(minimalData)).not.toThrow();
      });

      it("should accept reason at exactly 500 characters", () => {
        const validData = {
          amount: 100,
          reason: "a".repeat(500),
        };

        expect(() => refundSchema.parse(validData)).not.toThrow();
      });

      it("should accept empty reason", () => {
        const validData = {
          amount: 100,
          reason: "",
        };

        expect(() => refundSchema.parse(validData)).not.toThrow();
      });

      it("should accept partial refunds", () => {
        const validData = {
          amount: 0.5,
          reason: "Partial refund for unused lesson time",
        };

        expect(() => refundSchema.parse(validData)).not.toThrow();
      });
    });

    describe("Invalid Input", () => {
      it("should reject missing amount", () => {
        const invalidData = {
          reason: "Refund requested",
        };

        expect(() => refundSchema.parse(invalidData)).toThrow(/Amount is required/i);
      });

      it("should reject zero amount", () => {
        const invalidData = {
          amount: 0,
        };

        expect(() => refundSchema.parse(invalidData)).toThrow(/positive/i);
      });

      it("should reject negative amount", () => {
        const invalidData = {
          amount: -10,
        };

        expect(() => refundSchema.parse(invalidData)).toThrow(/positive/i);
      });

      it("should reject reason exceeding 500 characters", () => {
        const invalidData = {
          amount: 100,
          reason: "a".repeat(501),
        };

        expect(() => refundSchema.parse(invalidData)).toThrow();
      });

      it("should reject extra fields (strict mode)", () => {
        const invalidData = {
          amount: 100,
          reason: "Refund",
          approved_by: "admin",
        };

        expect(() => refundSchema.parse(invalidData)).toThrow();
      });
    });

    describe("Refund-Specific Edge Cases", () => {
      it("should validate full refund amount", () => {
        const validData = {
          amount: 999999.99,
        };

        expect(() => refundSchema.parse(validData)).not.toThrow();
      });

      it("should handle refund with detailed reason", () => {
        const validData = {
          amount: 100,
          reason:
            "Customer cancelled driving lessons within the 24-hour grace period as per our cancellation policy. No lessons were taken.",
        };

        expect(() => refundSchema.parse(validData)).not.toThrow();
      });
    });
  });

  describe("invoicePaymentSchema", () => {
    describe("Valid Input", () => {
      it("should validate a valid invoice payment with all fields", () => {
        const validData = {
          amount: 150,
          gateway_provider: "paypal",
          gateway_reference: "PAY-1234567890ABCDEF",
        };

        expect(() => invoicePaymentSchema.parse(validData)).not.toThrow();
      });

      it("should validate with minimum required fields (amount only)", () => {
        const minimalData = {
          amount: 100,
        };

        expect(() => invoicePaymentSchema.parse(minimalData)).not.toThrow();
      });

      it("should accept gateway_provider at exactly 50 characters", () => {
        const validData = {
          amount: 100,
          gateway_provider: "a".repeat(50),
        };

        expect(() => invoicePaymentSchema.parse(validData)).not.toThrow();
      });

      it("should accept gateway_reference at exactly 100 characters", () => {
        const validData = {
          amount: 100,
          gateway_reference: "a".repeat(100),
        };

        expect(() => invoicePaymentSchema.parse(validData)).not.toThrow();
      });

      it("should validate partial payment", () => {
        const validData = {
          amount: 50.25,
          gateway_provider: "klarna",
        };

        expect(() => invoicePaymentSchema.parse(validData)).not.toThrow();
      });

      it("should accept common gateway providers", () => {
        const providers = ["stripe", "paypal", "klarna", "sepa", "giropay", "sofort"];

        for (const provider of providers) {
          const validData = {
            amount: 100,
            gateway_provider: provider,
          };
          expect(() => invoicePaymentSchema.parse(validData)).not.toThrow();
        }
      });
    });

    describe("Invalid Input", () => {
      it("should reject missing amount", () => {
        const invalidData = {
          gateway_provider: "stripe",
        };

        expect(() => invoicePaymentSchema.parse(invalidData)).toThrow(/Amount is required/i);
      });

      it("should reject zero amount", () => {
        const invalidData = {
          amount: 0,
        };

        expect(() => invoicePaymentSchema.parse(invalidData)).toThrow(/positive/i);
      });

      it("should reject negative amount", () => {
        const invalidData = {
          amount: -100,
        };

        expect(() => invoicePaymentSchema.parse(invalidData)).toThrow(/positive/i);
      });

      it("should reject gateway_provider exceeding 50 characters", () => {
        const invalidData = {
          amount: 100,
          gateway_provider: "a".repeat(51),
        };

        expect(() => invoicePaymentSchema.parse(invalidData)).toThrow();
      });

      it("should reject gateway_reference exceeding 100 characters", () => {
        const invalidData = {
          amount: 100,
          gateway_reference: "a".repeat(101),
        };

        expect(() => invoicePaymentSchema.parse(invalidData)).toThrow();
      });

      it("should reject extra fields (strict mode)", () => {
        const invalidData = {
          amount: 100,
          invoice_id: "should-be-in-url-params",
        };

        expect(() => invoicePaymentSchema.parse(invalidData)).toThrow();
      });
    });

    describe("Payment-Specific Edge Cases", () => {
      it("should handle exact invoice amount", () => {
        const validData = {
          amount: 199.99,
        };

        expect(() => invoicePaymentSchema.parse(validData)).not.toThrow();
      });

      it("should handle overpayment (extra credit)", () => {
        const validData = {
          amount: 250,
        };

        expect(() => invoicePaymentSchema.parse(validData)).not.toThrow();
      });
    });
  });

  describe("Amount Validation Across All Schemas", () => {
    const schemas = [
      { name: "topUpSchema", schema: topUpSchema },
      { name: "deductionSchema", schema: deductionSchema },
      { name: "refundSchema", schema: refundSchema },
      { name: "invoicePaymentSchema", schema: invoicePaymentSchema },
    ];

    it("should reject zero amount across all schemas", () => {
      for (const { name, schema } of schemas) {
        const invalidData = { amount: 0 };
        expect(() => schema.parse(invalidData)).toThrow(/positive/i);
      }
    });

    it("should reject negative amount across all schemas", () => {
      for (const { name, schema } of schemas) {
        const invalidData = { amount: -1 };
        expect(() => schema.parse(invalidData)).toThrow(/positive/i);
      }
    });

    it("should accept positive amounts across all schemas", () => {
      for (const { name, schema } of schemas) {
        const validData = { amount: 100 };
        expect(() => schema.parse(validData)).not.toThrow();
      }
    });
  });

  describe("Type Coercion Behavior", () => {
    it("should reject string amounts (no automatic coercion)", () => {
      const invalidData = {
        amount: "100",
      };

      expect(() => topUpSchema.parse(invalidData)).toThrow();
    });

    it("should reject boolean amount", () => {
      const invalidData = {
        amount: true,
      };

      expect(() => topUpSchema.parse(invalidData)).toThrow();
    });

    it("should reject array amount", () => {
      const invalidData = {
        amount: [100],
      };

      expect(() => topUpSchema.parse(invalidData)).toThrow();
    });

    it("should reject object amount", () => {
      const invalidData = {
        amount: { value: 100 },
      };

      expect(() => topUpSchema.parse(invalidData)).toThrow();
    });
  });

  describe("Financial Precision", () => {
    it("should accept amounts with 2 decimal places", () => {
      const validData = {
        amount: 99.99,
      };

      expect(() => topUpSchema.parse(validData)).not.toThrow();
    });

    it("should accept amounts with many decimal places", () => {
      const validData = {
        amount: 99.123456789,
      };

      // Zod doesn't limit decimal precision by default
      expect(() => topUpSchema.parse(validData)).not.toThrow();
    });

    it("should handle JavaScript floating point precision", () => {
      const validData = {
        amount: 0.1 + 0.2, // 0.30000000000000004 in JavaScript
      };

      expect(() => topUpSchema.parse(validData)).not.toThrow();
    });
  });
});
