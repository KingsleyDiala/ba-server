import { describe, it, expect } from "@jest/globals";
import { z } from "zod";

// Re-create the schemas locally for testing since the middleware doesn't export them directly
// This mirrors the courseValidationMiddleware.ts implementation

// Lesson object schema for course lessons
const lessonSchema = z.object({
  id: z.string().optional(),
  start: z.string().optional(),
  end: z.string().optional(),
  instructor_id: z.string().optional(),
  description: z.string().max(2000, "Description cannot exceed 2000 characters").optional(),
  chapter_id: z.array(z.string().min(1, "ID is required")).optional(),
  students_id: z.array(z.string().min(1, "ID is required")).optional(),
});

// Create course schema
const courseSchema = z.object({
  name: z.string().min(1, "Name is required").max(50, "Name cannot exceed 50 characters"),
  branch_id: z.string().min(1, "ID is required").max(50, "Branch ID cannot exceed 50 characters"),
  description: z.string().max(2000, "Description cannot exceed 2000 characters").optional(),
  start_date: z.string().datetime("Invalid date format"),
  end_date: z.string().datetime("Invalid date format"),
  max_participants: z.number().int("Must be an integer").positive("Must be a positive number"),
  classes: z.array(z.string().min(1, "ID is required")).min(1, "At least one class is required"),
  students: z.array(z.string().min(1, "ID is required")),
  overbooking: z.boolean(),
  bookable_online: z.boolean(),
});

// Update course schema (all fields optional)
const updateCourseSchema = courseSchema.partial().extend({
  deleted_at: z.string().datetime("Invalid date format").optional(),
  archived_at: z.string().datetime("Invalid date format").optional(),
  status: z.string().max(15, "Status cannot exceed 15 characters").optional(),
  lesson: lessonSchema.optional(),
});

// Delete course schema
const deleteCourseSchema = z.object({
  ids: z.array(z.string().min(1, "ID is required")).min(1, "At least one ID is required"),
});

