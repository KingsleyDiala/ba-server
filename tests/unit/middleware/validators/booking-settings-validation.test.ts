import { describe, it, expect } from "@jest/globals";
import { z } from "zod";

// Re-create the schemas locally for testing since the middleware doesn't export them
// This mirrors the booking-settings-validation-middleware.ts implementation

const updateBookingSettingsSchema = z
  .object({
    auto_approve: z.boolean().optional(),
    request_expiry_hours: z
      .number()
      .int()
      .min(1, "Request expiry hours must be at least 1")
      .max(168, "Request expiry hours cannot exceed 168 (7 days)")
      .optional(),
    booking_window_days: z
      .number()
      .int()
      .min(1, "Booking window days must be at least 1")
      .max(60, "Booking window days cannot exceed 60")
      .optional(),
    min_notice_hours: z
      .number()
      .int()
      .min(0, "Minimum notice hours cannot be negative")
      .max(48, "Minimum notice hours cannot exceed 48 (2 days)")
      .optional(),
  })
  .strict();

describe("Booking Settings Validation Middleware Schemas", () => {
  describe("updateBookingSettingsSchema", () => {
    describe("Valid Input", () => {
      it("should validate a valid update with all fields", () => {
        const validData = {
          auto_approve: true,
          request_expiry_hours: 24,
          booking_window_days: 14,
          min_notice_hours: 2,
        };

        expect(() => updateBookingSettingsSchema.parse(validData)).not.toThrow();
      });

      it("should validate empty object (all fields optional)", () => {
        const validData = {};

        expect(() => updateBookingSettingsSchema.parse(validData)).not.toThrow();
      });

      it("should validate with only auto_approve", () => {
        const validData = {
          auto_approve: false,
        };

        expect(() => updateBookingSettingsSchema.parse(validData)).not.toThrow();
      });

      it("should validate with only request_expiry_hours", () => {
        const validData = {
          request_expiry_hours: 48,
        };

        expect(() => updateBookingSettingsSchema.parse(validData)).not.toThrow();
      });

      it("should validate with only booking_window_days", () => {
        const validData = {
          booking_window_days: 30,
        };

        expect(() => updateBookingSettingsSchema.parse(validData)).not.toThrow();
      });

      it("should validate with only min_notice_hours", () => {
        const validData = {
          min_notice_hours: 4,
        };

        expect(() => updateBookingSettingsSchema.parse(validData)).not.toThrow();
      });

      describe("request_expiry_hours boundary values", () => {
        it("should accept request_expiry_hours at minimum (1 hour)", () => {
          const validData = {
            request_expiry_hours: 1,
          };

          expect(() => updateBookingSettingsSchema.parse(validData)).not.toThrow();
        });

        it("should accept request_expiry_hours at maximum (168 hours / 7 days)", () => {
          const validData = {
            request_expiry_hours: 168,
          };

          expect(() => updateBookingSettingsSchema.parse(validData)).not.toThrow();
        });

        it("should accept request_expiry_hours in the middle of range", () => {
          const validValues = [12, 24, 48, 72, 96, 120];

          for (const value of validValues) {
            const validData = { request_expiry_hours: value };
            expect(() => updateBookingSettingsSchema.parse(validData)).not.toThrow();
          }
        });
      });

      describe("booking_window_days boundary values", () => {
        it("should accept booking_window_days at minimum (1 day)", () => {
          const validData = {
            booking_window_days: 1,
          };

          expect(() => updateBookingSettingsSchema.parse(validData)).not.toThrow();
        });

        it("should accept booking_window_days at maximum (60 days)", () => {
          const validData = {
            booking_window_days: 60,
          };

          expect(() => updateBookingSettingsSchema.parse(validData)).not.toThrow();
        });

        it("should accept common booking window values", () => {
          const validValues = [7, 14, 21, 28, 30, 45];

          for (const value of validValues) {
            const validData = { booking_window_days: value };
            expect(() => updateBookingSettingsSchema.parse(validData)).not.toThrow();
          }
        });
      });

      describe("min_notice_hours boundary values", () => {
        it("should accept min_notice_hours at minimum (0 hours)", () => {
          const validData = {
            min_notice_hours: 0,
          };

          expect(() => updateBookingSettingsSchema.parse(validData)).not.toThrow();
        });

        it("should accept min_notice_hours at maximum (48 hours / 2 days)", () => {
          const validData = {
            min_notice_hours: 48,
          };

          expect(() => updateBookingSettingsSchema.parse(validData)).not.toThrow();
        });

        it("should accept common min_notice_hours values", () => {
          const validValues = [1, 2, 4, 6, 12, 24];

          for (const value of validValues) {
            const validData = { min_notice_hours: value };
            expect(() => updateBookingSettingsSchema.parse(validData)).not.toThrow();
          }
        });
      });

      describe("auto_approve values", () => {
        it("should accept auto_approve as true", () => {
          const validData = {
            auto_approve: true,
          };

          expect(() => updateBookingSettingsSchema.parse(validData)).not.toThrow();
        });

        it("should accept auto_approve as false", () => {
          const validData = {
            auto_approve: false,
          };

          expect(() => updateBookingSettingsSchema.parse(validData)).not.toThrow();
        });
      });
    });

    describe("Invalid Input", () => {
      describe("request_expiry_hours invalid values", () => {
        it("should reject request_expiry_hours below minimum (0)", () => {
          const invalidData = {
            request_expiry_hours: 0,
          };

          expect(() => updateBookingSettingsSchema.parse(invalidData)).toThrow(/at least 1/i);
        });

        it("should reject request_expiry_hours above maximum (169)", () => {
          const invalidData = {
            request_expiry_hours: 169,
          };

          expect(() => updateBookingSettingsSchema.parse(invalidData)).toThrow(/exceed 168/i);
        });

        it("should reject negative request_expiry_hours", () => {
          const invalidData = {
            request_expiry_hours: -5,
          };

          expect(() => updateBookingSettingsSchema.parse(invalidData)).toThrow(/at least 1/i);
        });

        it("should reject non-integer request_expiry_hours", () => {
          const invalidData = {
            request_expiry_hours: 24.5,
          };

          expect(() => updateBookingSettingsSchema.parse(invalidData)).toThrow();
        });

        it("should reject string request_expiry_hours", () => {
          const invalidData = {
            request_expiry_hours: "24",
          };

          expect(() => updateBookingSettingsSchema.parse(invalidData)).toThrow();
        });
      });

      describe("booking_window_days invalid values", () => {
        it("should reject booking_window_days below minimum (0)", () => {
          const invalidData = {
            booking_window_days: 0,
          };

          expect(() => updateBookingSettingsSchema.parse(invalidData)).toThrow(/at least 1/i);
        });

        it("should reject booking_window_days above maximum (61)", () => {
          const invalidData = {
            booking_window_days: 61,
          };

          expect(() => updateBookingSettingsSchema.parse(invalidData)).toThrow(/exceed 60/i);
        });

        it("should reject negative booking_window_days", () => {
          const invalidData = {
            booking_window_days: -7,
          };

          expect(() => updateBookingSettingsSchema.parse(invalidData)).toThrow(/at least 1/i);
        });

        it("should reject non-integer booking_window_days", () => {
          const invalidData = {
            booking_window_days: 14.5,
          };

          expect(() => updateBookingSettingsSchema.parse(invalidData)).toThrow();
        });

        it("should reject string booking_window_days", () => {
          const invalidData = {
            booking_window_days: "30",
          };

          expect(() => updateBookingSettingsSchema.parse(invalidData)).toThrow();
        });
      });

      describe("min_notice_hours invalid values", () => {
        it("should reject min_notice_hours above maximum (49)", () => {
          const invalidData = {
            min_notice_hours: 49,
          };

          expect(() => updateBookingSettingsSchema.parse(invalidData)).toThrow(/exceed 48/i);
        });

        it("should reject negative min_notice_hours", () => {
          const invalidData = {
            min_notice_hours: -1,
          };

          expect(() => updateBookingSettingsSchema.parse(invalidData)).toThrow(/negative/i);
        });

        it("should reject non-integer min_notice_hours", () => {
          const invalidData = {
            min_notice_hours: 2.5,
          };

          expect(() => updateBookingSettingsSchema.parse(invalidData)).toThrow();
        });

        it("should reject string min_notice_hours", () => {
          const invalidData = {
            min_notice_hours: "4",
          };

          expect(() => updateBookingSettingsSchema.parse(invalidData)).toThrow();
        });
      });

      describe("auto_approve invalid values", () => {
        it("should reject string auto_approve", () => {
          const invalidData = {
            auto_approve: "true",
          };

          expect(() => updateBookingSettingsSchema.parse(invalidData)).toThrow();
        });

        it("should reject number auto_approve", () => {
          const invalidData = {
            auto_approve: 1,
          };

          expect(() => updateBookingSettingsSchema.parse(invalidData)).toThrow();
        });

        it("should reject null auto_approve", () => {
          const invalidData = {
            auto_approve: null,
          };

          expect(() => updateBookingSettingsSchema.parse(invalidData)).toThrow();
        });
      });

      describe("strict mode validation", () => {
        it("should reject extra fields", () => {
          const invalidData = {
            auto_approve: true,
            unknown_setting: "value",
          };

          expect(() => updateBookingSettingsSchema.parse(invalidData)).toThrow();
        });

        it("should reject extra fields with valid settings", () => {
          const invalidData = {
            request_expiry_hours: 24,
            extra_field: 123,
          };

          expect(() => updateBookingSettingsSchema.parse(invalidData)).toThrow();
        });
      });
    });

    describe("Edge Cases", () => {
      it("should handle null input", () => {
        expect(() => updateBookingSettingsSchema.parse(null)).toThrow();
      });

      it("should handle undefined input", () => {
        expect(() => updateBookingSettingsSchema.parse(undefined)).toThrow();
      });

      it("should handle array input", () => {
        expect(() => updateBookingSettingsSchema.parse([])).toThrow();
      });

      it("should handle string input", () => {
        expect(() => updateBookingSettingsSchema.parse("settings")).toThrow();
      });

      it("should handle number input", () => {
        expect(() => updateBookingSettingsSchema.parse(123)).toThrow();
      });

      it("should reject very large request_expiry_hours", () => {
        const invalidData = {
          request_expiry_hours: 1000000,
        };

        expect(() => updateBookingSettingsSchema.parse(invalidData)).toThrow(/exceed 168/i);
      });

      it("should reject very large booking_window_days", () => {
        const invalidData = {
          booking_window_days: 365,
        };

        expect(() => updateBookingSettingsSchema.parse(invalidData)).toThrow(/exceed 60/i);
      });

      it("should reject very large min_notice_hours", () => {
        const invalidData = {
          min_notice_hours: 100,
        };

        expect(() => updateBookingSettingsSchema.parse(invalidData)).toThrow(/exceed 48/i);
      });
    });

    describe("Business Logic Scenarios", () => {
      it("should validate typical instructor settings - prefer manual approval", () => {
        const validData = {
          auto_approve: false,
          request_expiry_hours: 24,
          booking_window_days: 14,
          min_notice_hours: 2,
        };

        expect(() => updateBookingSettingsSchema.parse(validData)).not.toThrow();
      });

      it("should validate typical instructor settings - prefer auto approval", () => {
        const validData = {
          auto_approve: true,
          request_expiry_hours: 48,
          booking_window_days: 30,
          min_notice_hours: 4,
        };

        expect(() => updateBookingSettingsSchema.parse(validData)).not.toThrow();
      });

      it("should validate relaxed settings (maximum flexibility)", () => {
        const validData = {
          auto_approve: true,
          request_expiry_hours: 168, // 7 days
          booking_window_days: 60, // 2 months
          min_notice_hours: 0, // No minimum notice
        };

        expect(() => updateBookingSettingsSchema.parse(validData)).not.toThrow();
      });

      it("should validate strict settings (minimum flexibility)", () => {
        const validData = {
          auto_approve: false,
          request_expiry_hours: 1, // 1 hour
          booking_window_days: 1, // 1 day
          min_notice_hours: 48, // 2 days advance notice
        };

        expect(() => updateBookingSettingsSchema.parse(validData)).not.toThrow();
      });

      it("should validate partial update - only changing auto_approve", () => {
        const validData = {
          auto_approve: true,
        };

        expect(() => updateBookingSettingsSchema.parse(validData)).not.toThrow();
      });

      it("should validate partial update - only changing time windows", () => {
        const validData = {
          request_expiry_hours: 72,
          booking_window_days: 21,
        };

        expect(() => updateBookingSettingsSchema.parse(validData)).not.toThrow();
      });
    });

    describe("Integer Validation", () => {
      it("should reject floating point numbers for all hour/day fields", () => {
        const floatValues = [24.1, 14.9, 2.5];
        const fields = ["request_expiry_hours", "booking_window_days", "min_notice_hours"];

        for (const field of fields) {
          for (const value of floatValues) {
            const invalidData = { [field]: value };
            expect(() => updateBookingSettingsSchema.parse(invalidData)).toThrow();
          }
        }
      });

      it("should accept integer values for all hour/day fields", () => {
        const validData = {
          request_expiry_hours: 24,
          booking_window_days: 14,
          min_notice_hours: 2,
        };

        expect(() => updateBookingSettingsSchema.parse(validData)).not.toThrow();
      });
    });

    describe("Type Coercion Behavior", () => {
      it("should reject numeric strings (no automatic coercion)", () => {
        const invalidData = {
          request_expiry_hours: "24",
          booking_window_days: "14",
          min_notice_hours: "2",
        };

        expect(() => updateBookingSettingsSchema.parse(invalidData)).toThrow();
      });

      it("should reject boolean-like strings for auto_approve", () => {
        const invalidData = {
          auto_approve: "false",
        };

        expect(() => updateBookingSettingsSchema.parse(invalidData)).toThrow();
      });
    });
  });
});
