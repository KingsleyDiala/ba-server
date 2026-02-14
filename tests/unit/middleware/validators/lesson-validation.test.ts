import { describe, it, expect } from "@jest/globals";
import { z } from "zod";

// Re-create the schemas locally for testing since the middleware doesn't export them directly
// This mirrors the lessonValidationMiddleware.ts implementation

// Create lesson schema
const lessonSchema = z.object({
  training_course_id: z.string().min(1, "ID is required").max(36, "ID cannot exceed 36 characters"),
  start: z.string().datetime("Invalid date format"),
  end: z.string().datetime("Invalid date format"),
  instructor_id: z.string().min(1, "ID is required").max(36, "ID cannot exceed 36 characters"),
  chapter_id: z
    .array(z.string().min(1, "ID is required"))
    .min(1, "At least one chapter is required"),
  description: z.string().max(2000, "Description cannot exceed 2000 characters").optional(),
  students_id: z.array(z.string().min(1, "ID is required")).optional(),
  status: z.string().max(50, "Status cannot exceed 50 characters").optional(),
});

// Edit lesson schema (all fields optional)
const editLessonSchema = lessonSchema.partial();

// Delete lesson schema
const deleteLessonSchema = z.object({
  ids: z.array(z.string().min(1, "ID is required")).min(1, "At least one ID is required"),
});

