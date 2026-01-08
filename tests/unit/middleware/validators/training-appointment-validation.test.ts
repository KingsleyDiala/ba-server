import { describe, it, expect } from "@jest/globals";
import { z } from "zod";

// Re-create the schemas locally for testing since the middleware doesn't export them
// This mirrors the trainingAppointmentMiddleware.ts implementation

// TrainingAppointmentStatus enum from Prisma
const TrainingAppointmentStatus = {
  PENDING: "PENDING",
  SCHEDULED: "SCHEDULED",
  IN_PROGRESS: "IN_PROGRESS",
  COMPLETED: "COMPLETED",
  CANCELLED: "CANCELLED",
  NO_SHOW: "NO_SHOW",
} as const;

type TrainingAppointmentStatusType =
  (typeof TrainingAppointmentStatus)[keyof typeof TrainingAppointmentStatus];

const TrainingAppointmentStatusEnum = z.enum([
  "PENDING",
  "SCHEDULED",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
]);

const createTrainingAppointmentSchema = z.object({
  product_id: z.string({ required_error: "Product ID is required" }),
  start: z.string().refine(val => !isNaN(Date.parse(val)), {
    message: "Invalid date format",
  }),
  class: z.string({ required_error: "Class ID is required" }),
  student: z.string({ required_error: "Student ID is required" }),
  units: z.number({ required_error: "Units are required" }),
  status: TrainingAppointmentStatusEnum.optional(),
  price: z
    .string()
    .optional()
    .refine(val => !val || !isNaN(Number(val)), {
      message: "Price must be numeric",
    }),
  test_info: z.string().optional(),
  instructor: z.string().optional(),
  vehicle: z.string().optional(),
  notes: z.string().optional(),
  payments: z.array(z.string()).optional(),
  email_invoice: z.boolean().optional(),
});

const updateTrainingAppointmentSchema = createTrainingAppointmentSchema
  .partial()
  .extend({
    end: z
      .string()
      .optional()
      .refine(val => !val || !isNaN(Date.parse(val)), {
        message: "Invalid date format",
      }),
    minutes: z.string().optional(),
    refund_customer: z.boolean().optional(),
    deleted_at: z
      .string()
      .optional()
      .refine(val => !val || !isNaN(Date.parse(val)), {
        message: "Invalid date format",
      }),
    archived_at: z
      .string()
      .optional()
      .refine(val => !val || !isNaN(Date.parse(val)), {
        message: "Invalid date format",
      }),
    signature: z.any().optional(),
    vehicle_mileage: z.string().optional(),
    instructor_notes: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.status === TrainingAppointmentStatus.COMPLETED) {
      if (!data.signature) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Signature is required when completing appointment",
          path: ["signature"],
        });
      } else if (data.signature.mimetype !== "image/png") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Signature must be PNG format",
          path: ["signature"],
        });
      }
      if (!data.vehicle_mileage) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Vehicle mileage is required when completing appointment",
          path: ["vehicle_mileage"],
        });
      }
    }
  });

