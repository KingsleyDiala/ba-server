import { describe, it, expect } from "@jest/globals";
import { getBookingRequestSchemas } from "../../../../src/middleware/validators/fahrschule/booking-request-validation-middleware.js";

describe("Booking Request Validation Schemas", () => {
  const schemas = getBookingRequestSchemas();

  describe("rejectBookingRequestSchema", () => {
    const { rejectBookingRequestSchema } = schemas;

    it("should validate valid rejection with NOT_AVAILABLE reason", () => {
      const validData = {
        rejection_reason_enum: "NOT_AVAILABLE",
      };

      expect(() => rejectBookingRequestSchema.parse(validData)).not.toThrow();
    });

    it("should validate all rejection reason enums", () => {
      const reasons = [
        "NOT_AVAILABLE",
        "CHOOSE_DIFFERENT_TIME",
        "VEHICLE_NOT_AVAILABLE",
        "OTHER_PRIORITY",
        "STUDENT_NOT_READY",
        "WEATHER_CONDITIONS",
        "PERSONAL_REASONS",
      ];

      for (const reason of reasons) {
        const validData = { rejection_reason_enum: reason };
        expect(() => rejectBookingRequestSchema.parse(validData)).not.toThrow();
      }
    });

    it("should validate OTHER reason with custom text", () => {
      const validData = {
        rejection_reason_enum: "OTHER",
        rejection_reason: "I have a personal appointment at this exact time",
      };

      expect(() => rejectBookingRequestSchema.parse(validData)).not.toThrow();
    });

    it("should reject OTHER without custom reason", () => {
      const invalidData = {
        rejection_reason_enum: "OTHER",
      };

      expect(() => rejectBookingRequestSchema.parse(invalidData)).toThrow(/Custom reason required/i);
    });

    it("should reject OTHER with empty custom reason", () => {
      const invalidData = {
        rejection_reason_enum: "OTHER",
        rejection_reason: "",
      };

      expect(() => rejectBookingRequestSchema.parse(invalidData)).toThrow(/Custom reason required/i);
    });

    it("should reject OTHER with too short custom reason", () => {
      const invalidData = {
        rejection_reason_enum: "OTHER",
        rejection_reason: "Short",
      };

      expect(() => rejectBookingRequestSchema.parse(invalidData)).toThrow(/Custom reason required/i);
    });

    it("should reject invalid rejection reason enum", () => {
      const invalidData = {
        rejection_reason_enum: "INVALID_REASON",
      };

      expect(() => rejectBookingRequestSchema.parse(invalidData)).toThrow();
    });

    it("should reject missing rejection_reason_enum", () => {
      const invalidData = {};

      expect(() => rejectBookingRequestSchema.parse(invalidData)).toThrow();
    });

    it("should reject extra fields (strict mode)", () => {
      const invalidData = {
        rejection_reason_enum: "NOT_AVAILABLE",
        extra_field: "should not be allowed",
      };

      expect(() => rejectBookingRequestSchema.parse(invalidData)).toThrow();
    });

    it("should allow optional rejection_reason with non-OTHER enum", () => {
      const validData = {
        rejection_reason_enum: "NOT_AVAILABLE",
        rejection_reason: "Additional details",
      };

      expect(() => rejectBookingRequestSchema.parse(validData)).not.toThrow();
    });
  });

  describe("approveBookingRequestSchema", () => {
    const { approveBookingRequestSchema } = schemas;

    it("should validate empty approval (accept as-is)", () => {
      const validData = {};

      expect(() => approveBookingRequestSchema.parse(validData)).not.toThrow();
    });

    it("should validate approval with vehicle_id", () => {
      const validData = {
        vehicle_id: "vehicle-uuid-123",
      };

      expect(() => approveBookingRequestSchema.parse(validData)).not.toThrow();
    });

    it("should validate approval with modified times", () => {
      const validData = {
        approved_start: "2025-01-15T10:00:00Z",
        approved_end: "2025-01-15T11:00:00Z",
      };

      expect(() => approveBookingRequestSchema.parse(validData)).not.toThrow();
    });

    it("should reject if only approved_start is provided", () => {
      const invalidData = {
        approved_start: "2025-01-15T10:00:00Z",
      };

      expect(() => approveBookingRequestSchema.parse(invalidData)).toThrow(
        /Both approved_start and approved_end must be provided/i
      );
    });

    it("should reject if only approved_end is provided", () => {
      const invalidData = {
        approved_end: "2025-01-15T11:00:00Z",
      };

      expect(() => approveBookingRequestSchema.parse(invalidData)).toThrow(
        /Both approved_start and approved_end must be provided/i
      );
    });

    it("should reject if approved_end is before approved_start", () => {
      const invalidData = {
        approved_start: "2025-01-15T11:00:00Z",
        approved_end: "2025-01-15T10:00:00Z",
      };

      expect(() => approveBookingRequestSchema.parse(invalidData)).toThrow(
        /approved_end must be after approved_start/i
      );
    });

    it("should validate all lesson types", () => {
      const lessonTypes = [
        "NORMAL",
        "HIGHWAY",
        "OVERLAND",
        "NIGHT",
        "SPECIAL",
        "EXAM",
        "THEORY",
        "SIMULATOR",
      ];

      for (const lessonType of lessonTypes) {
        const validData = { approved_lesson_type: lessonType };
        expect(() => approveBookingRequestSchema.parse(validData)).not.toThrow();
      }
    });

    it("should reject invalid lesson type", () => {
      const invalidData = {
        approved_lesson_type: "INVALID_TYPE",
      };

      expect(() => approveBookingRequestSchema.parse(invalidData)).toThrow();
    });

    it("should validate full approval with all fields", () => {
      const validData = {
        approved_start: "2025-01-15T10:00:00Z",
        approved_end: "2025-01-15T11:00:00Z",
        approved_lesson_type: "HIGHWAY",
        vehicle_id: "vehicle-uuid-123",
        instructor_notes: "Student should bring sunglasses for the bright day",
      };

      expect(() => approveBookingRequestSchema.parse(validData)).not.toThrow();
    });

    it("should reject instructor_notes exceeding 500 characters", () => {
      const invalidData = {
        instructor_notes: "a".repeat(501),
      };

      expect(() => approveBookingRequestSchema.parse(invalidData)).toThrow(/cannot exceed 500/i);
    });
  });
});
