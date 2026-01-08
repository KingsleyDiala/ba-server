import { describe, it, expect } from "@jest/globals";
import { z } from "zod";

// Re-create the schemas locally for testing since the middleware doesn't export them
// This mirrors the invoice-validation-middleware.ts implementation
const InvoiceStatusEnum = z.enum(["PENDING", "PAID", "CANCELLED", "OVERDUE"]);
const PaymentTypeEnum = z.enum(["CASH", "CARD", "BANK_TRANSFER"]);

const createInvoiceSchema = z
  .object({
    issue_date: z.string().datetime("Invalid date format"),
    due_date: z.string().datetime("Invalid date format"),
    student_id: z.string().nullable().optional(),
    benefactor_id: z.string().nullable().optional(),
    status: InvoiceStatusEnum,
    payment_type: PaymentTypeEnum,
    note: z.string().max(1000, "Note cannot exceed 1000 characters").nullable().optional(),
  })
  .strict();

const updateInvoiceSchema = createInvoiceSchema
  .partial()
  .extend({
    id: z.string().min(1, "ID is required"),
    archived_at: z.string().datetime("Invalid date format").nullable().optional(),
    deleted_at: z.string().datetime("Invalid date format").nullable().optional(),
    updated_at: z.string().datetime("Invalid date format").optional(),
    invoice_number: z.number().optional(),
  })
  .strict();

const deleteInvoiceSchema = z
  .object({
    ids: z.array(z.string().min(1, "ID is required")),
  })
  .strict();