describe("Training Appointment Validation Middleware Schemas", () => {
  describe("createTrainingAppointmentSchema", () => {
    describe("Valid Input", () => {
      it("should validate a valid create training appointment request with all fields", () => {
        const validData = {
          product_id: "product-uuid-123",
          start: "2025-01-15T10:00:00.000Z",
          class: "class-uuid-456",
          student: "student-uuid-789",
          units: 2,
          status: "SCHEDULED",
          price: "75.50",
          test_info: "Practical driving test preparation",
          instructor: "instructor-uuid-abc",
          vehicle: "vehicle-uuid-def",
          notes: "Student needs extra practice on parallel parking",
          payments: ["payment-1", "payment-2"],
          email_invoice: true,
        };

        expect(() => createTrainingAppointmentSchema.parse(validData)).not.toThrow();
      });

      it("should validate with minimum required fields", () => {
        const minimalData = {
          product_id: "product-uuid-123",
          start: "2025-01-15T10:00:00.000Z",
          class: "class-uuid-456",
          student: "student-uuid-789",
          units: 1,
        };

        expect(() => createTrainingAppointmentSchema.parse(minimalData)).not.toThrow();
      });

      it("should validate all appointment status values", () => {
        const statuses = ["PENDING", "SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED", "NO_SHOW"];
        const baseData = {
          product_id: "product-uuid-123",
          start: "2025-01-15T10:00:00.000Z",
          class: "class-uuid-456",
          student: "student-uuid-789",
          units: 1,
        };

        for (const status of statuses) {
          const data = { ...baseData, status };
          expect(() => createTrainingAppointmentSchema.parse(data)).not.toThrow();
        }
      });

      it("should accept valid ISO date format for start", () => {
        const validDates = [
          "2025-01-15T10:00:00.000Z",
          "2025-01-15T10:00:00Z",
          "2025-01-15T10:00:00",
          "2025-01-15",
        ];

        for (const startDate of validDates) {
          const validData = {
            product_id: "product-uuid-123",
            start: startDate,
            class: "class-uuid-456",
            student: "student-uuid-789",
            units: 1,
          };
          expect(() => createTrainingAppointmentSchema.parse(validData)).not.toThrow();
        }
      });

      it("should accept numeric price as string", () => {
        const validData = {
          product_id: "product-uuid-123",
          start: "2025-01-15T10:00:00.000Z",
          class: "class-uuid-456",
          student: "student-uuid-789",
          units: 1,
          price: "99.99",
        };

        expect(() => createTrainingAppointmentSchema.parse(validData)).not.toThrow();
      });

      it("should accept integer price as string", () => {
        const validData = {
          product_id: "product-uuid-123",
          start: "2025-01-15T10:00:00.000Z",
          class: "class-uuid-456",
          student: "student-uuid-789",
          units: 1,
          price: "100",
        };

        expect(() => createTrainingAppointmentSchema.parse(validData)).not.toThrow();
      });

      it("should accept empty payments array", () => {
        const validData = {
          product_id: "product-uuid-123",
          start: "2025-01-15T10:00:00.000Z",
          class: "class-uuid-456",
          student: "student-uuid-789",
          units: 1,
          payments: [],
        };

        expect(() => createTrainingAppointmentSchema.parse(validData)).not.toThrow();
      });

      it("should accept email_invoice as true", () => {
        const validData = {
          product_id: "product-uuid-123",
          start: "2025-01-15T10:00:00.000Z",
          class: "class-uuid-456",
          student: "student-uuid-789",
          units: 1,
          email_invoice: true,
        };

        expect(() => createTrainingAppointmentSchema.parse(validData)).not.toThrow();
      });

      it("should accept email_invoice as false", () => {
        const validData = {
          product_id: "product-uuid-123",
          start: "2025-01-15T10:00:00.000Z",
          class: "class-uuid-456",
          student: "student-uuid-789",
          units: 1,
          email_invoice: false,
        };

        expect(() => createTrainingAppointmentSchema.parse(validData)).not.toThrow();
      });

      it("should accept multiple units", () => {
        const validData = {
          product_id: "product-uuid-123",
          start: "2025-01-15T10:00:00.000Z",
          class: "class-uuid-456",
          student: "student-uuid-789",
          units: 10,
        };

        expect(() => createTrainingAppointmentSchema.parse(validData)).not.toThrow();
      });
    });

    describe("Invalid Input", () => {
      it("should reject missing product_id", () => {
        const invalidData = {
          start: "2025-01-15T10:00:00.000Z",
          class: "class-uuid-456",
          student: "student-uuid-789",
          units: 1,
        };

        expect(() => createTrainingAppointmentSchema.parse(invalidData)).toThrow(
          /Product ID is required/i
        );
      });

      it("should reject missing start date", () => {
        const invalidData = {
          product_id: "product-uuid-123",
          class: "class-uuid-456",
          student: "student-uuid-789",
          units: 1,
        };

        expect(() => createTrainingAppointmentSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing class", () => {
        const invalidData = {
          product_id: "product-uuid-123",
          start: "2025-01-15T10:00:00.000Z",
          student: "student-uuid-789",
          units: 1,
        };

        expect(() => createTrainingAppointmentSchema.parse(invalidData)).toThrow(
          /Class ID is required/i
        );
      });

      it("should reject missing student", () => {
        const invalidData = {
          product_id: "product-uuid-123",
          start: "2025-01-15T10:00:00.000Z",
          class: "class-uuid-456",
          units: 1,
        };

        expect(() => createTrainingAppointmentSchema.parse(invalidData)).toThrow(
          /Student ID is required/i
        );
      });

      it("should reject missing units", () => {
        const invalidData = {
          product_id: "product-uuid-123",
          start: "2025-01-15T10:00:00.000Z",
          class: "class-uuid-456",
          student: "student-uuid-789",
        };

        expect(() => createTrainingAppointmentSchema.parse(invalidData)).toThrow(
          /Units are required/i
        );
      });

      it("should reject invalid date format for start", () => {
        const invalidData = {
          product_id: "product-uuid-123",
          start: "not-a-date",
          class: "class-uuid-456",
          student: "student-uuid-789",
          units: 1,
        };

        expect(() => createTrainingAppointmentSchema.parse(invalidData)).toThrow(/Invalid date/i);
      });

      it("should reject invalid status enum", () => {
        const invalidData = {
          product_id: "product-uuid-123",
          start: "2025-01-15T10:00:00.000Z",
          class: "class-uuid-456",
          student: "student-uuid-789",
          units: 1,
          status: "INVALID_STATUS",
        };

        expect(() => createTrainingAppointmentSchema.parse(invalidData)).toThrow();
      });

      it("should reject non-numeric price string", () => {
        const invalidData = {
          product_id: "product-uuid-123",
          start: "2025-01-15T10:00:00.000Z",
          class: "class-uuid-456",
          student: "student-uuid-789",
          units: 1,
          price: "seventy-five",
        };

        expect(() => createTrainingAppointmentSchema.parse(invalidData)).toThrow(/numeric/i);
      });

      it("should reject units as string", () => {
        const invalidData = {
          product_id: "product-uuid-123",
          start: "2025-01-15T10:00:00.000Z",
          class: "class-uuid-456",
          student: "student-uuid-789",
          units: "1",
        };

        expect(() => createTrainingAppointmentSchema.parse(invalidData)).toThrow();
      });

      it("should reject non-array payments", () => {
        const invalidData = {
          product_id: "product-uuid-123",
          start: "2025-01-15T10:00:00.000Z",
          class: "class-uuid-456",
          student: "student-uuid-789",
          units: 1,
          payments: "payment-1",
        };

        expect(() => createTrainingAppointmentSchema.parse(invalidData)).toThrow();
      });

      it("should reject non-boolean email_invoice", () => {
        const invalidData = {
          product_id: "product-uuid-123",
          start: "2025-01-15T10:00:00.000Z",
          class: "class-uuid-456",
          student: "student-uuid-789",
          units: 1,
          email_invoice: "true",
        };

        expect(() => createTrainingAppointmentSchema.parse(invalidData)).toThrow();
      });
    });

    describe("Edge Cases", () => {
      it("should handle empty object", () => {
        expect(() => createTrainingAppointmentSchema.parse({})).toThrow();
      });

      it("should handle null input", () => {
        expect(() => createTrainingAppointmentSchema.parse(null)).toThrow();
      });

      it("should handle undefined input", () => {
        expect(() => createTrainingAppointmentSchema.parse(undefined)).toThrow();
      });

      it("should accept zero units (though business logic may reject)", () => {
        const validData = {
          product_id: "product-uuid-123",
          start: "2025-01-15T10:00:00.000Z",
          class: "class-uuid-456",
          student: "student-uuid-789",
          units: 0,
        };

        // Schema doesn't have minimum constraint - would pass validation
        expect(() => createTrainingAppointmentSchema.parse(validData)).not.toThrow();
      });

      it("should accept negative units (though business logic may reject)", () => {
        const validData = {
          product_id: "product-uuid-123",
          start: "2025-01-15T10:00:00.000Z",
          class: "class-uuid-456",
          student: "student-uuid-789",
          units: -1,
        };

        // Schema doesn't have minimum constraint - would pass validation
        expect(() => createTrainingAppointmentSchema.parse(validData)).not.toThrow();
      });

      it("should accept empty price string", () => {
        const validData = {
          product_id: "product-uuid-123",
          start: "2025-01-15T10:00:00.000Z",
          class: "class-uuid-456",
          student: "student-uuid-789",
          units: 1,
          price: "",
        };

        // Empty string is falsy, so refine passes (val => !val || ...)
        expect(() => createTrainingAppointmentSchema.parse(validData)).not.toThrow();
      });
    });
  });

  describe("updateTrainingAppointmentSchema", () => {
    describe("Valid Input", () => {
      it("should validate a valid update with all fields", () => {
        const validData = {
          product_id: "product-uuid-123",
          start: "2025-01-15T10:00:00.000Z",
          end: "2025-01-15T12:00:00.000Z",
          class: "class-uuid-456",
          student: "student-uuid-789",
          units: 2,
          status: "SCHEDULED",
          price: "75.50",
          minutes: "90",
          instructor_notes: "Good progress today",
        };

        expect(() => updateTrainingAppointmentSchema.parse(validData)).not.toThrow();
      });

      it("should validate empty update (all fields optional)", () => {
        const validData = {};

        expect(() => updateTrainingAppointmentSchema.parse(validData)).not.toThrow();
      });

      it("should validate partial update with only status", () => {
        const validData = {
          status: "IN_PROGRESS",
        };

        expect(() => updateTrainingAppointmentSchema.parse(validData)).not.toThrow();
      });

      it("should validate update with end date", () => {
        const validData = {
          end: "2025-01-15T12:00:00.000Z",
        };

        expect(() => updateTrainingAppointmentSchema.parse(validData)).not.toThrow();
      });

      it("should validate soft delete with deleted_at", () => {
        const validData = {
          deleted_at: "2025-01-15T10:00:00.000Z",
        };

        expect(() => updateTrainingAppointmentSchema.parse(validData)).not.toThrow();
      });

      it("should validate archive with archived_at", () => {
        const validData = {
          archived_at: "2025-01-15T10:00:00.000Z",
        };

        expect(() => updateTrainingAppointmentSchema.parse(validData)).not.toThrow();
      });

      it("should validate with refund_customer flag", () => {
        const validData = {
          status: "CANCELLED",
          refund_customer: true,
        };

        expect(() => updateTrainingAppointmentSchema.parse(validData)).not.toThrow();
      });

      it("should validate with vehicle_mileage", () => {
        const validData = {
          vehicle_mileage: "12345",
        };

        expect(() => updateTrainingAppointmentSchema.parse(validData)).not.toThrow();
      });

      it("should validate with instructor_notes", () => {
        const validData = {
          instructor_notes: "Student showed improvement in reversing maneuvers",
        };

        expect(() => updateTrainingAppointmentSchema.parse(validData)).not.toThrow();
      });

      it("should validate with minutes field", () => {
        const validData = {
          minutes: "45",
        };

        expect(() => updateTrainingAppointmentSchema.parse(validData)).not.toThrow();
      });
    });

    describe("Invalid Input", () => {
      it("should reject invalid end date format", () => {
        const invalidData = {
          end: "not-a-date",
        };

        expect(() => updateTrainingAppointmentSchema.parse(invalidData)).toThrow(/Invalid date/i);
      });

      it("should reject invalid deleted_at date format", () => {
        const invalidData = {
          deleted_at: "15/01/2025",
        };

        expect(() => updateTrainingAppointmentSchema.parse(invalidData)).toThrow(/Invalid date/i);
      });

      it("should reject invalid archived_at date format", () => {
        const invalidData = {
          archived_at: "not-a-date-at-all-xyz",
        };

        expect(() => updateTrainingAppointmentSchema.parse(invalidData)).toThrow(/Invalid date/i);
      });

      it("should reject non-boolean refund_customer", () => {
        const invalidData = {
          refund_customer: "yes",
        };

        expect(() => updateTrainingAppointmentSchema.parse(invalidData)).toThrow();
      });
    });

    describe("Completion Validation (superRefine)", () => {
      it("should reject COMPLETED status without signature", () => {
        const invalidData = {
          status: "COMPLETED",
          vehicle_mileage: "12345",
        };

        expect(() => updateTrainingAppointmentSchema.parse(invalidData)).toThrow(
          /Signature is required/i
        );
      });

      it("should reject COMPLETED status without vehicle_mileage", () => {
        const invalidData = {
          status: "COMPLETED",
          signature: { mimetype: "image/png", data: "base64data" },
        };

        expect(() => updateTrainingAppointmentSchema.parse(invalidData)).toThrow(
          /Vehicle mileage is required/i
        );
      });

      it("should reject COMPLETED status with wrong signature mimetype", () => {
        const invalidData = {
          status: "COMPLETED",
          signature: { mimetype: "image/jpeg", data: "base64data" },
          vehicle_mileage: "12345",
        };

        expect(() => updateTrainingAppointmentSchema.parse(invalidData)).toThrow(/PNG format/i);
      });

      it("should accept COMPLETED status with valid signature and mileage", () => {
        const validData = {
          status: "COMPLETED",
          signature: { mimetype: "image/png", data: "base64data" },
          vehicle_mileage: "12345",
        };

        expect(() => updateTrainingAppointmentSchema.parse(validData)).not.toThrow();
      });

      it("should not require signature for non-COMPLETED statuses", () => {
        const statuses = ["PENDING", "SCHEDULED", "IN_PROGRESS", "CANCELLED", "NO_SHOW"];

        for (const status of statuses) {
          const validData = { status };
          expect(() => updateTrainingAppointmentSchema.parse(validData)).not.toThrow();
        }
      });
    });
  });

  describe("Status Enum Edge Cases", () => {
    it("should reject lowercase status", () => {
      const invalidData = {
        product_id: "product-uuid-123",
        start: "2025-01-15T10:00:00.000Z",
        class: "class-uuid-456",
        student: "student-uuid-789",
        units: 1,
        status: "scheduled",
      };

      expect(() => createTrainingAppointmentSchema.parse(invalidData)).toThrow();
    });

    it("should reject status with spaces", () => {
      const invalidData = {
        product_id: "product-uuid-123",
        start: "2025-01-15T10:00:00.000Z",
        class: "class-uuid-456",
        student: "student-uuid-789",
        units: 1,
        status: "IN PROGRESS",
      };

      expect(() => createTrainingAppointmentSchema.parse(invalidData)).toThrow();
    });
  });

  describe("Date Format Edge Cases", () => {
    it("should accept date without time", () => {
      const validData = {
        product_id: "product-uuid-123",
        start: "2025-01-15",
        class: "class-uuid-456",
        student: "student-uuid-789",
        units: 1,
      };

      expect(() => createTrainingAppointmentSchema.parse(validData)).not.toThrow();
    });

    it("should reject invalid date string", () => {
      const invalidData = {
        product_id: "product-uuid-123",
        start: "2025-13-45", // Invalid month and day
        class: "class-uuid-456",
        student: "student-uuid-789",
        units: 1,
      };

      expect(() => createTrainingAppointmentSchema.parse(invalidData)).toThrow(/Invalid date/i);
    });

    it("should reject empty date string", () => {
      const invalidData = {
        product_id: "product-uuid-123",
        start: "",
        class: "class-uuid-456",
        student: "student-uuid-789",
        units: 1,
      };

      expect(() => createTrainingAppointmentSchema.parse(invalidData)).toThrow(/Invalid date/i);
    });
  });

  describe("Scheduling-Specific Scenarios", () => {
    it("should validate rescheduling with start and end", () => {
      const validData = {
        start: "2025-01-16T14:00:00.000Z",
        end: "2025-01-16T16:00:00.000Z",
      };

      expect(() => updateTrainingAppointmentSchema.parse(validData)).not.toThrow();
    });

    it("should validate assignment of instructor and vehicle", () => {
      const validData = {
        instructor: "instructor-uuid-new",
        vehicle: "vehicle-uuid-new",
      };

      expect(() => updateTrainingAppointmentSchema.parse(validData)).not.toThrow();
    });

    it("should validate cancellation with refund", () => {
      const validData = {
        status: "CANCELLED",
        refund_customer: true,
        instructor_notes: "Student requested cancellation due to illness",
      };

      expect(() => updateTrainingAppointmentSchema.parse(validData)).not.toThrow();
    });

    it("should validate no-show recording", () => {
      const validData = {
        status: "NO_SHOW",
        instructor_notes: "Student did not appear for scheduled lesson",
      };

      expect(() => updateTrainingAppointmentSchema.parse(validData)).not.toThrow();
    });
  });
});