describe("Lesson Validation Middleware Schemas", () => {
  describe("lessonSchema (Create Lesson)", () => {
    // Base valid lesson data for reuse
    const baseValidLesson = {
      training_course_id: "course-uuid-12345678",
      start: "2025-02-10T09:00:00.000Z",
      end: "2025-02-10T11:00:00.000Z",
      instructor_id: "instructor-uuid-789",
      chapter_id: ["chapter-uuid-1"],
    };

    describe("Valid Input", () => {
      it("should validate a complete valid lesson with all fields", () => {
        const validData = {
          ...baseValidLesson,
          description: "Theorie Unterricht - Vorfahrt und Vorrang",
          students_id: ["student-1", "student-2", "student-3"],
          status: "geplant",
        };

        expect(() => lessonSchema.parse(validData)).not.toThrow();
      });

      it("should validate with minimum required fields", () => {
        expect(() => lessonSchema.parse(baseValidLesson)).not.toThrow();
      });

      it("should accept multiple chapters", () => {
        const validData = {
          ...baseValidLesson,
          chapter_id: ["chapter-1", "chapter-2", "chapter-3", "chapter-4"],
        };

        expect(() => lessonSchema.parse(validData)).not.toThrow();
      });

      it("should accept empty students_id array", () => {
        const validData = {
          ...baseValidLesson,
          students_id: [],
        };

        expect(() => lessonSchema.parse(validData)).not.toThrow();
      });

      it("should accept multiple students", () => {
        const validData = {
          ...baseValidLesson,
          students_id: Array.from({ length: 20 }, (_, i) => `student-${i + 1}`),
        };

        expect(() => lessonSchema.parse(validData)).not.toThrow();
      });

      it("should accept maximum length description (2000 chars)", () => {
        const validData = {
          ...baseValidLesson,
          description: "D".repeat(2000),
        };

        expect(() => lessonSchema.parse(validData)).not.toThrow();
      });

      it("should accept maximum length status (50 chars)", () => {
        const validData = {
          ...baseValidLesson,
          status: "S".repeat(50),
        };

        expect(() => lessonSchema.parse(validData)).not.toThrow();
      });

      it("should accept maximum length training_course_id (36 chars)", () => {
        const validData = {
          ...baseValidLesson,
          training_course_id: "T".repeat(36),
        };

        expect(() => lessonSchema.parse(validData)).not.toThrow();
      });

      it("should accept maximum length instructor_id (36 chars)", () => {
        const validData = {
          ...baseValidLesson,
          instructor_id: "I".repeat(36),
        };

        expect(() => lessonSchema.parse(validData)).not.toThrow();
      });

      it("should accept ISO 8601 date with milliseconds", () => {
        const validData = {
          ...baseValidLesson,
          start: "2025-03-15T14:30:00.123Z",
          end: "2025-03-15T16:30:00.456Z",
        };

        expect(() => lessonSchema.parse(validData)).not.toThrow();
      });

      it("should accept ISO 8601 date without milliseconds", () => {
        const validData = {
          ...baseValidLesson,
          start: "2025-03-15T14:30:00Z",
          end: "2025-03-15T16:30:00Z",
        };

        expect(() => lessonSchema.parse(validData)).not.toThrow();
      });

      it("should accept lesson spanning midnight", () => {
        const validData = {
          ...baseValidLesson,
          start: "2025-03-15T22:00:00.000Z",
          end: "2025-03-16T01:00:00.000Z",
        };

        expect(() => lessonSchema.parse(validData)).not.toThrow();
      });
    });

    describe("Invalid Input - Missing Required Fields", () => {
      it("should reject missing training_course_id", () => {
        const { training_course_id, ...invalidData } = baseValidLesson;
        expect(() => lessonSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing start", () => {
        const { start, ...invalidData } = baseValidLesson;
        expect(() => lessonSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing end", () => {
        const { end, ...invalidData } = baseValidLesson;
        expect(() => lessonSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing instructor_id", () => {
        const { instructor_id, ...invalidData } = baseValidLesson;
        expect(() => lessonSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing chapter_id", () => {
        const { chapter_id, ...invalidData } = baseValidLesson;
        expect(() => lessonSchema.parse(invalidData)).toThrow();
      });
    });

    describe("Invalid Input - Field Validation", () => {
      it("should reject empty training_course_id string", () => {
        const invalidData = { ...baseValidLesson, training_course_id: "" };
        expect(() => lessonSchema.parse(invalidData)).toThrow(/required/i);
      });

      it("should reject training_course_id exceeding 36 characters", () => {
        const invalidData = { ...baseValidLesson, training_course_id: "T".repeat(37) };
        expect(() => lessonSchema.parse(invalidData)).toThrow(/36/);
      });

      it("should reject empty instructor_id string", () => {
        const invalidData = { ...baseValidLesson, instructor_id: "" };
        expect(() => lessonSchema.parse(invalidData)).toThrow(/required/i);
      });

      it("should reject instructor_id exceeding 36 characters", () => {
        const invalidData = { ...baseValidLesson, instructor_id: "I".repeat(37) };
        expect(() => lessonSchema.parse(invalidData)).toThrow(/36/);
      });

      it("should reject empty chapter_id array", () => {
        const invalidData = { ...baseValidLesson, chapter_id: [] };
        expect(() => lessonSchema.parse(invalidData)).toThrow(/required/i);
      });

      it("should reject chapter_id array with empty string", () => {
        const invalidData = { ...baseValidLesson, chapter_id: ["chapter-1", ""] };
        expect(() => lessonSchema.parse(invalidData)).toThrow(/required/i);
      });

      it("should reject students_id array with empty string", () => {
        const invalidData = { ...baseValidLesson, students_id: ["student-1", ""] };
        expect(() => lessonSchema.parse(invalidData)).toThrow(/required/i);
      });

      it("should reject description exceeding 2000 characters", () => {
        const invalidData = { ...baseValidLesson, description: "D".repeat(2001) };
        expect(() => lessonSchema.parse(invalidData)).toThrow(/2000/);
      });

      it("should reject status exceeding 50 characters", () => {
        const invalidData = { ...baseValidLesson, status: "S".repeat(51) };
        expect(() => lessonSchema.parse(invalidData)).toThrow(/50/);
      });

      it("should reject invalid start date format", () => {
        const invalidData = { ...baseValidLesson, start: "not-a-date" };
        expect(() => lessonSchema.parse(invalidData)).toThrow(/date/i);
      });

      it("should reject invalid end date format", () => {
        const invalidData = { ...baseValidLesson, end: "invalid-date" };
        expect(() => lessonSchema.parse(invalidData)).toThrow(/date/i);
      });

      it("should reject date without timezone", () => {
        const invalidData = { ...baseValidLesson, start: "2025-02-10T09:00:00" };
        expect(() => lessonSchema.parse(invalidData)).toThrow(/date/i);
      });

      it("should reject date-only format", () => {
        const invalidData = { ...baseValidLesson, start: "2025-02-10" };
        expect(() => lessonSchema.parse(invalidData)).toThrow(/date/i);
      });

      it("should reject non-array chapter_id", () => {
        const invalidData = { ...baseValidLesson, chapter_id: "chapter-1" };
        expect(() => lessonSchema.parse(invalidData)).toThrow();
      });

      it("should reject non-array students_id", () => {
        const invalidData = { ...baseValidLesson, students_id: "student-1" };
        expect(() => lessonSchema.parse(invalidData)).toThrow();
      });
    });

    describe("Edge Cases", () => {
      it("should handle empty object", () => {
        expect(() => lessonSchema.parse({})).toThrow();
      });

      it("should handle null input", () => {
        expect(() => lessonSchema.parse(null)).toThrow();
      });

      it("should handle undefined input", () => {
        expect(() => lessonSchema.parse(undefined)).toThrow();
      });

      it("should reject invalid month in date", () => {
        const invalidData = { ...baseValidLesson, start: "2025-13-10T09:00:00.000Z" };
        expect(() => lessonSchema.parse(invalidData)).toThrow(/date/i);
      });

      it("should reject invalid day in date", () => {
        const invalidData = { ...baseValidLesson, start: "2025-02-30T09:00:00.000Z" };
        expect(() => lessonSchema.parse(invalidData)).toThrow(/date/i);
      });

      it("should accept same start and end time (zero duration)", () => {
        const validData = {
          ...baseValidLesson,
          start: "2025-02-10T09:00:00.000Z",
          end: "2025-02-10T09:00:00.000Z",
        };
        expect(() => lessonSchema.parse(validData)).not.toThrow();
      });

      it("should accept end before start (schema does not validate logic)", () => {
        const validData = {
          ...baseValidLesson,
          start: "2025-02-10T11:00:00.000Z",
          end: "2025-02-10T09:00:00.000Z",
        };
        // Schema validates format, not business logic
        expect(() => lessonSchema.parse(validData)).not.toThrow();
      });
    });
  });

  describe("editLessonSchema", () => {
    describe("Valid Input", () => {
      it("should validate empty update (all fields optional)", () => {
        const validData = {};
        expect(() => editLessonSchema.parse(validData)).not.toThrow();
      });

      it("should validate partial update with only training_course_id", () => {
        const validData = { training_course_id: "new-course-uuid" };
        expect(() => editLessonSchema.parse(validData)).not.toThrow();
      });

      it("should validate partial update with only start time", () => {
        const validData = { start: "2025-03-15T10:00:00.000Z" };
        expect(() => editLessonSchema.parse(validData)).not.toThrow();
      });

      it("should validate partial update with only end time", () => {
        const validData = { end: "2025-03-15T12:00:00.000Z" };
        expect(() => editLessonSchema.parse(validData)).not.toThrow();
      });

      it("should validate partial update with only instructor_id", () => {
        const validData = { instructor_id: "new-instructor-uuid" };
        expect(() => editLessonSchema.parse(validData)).not.toThrow();
      });

      it("should validate partial update with only chapter_id", () => {
        const validData = { chapter_id: ["new-chapter-1", "new-chapter-2"] };
        expect(() => editLessonSchema.parse(validData)).not.toThrow();
      });

      it("should validate partial update with only description", () => {
        const validData = { description: "Updated lesson description" };
        expect(() => editLessonSchema.parse(validData)).not.toThrow();
      });

      it("should validate partial update with only students_id", () => {
        const validData = { students_id: ["updated-student-1", "updated-student-2"] };
        expect(() => editLessonSchema.parse(validData)).not.toThrow();
      });

      it("should validate partial update with only status", () => {
        const validData = { status: "abgeschlossen" };
        expect(() => editLessonSchema.parse(validData)).not.toThrow();
      });

      it("should validate update with multiple fields", () => {
        const validData = {
          start: "2025-04-01T08:00:00.000Z",
          end: "2025-04-01T10:00:00.000Z",
          instructor_id: "new-instructor",
          description: "Rescheduled lesson",
          status: "neu geplant",
        };
        expect(() => editLessonSchema.parse(validData)).not.toThrow();
      });

      it("should validate full update with all fields", () => {
        const validData = {
          training_course_id: "course-new",
          start: "2025-04-01T08:00:00.000Z",
          end: "2025-04-01T10:00:00.000Z",
          instructor_id: "instructor-new",
          chapter_id: ["chapter-new"],
          description: "Complete reschedule",
          students_id: ["student-new"],
          status: "aktiv",
        };
        expect(() => editLessonSchema.parse(validData)).not.toThrow();
      });

      it("should validate update clearing optional fields with empty strings", () => {
        const validData = { description: "" };
        expect(() => editLessonSchema.parse(validData)).not.toThrow();
      });
    });

    describe("Invalid Input", () => {
      it("should reject empty training_course_id string in update", () => {
        const invalidData = { training_course_id: "" };
        expect(() => editLessonSchema.parse(invalidData)).toThrow(/required/i);
      });

      it("should reject training_course_id exceeding 36 characters in update", () => {
        const invalidData = { training_course_id: "T".repeat(37) };
        expect(() => editLessonSchema.parse(invalidData)).toThrow(/36/);
      });

      it("should reject empty instructor_id string in update", () => {
        const invalidData = { instructor_id: "" };
        expect(() => editLessonSchema.parse(invalidData)).toThrow(/required/i);
      });

      it("should reject invalid start date format in update", () => {
        const invalidData = { start: "not-a-valid-date" };
        expect(() => editLessonSchema.parse(invalidData)).toThrow(/date/i);
      });

      it("should reject invalid end date format in update", () => {
        const invalidData = { end: "invalid" };
        expect(() => editLessonSchema.parse(invalidData)).toThrow(/date/i);
      });

      it("should reject empty chapter_id array in update", () => {
        const invalidData = { chapter_id: [] };
        expect(() => editLessonSchema.parse(invalidData)).toThrow(/required/i);
      });

      it("should reject description exceeding 2000 characters in update", () => {
        const invalidData = { description: "X".repeat(2001) };
        expect(() => editLessonSchema.parse(invalidData)).toThrow(/2000/);
      });

      it("should reject status exceeding 50 characters in update", () => {
        const invalidData = { status: "S".repeat(51) };
        expect(() => editLessonSchema.parse(invalidData)).toThrow(/50/);
      });
    });
  });

  describe("deleteLessonSchema", () => {
    describe("Valid Input", () => {
      it("should validate single ID for deletion", () => {
        const validData = { ids: ["lesson-uuid-123"] };
        expect(() => deleteLessonSchema.parse(validData)).not.toThrow();
      });

      it("should validate multiple IDs for bulk deletion", () => {
        const validData = { ids: ["lesson-1", "lesson-2", "lesson-3"] };
        expect(() => deleteLessonSchema.parse(validData)).not.toThrow();
      });

      it("should validate many IDs for mass deletion", () => {
        const validData = {
          ids: Array.from({ length: 50 }, (_, i) => `lesson-uuid-${i}`),
        };
        expect(() => deleteLessonSchema.parse(validData)).not.toThrow();
      });

      it("should accept UUID-formatted IDs", () => {
        const validData = {
          ids: ["550e8400-e29b-41d4-a716-446655440000", "6ba7b810-9dad-11d1-80b4-00c04fd430c8"],
        };
        expect(() => deleteLessonSchema.parse(validData)).not.toThrow();
      });
    });

    describe("Invalid Input", () => {
      it("should reject empty ids array", () => {
        const invalidData = { ids: [] };
        expect(() => deleteLessonSchema.parse(invalidData)).toThrow(/required/i);
      });

      it("should reject missing ids field", () => {
        const invalidData = {};
        expect(() => deleteLessonSchema.parse(invalidData)).toThrow();
      });

      it("should reject ids array with empty string", () => {
        const invalidData = { ids: ["lesson-1", ""] };
        expect(() => deleteLessonSchema.parse(invalidData)).toThrow(/required/i);
      });

      it("should reject non-array ids", () => {
        const invalidData = { ids: "lesson-uuid-123" };
        expect(() => deleteLessonSchema.parse(invalidData)).toThrow();
      });

      it("should reject null ids", () => {
        const invalidData = { ids: null };
        expect(() => deleteLessonSchema.parse(invalidData)).toThrow();
      });
    });
  });

  describe("Theory Lesson Scenarios", () => {
    const baseTheoryLesson = {
      training_course_id: "theory-course-uuid",
      start: "2025-03-10T18:00:00.000Z",
      end: "2025-03-10T19:30:00.000Z",
      instructor_id: "theory-instructor-uuid",
      chapter_id: ["chapter-1-grundstoff"],
    };

    it("should validate evening theory lesson", () => {
      expect(() => lessonSchema.parse(baseTheoryLesson)).not.toThrow();
    });

    it("should validate theory lesson with multiple chapters", () => {
      const validData = {
        ...baseTheoryLesson,
        chapter_id: [
          "chapter-1-vorfahrt",
          "chapter-2-verkehrszeichen",
          "chapter-3-grundregeln",
        ],
        description: "Grundstoff Module 1-3",
      };
      expect(() => lessonSchema.parse(validData)).not.toThrow();
    });

    it("should validate theory lesson with many students", () => {
      const validData = {
        ...baseTheoryLesson,
        students_id: Array.from({ length: 30 }, (_, i) => `student-${i + 1}`),
      };
      expect(() => lessonSchema.parse(validData)).not.toThrow();
    });

    it("should validate weekend theory lesson", () => {
      const validData = {
        ...baseTheoryLesson,
        start: "2025-03-15T09:00:00.000Z", // Saturday morning
        end: "2025-03-15T13:00:00.000Z",
        description: "Wochenend-Intensivkurs",
      };
      expect(() => lessonSchema.parse(validData)).not.toThrow();
    });
  });

  describe("Practical Lesson Scenarios", () => {
    const basePracticalLesson = {
      training_course_id: "practical-course-uuid",
      start: "2025-03-12T10:00:00.000Z",
      end: "2025-03-12T11:30:00.000Z",
      instructor_id: "practical-instructor-uuid",
      chapter_id: ["practical-chapter-stadtfahrt"],
    };

    it("should validate single-student practical lesson", () => {
      const validData = {
        ...basePracticalLesson,
        students_id: ["student-learner-uuid"],
        description: "Stadtfahrt Übung",
      };
      expect(() => lessonSchema.parse(validData)).not.toThrow();
    });

    it("should validate special drive lesson (Sonderfahrt)", () => {
      const validData = {
        ...basePracticalLesson,
        chapter_id: ["sonderfahrt-autobahn"],
        description: "Autobahnfahrt - 45 Minuten",
        status: "sonderfahrt",
      };
      expect(() => lessonSchema.parse(validData)).not.toThrow();
    });

    it("should validate night driving lesson (Nachtfahrt)", () => {
      const validData = {
        ...basePracticalLesson,
        start: "2025-03-12T20:00:00.000Z",
        end: "2025-03-12T21:30:00.000Z",
        chapter_id: ["sonderfahrt-nacht"],
        description: "Beleuchtungsfahrt bei Dunkelheit",
      };
      expect(() => lessonSchema.parse(validData)).not.toThrow();
    });

    it("should validate exam preparation lesson", () => {
      const validData = {
        ...basePracticalLesson,
        chapter_id: ["pruefungsvorbereitung"],
        description: "Letzte Übung vor der praktischen Prüfung",
        status: "pruefungsvorbereitung",
      };
      expect(() => lessonSchema.parse(validData)).not.toThrow();
    });
  });

  describe("Status Values", () => {
    const baseLesson = {
      training_course_id: "course-uuid",
      start: "2025-02-10T09:00:00.000Z",
      end: "2025-02-10T11:00:00.000Z",
      instructor_id: "instructor-uuid",
      chapter_id: ["chapter-1"],
    };

    it("should accept various German status values", () => {
      const statuses = [
        "geplant",
        "bestätigt",
        "abgeschlossen",
        "abgesagt",
        "verschoben",
        "in_bearbeitung",
        "ausstehend",
      ];

      for (const status of statuses) {
        const validData = { ...baseLesson, status };
        expect(() => lessonSchema.parse(validData)).not.toThrow();
      }
    });

    it("should accept English status values", () => {
      const statuses = ["planned", "confirmed", "completed", "cancelled", "rescheduled"];

      for (const status of statuses) {
        const validData = { ...baseLesson, status };
        expect(() => lessonSchema.parse(validData)).not.toThrow();
      }
    });
  });
});