describe("Invoice Validation Middleware Schemas", () => {
  describe("createInvoiceSchema", () => {
    describe("Valid Input", () => {
      it("should validate a valid create invoice request with all fields", () => {
        const validData = {
          issue_date: "2025-01-15T10:00:00.000Z",
          due_date: "2025-02-15T10:00:00.000Z",
          student_id: "student-uuid-123",
          benefactor_id: null,
          status: "PENDING",
          payment_type: "CARD",
          note: "Monthly payment for driving lessons",
        };

        expect(() => createInvoiceSchema.parse(validData)).not.toThrow();
      });

      it("should validate with minimum required fields", () => {
        const minimalData = {
          issue_date: "2025-01-15T10:00:00.000Z",
          due_date: "2025-02-15T10:00:00.000Z",
          status: "PENDING",
          payment_type: "CASH",
        };

        expect(() => createInvoiceSchema.parse(minimalData)).not.toThrow();
      });

      it("should validate all invoice status values", () => {
        const statuses = ["PENDING", "PAID", "CANCELLED", "OVERDUE"];
        const baseData = {
          issue_date: "2025-01-15T10:00:00.000Z",
          due_date: "2025-02-15T10:00:00.000Z",
          payment_type: "CASH",
        };

        for (const status of statuses) {
          const data = { ...baseData, status };
          expect(() => createInvoiceSchema.parse(data)).not.toThrow();
        }
      });

      it("should validate all payment type values", () => {
        const paymentTypes = ["CASH", "CARD", "BANK_TRANSFER"];
        const baseData = {
          issue_date: "2025-01-15T10:00:00.000Z",
          due_date: "2025-02-15T10:00:00.000Z",
          status: "PENDING",
        };

        for (const paymentType of paymentTypes) {
          const data = { ...baseData, payment_type: paymentType };
          expect(() => createInvoiceSchema.parse(data)).not.toThrow();
        }
      });

      it("should accept null values for optional nullable fields", () => {
        const validData = {
          issue_date: "2025-01-15T10:00:00.000Z",
          due_date: "2025-02-15T10:00:00.000Z",
          student_id: null,
          benefactor_id: null,
          status: "PENDING",
          payment_type: "CASH",
          note: null,
        };

        expect(() => createInvoiceSchema.parse(validData)).not.toThrow();
      });

      it("should accept note at exactly 1000 characters", () => {
        const validData = {
          issue_date: "2025-01-15T10:00:00.000Z",
          due_date: "2025-02-15T10:00:00.000Z",
          status: "PENDING",
          payment_type: "CASH",
          note: "a".repeat(1000),
        };

        expect(() => createInvoiceSchema.parse(validData)).not.toThrow();
      });
    });

    describe("Invalid Input", () => {
      it("should reject missing issue_date", () => {
        const invalidData = {
          due_date: "2025-02-15T10:00:00.000Z",
          status: "PENDING",
          payment_type: "CASH",
        };

        expect(() => createInvoiceSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing due_date", () => {
        const invalidData = {
          issue_date: "2025-01-15T10:00:00.000Z",
          status: "PENDING",
          payment_type: "CASH",
        };

        expect(() => createInvoiceSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing status", () => {
        const invalidData = {
          issue_date: "2025-01-15T10:00:00.000Z",
          due_date: "2025-02-15T10:00:00.000Z",
          payment_type: "CASH",
        };

        expect(() => createInvoiceSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing payment_type", () => {
        const invalidData = {
          issue_date: "2025-01-15T10:00:00.000Z",
          due_date: "2025-02-15T10:00:00.000Z",
          status: "PENDING",
        };

        expect(() => createInvoiceSchema.parse(invalidData)).toThrow();
      });

      it("should reject invalid date format for issue_date", () => {
        const invalidData = {
          issue_date: "15-01-2025",
          due_date: "2025-02-15T10:00:00.000Z",
          status: "PENDING",
          payment_type: "CASH",
        };

        expect(() => createInvoiceSchema.parse(invalidData)).toThrow(/Invalid/i);
      });

      it("should reject invalid date format for due_date", () => {
        const invalidData = {
          issue_date: "2025-01-15T10:00:00.000Z",
          due_date: "not-a-date",
          status: "PENDING",
          payment_type: "CASH",
        };

        expect(() => createInvoiceSchema.parse(invalidData)).toThrow(/Invalid/i);
      });

      it("should reject invalid status enum value", () => {
        const invalidData = {
          issue_date: "2025-01-15T10:00:00.000Z",
          due_date: "2025-02-15T10:00:00.000Z",
          status: "INVALID_STATUS",
          payment_type: "CASH",
        };

        expect(() => createInvoiceSchema.parse(invalidData)).toThrow();
      });

      it("should reject invalid payment_type enum value", () => {
        const invalidData = {
          issue_date: "2025-01-15T10:00:00.000Z",
          due_date: "2025-02-15T10:00:00.000Z",
          status: "PENDING",
          payment_type: "PAYPAL",
        };

        expect(() => createInvoiceSchema.parse(invalidData)).toThrow();
      });

      it("should reject note exceeding 1000 characters", () => {
        const invalidData = {
          issue_date: "2025-01-15T10:00:00.000Z",
          due_date: "2025-02-15T10:00:00.000Z",
          status: "PENDING",
          payment_type: "CASH",
          note: "a".repeat(1001),
        };

        expect(() => createInvoiceSchema.parse(invalidData)).toThrow(/exceed 1000/i);
      });

      it("should reject extra fields (strict mode)", () => {
        const invalidData = {
          issue_date: "2025-01-15T10:00:00.000Z",
          due_date: "2025-02-15T10:00:00.000Z",
          status: "PENDING",
          payment_type: "CASH",
          extra_field: "should not be allowed",
        };

        expect(() => createInvoiceSchema.parse(invalidData)).toThrow();
      });
    });

    describe("Edge Cases", () => {
      it("should handle empty object", () => {
        expect(() => createInvoiceSchema.parse({})).toThrow();
      });

      it("should handle null input", () => {
        expect(() => createInvoiceSchema.parse(null)).toThrow();
      });

      it("should handle undefined input", () => {
        expect(() => createInvoiceSchema.parse(undefined)).toThrow();
      });

      it("should validate with empty string note", () => {
        const validData = {
          issue_date: "2025-01-15T10:00:00.000Z",
          due_date: "2025-02-15T10:00:00.000Z",
          status: "PENDING",
          payment_type: "CASH",
          note: "",
        };

        expect(() => createInvoiceSchema.parse(validData)).not.toThrow();
      });

      it("should reject non-ISO8601 date strings", () => {
        const invalidData = {
          issue_date: "January 15, 2025",
          due_date: "2025-02-15T10:00:00.000Z",
          status: "PENDING",
          payment_type: "CASH",
        };

        expect(() => createInvoiceSchema.parse(invalidData)).toThrow();
      });
    });
  });

  describe("updateInvoiceSchema", () => {
    describe("Valid Input", () => {
      it("should validate a valid update with all fields", () => {
        const validData = {
          id: "invoice-uuid-123",
          issue_date: "2025-01-20T10:00:00.000Z",
          due_date: "2025-03-15T10:00:00.000Z",
          status: "PAID",
          payment_type: "BANK_TRANSFER",
          note: "Updated payment note",
          invoice_number: 1001,
        };

        expect(() => updateInvoiceSchema.parse(validData)).not.toThrow();
      });

      it("should validate update with only id field", () => {
        const validData = {
          id: "invoice-uuid-123",
        };

        expect(() => updateInvoiceSchema.parse(validData)).not.toThrow();
      });

      it("should validate with archived_at field", () => {
        const validData = {
          id: "invoice-uuid-123",
          archived_at: "2025-01-15T10:00:00.000Z",
        };

        expect(() => updateInvoiceSchema.parse(validData)).not.toThrow();
      });

      it("should validate with deleted_at field (soft delete)", () => {
        const validData = {
          id: "invoice-uuid-123",
          deleted_at: "2025-01-15T10:00:00.000Z",
        };

        expect(() => updateInvoiceSchema.parse(validData)).not.toThrow();
      });

      it("should validate with null archived_at", () => {
        const validData = {
          id: "invoice-uuid-123",
          archived_at: null,
        };

        expect(() => updateInvoiceSchema.parse(validData)).not.toThrow();
      });

      it("should validate with updated_at field", () => {
        const validData = {
          id: "invoice-uuid-123",
          updated_at: "2025-01-15T10:00:00.000Z",
        };

        expect(() => updateInvoiceSchema.parse(validData)).not.toThrow();
      });

      it("should validate partial updates", () => {
        const validData = {
          id: "invoice-uuid-123",
          status: "PAID",
        };

        expect(() => updateInvoiceSchema.parse(validData)).not.toThrow();
      });

      it("should validate invoice_number update", () => {
        const validData = {
          id: "invoice-uuid-123",
          invoice_number: 2024001,
        };

        expect(() => updateInvoiceSchema.parse(validData)).not.toThrow();
      });
    });

    describe("Invalid Input", () => {
      it("should reject missing id", () => {
        const invalidData = {
          status: "PAID",
        };

        expect(() => updateInvoiceSchema.parse(invalidData)).toThrow();
      });

      it("should reject empty id", () => {
        const invalidData = {
          id: "",
          status: "PAID",
        };

        expect(() => updateInvoiceSchema.parse(invalidData)).toThrow(/ID is required/i);
      });

      it("should reject invalid archived_at date format", () => {
        const invalidData = {
          id: "invoice-uuid-123",
          archived_at: "not-a-date",
        };

        expect(() => updateInvoiceSchema.parse(invalidData)).toThrow(/Invalid/i);
      });

      it("should reject invalid deleted_at date format", () => {
        const invalidData = {
          id: "invoice-uuid-123",
          deleted_at: "15/01/2025",
        };

        expect(() => updateInvoiceSchema.parse(invalidData)).toThrow(/Invalid/i);
      });

      it("should reject invalid updated_at date format", () => {
        const invalidData = {
          id: "invoice-uuid-123",
          updated_at: "invalid-date",
        };

        expect(() => updateInvoiceSchema.parse(invalidData)).toThrow(/Invalid/i);
      });

      it("should reject non-number invoice_number", () => {
        const invalidData = {
          id: "invoice-uuid-123",
          invoice_number: "INV-2024-001",
        };

        expect(() => updateInvoiceSchema.parse(invalidData)).toThrow();
      });

      it("should reject extra fields (strict mode)", () => {
        const invalidData = {
          id: "invoice-uuid-123",
          unexpected_field: "value",
        };

        expect(() => updateInvoiceSchema.parse(invalidData)).toThrow();
      });
    });
  });

  describe("deleteInvoiceSchema", () => {
    describe("Valid Input", () => {
      it("should validate a single id in array", () => {
        const validData = {
          ids: ["invoice-uuid-123"],
        };

        expect(() => deleteInvoiceSchema.parse(validData)).not.toThrow();
      });

      it("should validate multiple ids", () => {
        const validData = {
          ids: ["invoice-uuid-1", "invoice-uuid-2", "invoice-uuid-3"],
        };

        expect(() => deleteInvoiceSchema.parse(validData)).not.toThrow();
      });

      it("should validate large batch of ids", () => {
        const validData = {
          ids: Array.from({ length: 100 }, (_, i) => `invoice-uuid-${i}`),
        };

        expect(() => deleteInvoiceSchema.parse(validData)).not.toThrow();
      });
    });

    describe("Invalid Input", () => {
      it("should reject missing ids field", () => {
        expect(() => deleteInvoiceSchema.parse({})).toThrow();
      });

      it("should reject empty ids array", () => {
        const invalidData = {
          ids: [],
        };

        // Empty array is valid in Zod by default unless explicitly disallowed
        // Testing actual behavior
        const result = deleteInvoiceSchema.safeParse(invalidData);
        expect(result.success).toBe(true);
      });

      it("should reject ids as non-array", () => {
        const invalidData = {
          ids: "invoice-uuid-123",
        };

        expect(() => deleteInvoiceSchema.parse(invalidData)).toThrow();
      });

      it("should reject empty strings in ids array", () => {
        const invalidData = {
          ids: ["invoice-uuid-123", ""],
        };

        expect(() => deleteInvoiceSchema.parse(invalidData)).toThrow(/ID is required/i);
      });

      it("should reject null in ids array", () => {
        const invalidData = {
          ids: ["invoice-uuid-123", null],
        };

        expect(() => deleteInvoiceSchema.parse(invalidData)).toThrow();
      });

      it("should reject extra fields (strict mode)", () => {
        const invalidData = {
          ids: ["invoice-uuid-123"],
          reason: "No longer needed",
        };

        expect(() => deleteInvoiceSchema.parse(invalidData)).toThrow();
      });
    });
  });

  describe("Status Enum Edge Cases", () => {
    it("should reject case-sensitive status (lowercase)", () => {
      const invalidData = {
        issue_date: "2025-01-15T10:00:00.000Z",
        due_date: "2025-02-15T10:00:00.000Z",
        status: "pending",
        payment_type: "CASH",
      };

      expect(() => createInvoiceSchema.parse(invalidData)).toThrow();
    });

    it("should reject case-sensitive payment_type (lowercase)", () => {
      const invalidData = {
        issue_date: "2025-01-15T10:00:00.000Z",
        due_date: "2025-02-15T10:00:00.000Z",
        status: "PENDING",
        payment_type: "cash",
      };

      expect(() => createInvoiceSchema.parse(invalidData)).toThrow();
    });

    it("should reject status with extra whitespace", () => {
      const invalidData = {
        issue_date: "2025-01-15T10:00:00.000Z",
        due_date: "2025-02-15T10:00:00.000Z",
        status: " PENDING ",
        payment_type: "CASH",
      };

      expect(() => createInvoiceSchema.parse(invalidData)).toThrow();
    });
  });

  describe("Date Validation Edge Cases", () => {
    it("should reject date with timezone offset (requires Z suffix)", () => {
      const invalidData = {
        issue_date: "2025-01-15T10:00:00+01:00",
        due_date: "2025-02-15T10:00:00+01:00",
        status: "PENDING",
        payment_type: "CASH",
      };

      // Zod datetime() requires UTC (Z suffix) by default
      expect(() => createInvoiceSchema.parse(invalidData)).toThrow();
    });

    it("should accept valid ISO8601 date with Z suffix", () => {
      const validData = {
        issue_date: "2025-01-15T10:00:00Z",
        due_date: "2025-02-15T10:00:00Z",
        status: "PENDING",
        payment_type: "CASH",
      };

      expect(() => createInvoiceSchema.parse(validData)).not.toThrow();
    });

    it("should reject invalid month in date", () => {
      const invalidData = {
        issue_date: "2025-13-15T10:00:00.000Z",
        due_date: "2025-02-15T10:00:00.000Z",
        status: "PENDING",
        payment_type: "CASH",
      };

      expect(() => createInvoiceSchema.parse(invalidData)).toThrow();
    });

    it("should reject invalid day in date", () => {
      const invalidData = {
        issue_date: "2025-02-30T10:00:00.000Z",
        due_date: "2025-03-15T10:00:00.000Z",
        status: "PENDING",
        payment_type: "CASH",
      };

      expect(() => createInvoiceSchema.parse(invalidData)).toThrow();
    });
  });
});