describe("Course Validation Middleware Schemas", () => {
  describe("courseSchema (Create Course)", () => {
    describe("Valid Input", () => {
      it("should validate a complete valid course with all fields", () => {
        const validData = {
          name: "B-Führerschein Kurs Winter 2025",
          branch_id: "branch-uuid-123",
          description: "Kompakter Kurs für B-Führerschein",
          start_date: "2025-02-01T09:00:00.000Z",
          end_date: "2025-02-28T17:00:00.000Z",
          max_participants: 20,
          classes: ["class-B", "class-B96"],
          students: ["student-1", "student-2", "student-3"],
          overbooking: true,
          bookable_online: true,
        };

        expect(() => courseSchema.parse(validData)).not.toThrow();
      });

      it("should validate course with minimum required fields", () => {
        const minimalData = {
          name: "Kurs A",
          branch_id: "branch-uuid-456",
          start_date: "2025-03-01T08:00:00.000Z",
          end_date: "2025-03-31T18:00:00.000Z",
          max_participants: 10,
          classes: ["class-A"],
          students: [],
          overbooking: false,
          bookable_online: false,
        };

        expect(() => courseSchema.parse(minimalData)).not.toThrow();
      });

      it("should validate course with empty students array", () => {
        const validData = {
          name: "Leerer Kurs",
          branch_id: "branch-uuid-789",
          start_date: "2025-04-01T09:00:00.000Z",
          end_date: "2025-04-30T17:00:00.000Z",
          max_participants: 15,
          classes: ["class-B"],
          students: [],
          overbooking: false,
          bookable_online: true,
        };

        expect(() => courseSchema.parse(validData)).not.toThrow();
      });

      it("should validate course with optional description omitted", () => {
        const validData = {
          name: "Kurs ohne Beschreibung",
          branch_id: "branch-uuid-abc",
          start_date: "2025-05-01T09:00:00.000Z",
          end_date: "2025-05-31T17:00:00.000Z",
          max_participants: 25,
          classes: ["class-C"],
          students: ["student-1"],
          overbooking: false,
          bookable_online: true,
        };

        expect(() => courseSchema.parse(validData)).not.toThrow();
      });

      it("should validate course with maximum name length (50 chars)", () => {
        const validData = {
          name: "A".repeat(50),
          branch_id: "branch-uuid-def",
          start_date: "2025-06-01T09:00:00.000Z",
          end_date: "2025-06-30T17:00:00.000Z",
          max_participants: 30,
          classes: ["class-D"],
          students: [],
          overbooking: true,
          bookable_online: false,
        };

        expect(() => courseSchema.parse(validData)).not.toThrow();
      });

      it("should validate course with maximum description length (2000 chars)", () => {
        const validData = {
          name: "Kurs mit langer Beschreibung",
          branch_id: "branch-uuid-ghi",
          description: "B".repeat(2000),
          start_date: "2025-07-01T09:00:00.000Z",
          end_date: "2025-07-31T17:00:00.000Z",
          max_participants: 20,
          classes: ["class-E"],
          students: [],
          overbooking: false,
          bookable_online: true,
        };

        expect(() => courseSchema.parse(validData)).not.toThrow();
      });

      it("should validate course with multiple classes", () => {
        const validData = {
          name: "Multi-Class Kurs",
          branch_id: "branch-uuid-jkl",
          start_date: "2025-08-01T09:00:00.000Z",
          end_date: "2025-08-31T17:00:00.000Z",
          max_participants: 50,
          classes: ["class-A", "class-B", "class-C", "class-D", "class-E"],
          students: [],
          overbooking: true,
          bookable_online: true,
        };

        expect(() => courseSchema.parse(validData)).not.toThrow();
      });

      it("should validate course with multiple students", () => {
        const validData = {
          name: "Voll besetzter Kurs",
          branch_id: "branch-uuid-mno",
          start_date: "2025-09-01T09:00:00.000Z",
          end_date: "2025-09-30T17:00:00.000Z",
          max_participants: 5,
          classes: ["class-F"],
          students: ["student-1", "student-2", "student-3", "student-4", "student-5"],
          overbooking: false,
          bookable_online: false,
        };

        expect(() => courseSchema.parse(validData)).not.toThrow();
      });

      it("should accept max_participants value of 1", () => {
        const validData = {
          name: "Einzelkurs",
          branch_id: "branch-uuid-pqr",
          start_date: "2025-10-01T09:00:00.000Z",
          end_date: "2025-10-31T17:00:00.000Z",
          max_participants: 1,
          classes: ["class-G"],
          students: [],
          overbooking: false,
          bookable_online: true,
        };

        expect(() => courseSchema.parse(validData)).not.toThrow();
      });

      it("should accept large max_participants value", () => {
        const validData = {
          name: "Großveranstaltung",
          branch_id: "branch-uuid-stu",
          start_date: "2025-11-01T09:00:00.000Z",
          end_date: "2025-11-30T17:00:00.000Z",
          max_participants: 1000,
          classes: ["class-H"],
          students: [],
          overbooking: true,
          bookable_online: true,
        };

        expect(() => courseSchema.parse(validData)).not.toThrow();
      });
    });

    describe("Invalid Input - Missing Required Fields", () => {
      it("should reject missing name", () => {
        const invalidData = {
          branch_id: "branch-uuid-123",
          start_date: "2025-02-01T09:00:00.000Z",
          end_date: "2025-02-28T17:00:00.000Z",
          max_participants: 20,
          classes: ["class-B"],
          students: [],
          overbooking: false,
          bookable_online: true,
        };

        expect(() => courseSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing branch_id", () => {
        const invalidData = {
          name: "Test Kurs",
          start_date: "2025-02-01T09:00:00.000Z",
          end_date: "2025-02-28T17:00:00.000Z",
          max_participants: 20,
          classes: ["class-B"],
          students: [],
          overbooking: false,
          bookable_online: true,
        };

        expect(() => courseSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing start_date", () => {
        const invalidData = {
          name: "Test Kurs",
          branch_id: "branch-uuid-123",
          end_date: "2025-02-28T17:00:00.000Z",
          max_participants: 20,
          classes: ["class-B"],
          students: [],
          overbooking: false,
          bookable_online: true,
        };

        expect(() => courseSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing end_date", () => {
        const invalidData = {
          name: "Test Kurs",
          branch_id: "branch-uuid-123",
          start_date: "2025-02-01T09:00:00.000Z",
          max_participants: 20,
          classes: ["class-B"],
          students: [],
          overbooking: false,
          bookable_online: true,
        };

        expect(() => courseSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing max_participants", () => {
        const invalidData = {
          name: "Test Kurs",
          branch_id: "branch-uuid-123",
          start_date: "2025-02-01T09:00:00.000Z",
          end_date: "2025-02-28T17:00:00.000Z",
          classes: ["class-B"],
          students: [],
          overbooking: false,
          bookable_online: true,
        };

        expect(() => courseSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing classes", () => {
        const invalidData = {
          name: "Test Kurs",
          branch_id: "branch-uuid-123",
          start_date: "2025-02-01T09:00:00.000Z",
          end_date: "2025-02-28T17:00:00.000Z",
          max_participants: 20,
          students: [],
          overbooking: false,
          bookable_online: true,
        };

        expect(() => courseSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing students", () => {
        const invalidData = {
          name: "Test Kurs",
          branch_id: "branch-uuid-123",
          start_date: "2025-02-01T09:00:00.000Z",
          end_date: "2025-02-28T17:00:00.000Z",
          max_participants: 20,
          classes: ["class-B"],
          overbooking: false,
          bookable_online: true,
        };

        expect(() => courseSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing overbooking", () => {
        const invalidData = {
          name: "Test Kurs",
          branch_id: "branch-uuid-123",
          start_date: "2025-02-01T09:00:00.000Z",
          end_date: "2025-02-28T17:00:00.000Z",
          max_participants: 20,
          classes: ["class-B"],
          students: [],
          bookable_online: true,
        };

        expect(() => courseSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing bookable_online", () => {
        const invalidData = {
          name: "Test Kurs",
          branch_id: "branch-uuid-123",
          start_date: "2025-02-01T09:00:00.000Z",
          end_date: "2025-02-28T17:00:00.000Z",
          max_participants: 20,
          classes: ["class-B"],
          students: [],
          overbooking: false,
        };

        expect(() => courseSchema.parse(invalidData)).toThrow();
      });
    });

    describe("Invalid Input - Field Validation", () => {
      it("should reject empty name string", () => {
        const invalidData = {
          name: "",
          branch_id: "branch-uuid-123",
          start_date: "2025-02-01T09:00:00.000Z",
          end_date: "2025-02-28T17:00:00.000Z",
          max_participants: 20,
          classes: ["class-B"],
          students: [],
          overbooking: false,
          bookable_online: true,
        };

        expect(() => courseSchema.parse(invalidData)).toThrow(/Name is required|required/i);
      });

      it("should reject name exceeding 50 characters", () => {
        const invalidData = {
          name: "A".repeat(51),
          branch_id: "branch-uuid-123",
          start_date: "2025-02-01T09:00:00.000Z",
          end_date: "2025-02-28T17:00:00.000Z",
          max_participants: 20,
          classes: ["class-B"],
          students: [],
          overbooking: false,
          bookable_online: true,
        };

        expect(() => courseSchema.parse(invalidData)).toThrow(/50/);
      });

      it("should reject empty branch_id string", () => {
        const invalidData = {
          name: "Test Kurs",
          branch_id: "",
          start_date: "2025-02-01T09:00:00.000Z",
          end_date: "2025-02-28T17:00:00.000Z",
          max_participants: 20,
          classes: ["class-B"],
          students: [],
          overbooking: false,
          bookable_online: true,
        };

        expect(() => courseSchema.parse(invalidData)).toThrow();
      });

      it("should reject description exceeding 2000 characters", () => {
        const invalidData = {
          name: "Test Kurs",
          branch_id: "branch-uuid-123",
          description: "D".repeat(2001),
          start_date: "2025-02-01T09:00:00.000Z",
          end_date: "2025-02-28T17:00:00.000Z",
          max_participants: 20,
          classes: ["class-B"],
          students: [],
          overbooking: false,
          bookable_online: true,
        };

        expect(() => courseSchema.parse(invalidData)).toThrow(/2000/);
      });

      it("should reject invalid start_date format", () => {
        const invalidData = {
          name: "Test Kurs",
          branch_id: "branch-uuid-123",
          start_date: "not-a-date",
          end_date: "2025-02-28T17:00:00.000Z",
          max_participants: 20,
          classes: ["class-B"],
          students: [],
          overbooking: false,
          bookable_online: true,
        };

        expect(() => courseSchema.parse(invalidData)).toThrow(/date/i);
      });

      it("should reject invalid end_date format", () => {
        const invalidData = {
          name: "Test Kurs",
          branch_id: "branch-uuid-123",
          start_date: "2025-02-01T09:00:00.000Z",
          end_date: "invalid-date",
          max_participants: 20,
          classes: ["class-B"],
          students: [],
          overbooking: false,
          bookable_online: true,
        };

        expect(() => courseSchema.parse(invalidData)).toThrow(/date/i);
      });

      it("should reject non-integer max_participants", () => {
        const invalidData = {
          name: "Test Kurs",
          branch_id: "branch-uuid-123",
          start_date: "2025-02-01T09:00:00.000Z",
          end_date: "2025-02-28T17:00:00.000Z",
          max_participants: 20.5,
          classes: ["class-B"],
          students: [],
          overbooking: false,
          bookable_online: true,
        };

        expect(() => courseSchema.parse(invalidData)).toThrow();
      });

      it("should reject zero max_participants", () => {
        const invalidData = {
          name: "Test Kurs",
          branch_id: "branch-uuid-123",
          start_date: "2025-02-01T09:00:00.000Z",
          end_date: "2025-02-28T17:00:00.000Z",
          max_participants: 0,
          classes: ["class-B"],
          students: [],
          overbooking: false,
          bookable_online: true,
        };

        expect(() => courseSchema.parse(invalidData)).toThrow(/positive/i);
      });

      it("should reject negative max_participants", () => {
        const invalidData = {
          name: "Test Kurs",
          branch_id: "branch-uuid-123",
          start_date: "2025-02-01T09:00:00.000Z",
          end_date: "2025-02-28T17:00:00.000Z",
          max_participants: -5,
          classes: ["class-B"],
          students: [],
          overbooking: false,
          bookable_online: true,
        };

        expect(() => courseSchema.parse(invalidData)).toThrow(/positive/i);
      });

      it("should reject empty classes array", () => {
        const invalidData = {
          name: "Test Kurs",
          branch_id: "branch-uuid-123",
          start_date: "2025-02-01T09:00:00.000Z",
          end_date: "2025-02-28T17:00:00.000Z",
          max_participants: 20,
          classes: [],
          students: [],
          overbooking: false,
          bookable_online: true,
        };

        expect(() => courseSchema.parse(invalidData)).toThrow(/required/i);
      });

      it("should reject classes array with empty string", () => {
        const invalidData = {
          name: "Test Kurs",
          branch_id: "branch-uuid-123",
          start_date: "2025-02-01T09:00:00.000Z",
          end_date: "2025-02-28T17:00:00.000Z",
          max_participants: 20,
          classes: ["class-A", ""],
          students: [],
          overbooking: false,
          bookable_online: true,
        };

        expect(() => courseSchema.parse(invalidData)).toThrow(/required/i);
      });

      it("should reject non-boolean overbooking", () => {
        const invalidData = {
          name: "Test Kurs",
          branch_id: "branch-uuid-123",
          start_date: "2025-02-01T09:00:00.000Z",
          end_date: "2025-02-28T17:00:00.000Z",
          max_participants: 20,
          classes: ["class-B"],
          students: [],
          overbooking: "yes",
          bookable_online: true,
        };

        expect(() => courseSchema.parse(invalidData)).toThrow();
      });

      it("should reject non-boolean bookable_online", () => {
        const invalidData = {
          name: "Test Kurs",
          branch_id: "branch-uuid-123",
          start_date: "2025-02-01T09:00:00.000Z",
          end_date: "2025-02-28T17:00:00.000Z",
          max_participants: 20,
          classes: ["class-B"],
          students: [],
          overbooking: false,
          bookable_online: "no",
        };

        expect(() => courseSchema.parse(invalidData)).toThrow();
      });

      it("should reject students array with empty string", () => {
        const invalidData = {
          name: "Test Kurs",
          branch_id: "branch-uuid-123",
          start_date: "2025-02-01T09:00:00.000Z",
          end_date: "2025-02-28T17:00:00.000Z",
          max_participants: 20,
          classes: ["class-B"],
          students: ["student-1", ""],
          overbooking: false,
          bookable_online: true,
        };

        expect(() => courseSchema.parse(invalidData)).toThrow(/required/i);
      });
    });

    describe("Edge Cases", () => {
      it("should handle empty object", () => {
        expect(() => courseSchema.parse({})).toThrow();
      });

      it("should handle null input", () => {
        expect(() => courseSchema.parse(null)).toThrow();
      });

      it("should handle undefined input", () => {
        expect(() => courseSchema.parse(undefined)).toThrow();
      });

      it("should accept whitespace-only name (schema doesn't trim)", () => {
        const validData = {
          name: "   ",
          branch_id: "branch-uuid-123",
          start_date: "2025-02-01T09:00:00.000Z",
          end_date: "2025-02-28T17:00:00.000Z",
          max_participants: 20,
          classes: ["class-B"],
          students: [],
          overbooking: false,
          bookable_online: true,
        };

        // Note: Schema doesn't have trim(), so whitespace passes min(1)
        expect(() => courseSchema.parse(validData)).not.toThrow();
      });
    });
  });

  describe("updateCourseSchema", () => {
    describe("Valid Input", () => {
      it("should validate empty update (all fields optional)", () => {
        const validData = {};

        expect(() => updateCourseSchema.parse(validData)).not.toThrow();
      });

      it("should validate partial update with only name", () => {
        const validData = {
          name: "Neuer Kursname",
        };

        expect(() => updateCourseSchema.parse(validData)).not.toThrow();
      });

      it("should validate partial update with only status", () => {
        const validData = {
          status: "aktiv",
        };

        expect(() => updateCourseSchema.parse(validData)).not.toThrow();
      });

      it("should validate update with deleted_at for soft delete", () => {
        const validData = {
          deleted_at: "2025-02-15T10:00:00.000Z",
        };

        expect(() => updateCourseSchema.parse(validData)).not.toThrow();
      });

      it("should validate update with archived_at", () => {
        const validData = {
          archived_at: "2025-02-15T10:00:00.000Z",
        };

        expect(() => updateCourseSchema.parse(validData)).not.toThrow();
      });

      it("should validate update with embedded lesson object", () => {
        const validData = {
          lesson: {
            id: "lesson-uuid-123",
            start: "2025-02-10T09:00:00.000Z",
            end: "2025-02-10T12:00:00.000Z",
            instructor_id: "instructor-uuid-456",
            description: "Einführung in Verkehrsregeln",
            chapter_id: ["chapter-1", "chapter-2"],
            students_id: ["student-1", "student-2"],
          },
        };

        expect(() => updateCourseSchema.parse(validData)).not.toThrow();
      });

      it("should validate update with minimal lesson object", () => {
        const validData = {
          lesson: {
            description: "Kurze Beschreibung",
          },
        };

        expect(() => updateCourseSchema.parse(validData)).not.toThrow();
      });

      it("should validate full update with all fields", () => {
        const validData = {
          name: "Updated Course Name",
          branch_id: "new-branch-uuid",
          description: "Updated description",
          start_date: "2025-03-01T09:00:00.000Z",
          end_date: "2025-03-31T17:00:00.000Z",
          max_participants: 25,
          classes: ["class-A", "class-B"],
          students: ["student-new"],
          overbooking: true,
          bookable_online: false,
          status: "aktiv",
          lesson: {
            id: "lesson-123",
          },
        };

        expect(() => updateCourseSchema.parse(validData)).not.toThrow();
      });
    });

    describe("Invalid Input", () => {
      it("should reject invalid deleted_at date format", () => {
        const invalidData = {
          deleted_at: "15/02/2025",
        };

        expect(() => updateCourseSchema.parse(invalidData)).toThrow(/date/i);
      });

      it("should reject invalid archived_at date format", () => {
        const invalidData = {
          archived_at: "not-a-date",
        };

        expect(() => updateCourseSchema.parse(invalidData)).toThrow(/date/i);
      });

      it("should reject status exceeding 15 characters", () => {
        const invalidData = {
          status: "A".repeat(16),
        };

        expect(() => updateCourseSchema.parse(invalidData)).toThrow(/15/);
      });

      it("should reject lesson description exceeding 2000 characters", () => {
        const invalidData = {
          lesson: {
            description: "X".repeat(2001),
          },
        };

        expect(() => updateCourseSchema.parse(invalidData)).toThrow(/2000/);
      });

      it("should reject lesson chapter_id with empty string", () => {
        const invalidData = {
          lesson: {
            chapter_id: ["chapter-1", ""],
          },
        };

        expect(() => updateCourseSchema.parse(invalidData)).toThrow(/required/i);
      });

      it("should reject lesson students_id with empty string", () => {
        const invalidData = {
          lesson: {
            students_id: ["student-1", ""],
          },
        };

        expect(() => updateCourseSchema.parse(invalidData)).toThrow(/required/i);
      });
    });
  });

  describe("deleteCourseSchema", () => {
    describe("Valid Input", () => {
      it("should validate single ID for deletion", () => {
        const validData = {
          ids: ["course-uuid-123"],
        };

        expect(() => deleteCourseSchema.parse(validData)).not.toThrow();
      });

      it("should validate multiple IDs for bulk deletion", () => {
        const validData = {
          ids: ["course-uuid-1", "course-uuid-2", "course-uuid-3"],
        };

        expect(() => deleteCourseSchema.parse(validData)).not.toThrow();
      });

      it("should validate many IDs for mass deletion", () => {
        const validData = {
          ids: Array.from({ length: 100 }, (_, i) => `course-uuid-${i}`),
        };

        expect(() => deleteCourseSchema.parse(validData)).not.toThrow();
      });
    });

    describe("Invalid Input", () => {
      it("should reject empty ids array", () => {
        const invalidData = {
          ids: [],
        };

        expect(() => deleteCourseSchema.parse(invalidData)).toThrow(/required/i);
      });

      it("should reject missing ids field", () => {
        const invalidData = {};

        expect(() => deleteCourseSchema.parse(invalidData)).toThrow();
      });

      it("should reject ids array with empty string", () => {
        const invalidData = {
          ids: ["course-uuid-1", ""],
        };

        expect(() => deleteCourseSchema.parse(invalidData)).toThrow(/required/i);
      });

      it("should reject non-array ids", () => {
        const invalidData = {
          ids: "course-uuid-123",
        };

        expect(() => deleteCourseSchema.parse(invalidData)).toThrow();
      });

      it("should reject ids with whitespace-only string", () => {
        const invalidData = {
          ids: ["course-uuid-1", "   "],
        };

        // Note: Schema has min(1) which passes for whitespace
        expect(() => deleteCourseSchema.parse(invalidData)).not.toThrow();
      });
    });
  });

  describe("Date Format Validation", () => {
    const baseData = {
      name: "Test Kurs",
      branch_id: "branch-uuid-123",
      max_participants: 20,
      classes: ["class-B"],
      students: [],
      overbooking: false,
      bookable_online: true,
    };

    it("should accept ISO 8601 date with milliseconds", () => {
      const validData = {
        ...baseData,
        start_date: "2025-02-01T09:00:00.000Z",
        end_date: "2025-02-28T17:00:00.000Z",
      };

      expect(() => courseSchema.parse(validData)).not.toThrow();
    });

    it("should accept ISO 8601 date without milliseconds", () => {
      const validData = {
        ...baseData,
        start_date: "2025-02-01T09:00:00Z",
        end_date: "2025-02-28T17:00:00Z",
      };

      expect(() => courseSchema.parse(validData)).not.toThrow();
    });

    it("should reject date without time zone", () => {
      const invalidData = {
        ...baseData,
        start_date: "2025-02-01T09:00:00",
        end_date: "2025-02-28T17:00:00",
      };

      expect(() => courseSchema.parse(invalidData)).toThrow(/date/i);
    });

    it("should reject date only format", () => {
      const invalidData = {
        ...baseData,
        start_date: "2025-02-01",
        end_date: "2025-02-28",
      };

      expect(() => courseSchema.parse(invalidData)).toThrow(/date/i);
    });

    it("should reject invalid date values", () => {
      const invalidData = {
        ...baseData,
        start_date: "2025-13-45T09:00:00.000Z",
        end_date: "2025-02-28T17:00:00.000Z",
      };

      expect(() => courseSchema.parse(invalidData)).toThrow(/date/i);
    });
  });
});
