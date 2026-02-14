import { describe, it, expect } from "@jest/globals";
import { z } from "zod";

// Re-create the schemas locally for testing since the middleware doesn't export them directly
// This mirrors the instructorValidationMiddleware.ts implementation

const instructorSchema = z.object({
  first_name: z.string().max(50, "First name cannot exceed 50 characters"),
  last_name: z.string().max(50, "Last name cannot exceed 50 characters"),
  middle_name: z.string().max(50, "Middle name cannot exceed 50 characters").optional(),
  gender: z.string().max(10, "Gender cannot exceed 10 characters").optional(),
  birthday: z.string().max(50, "Birthday cannot exceed 50 characters"),
  email: z.string().email("Invalid email address").max(50, "Email cannot exceed 50 characters"),
  telephone: z.string().max(20, "Telephone cannot exceed 20 characters"),
  address: z.string().max(80, "Address cannot exceed 80 characters"),
  city: z.string().max(30, "City cannot exceed 30 characters"),
  postcode: z.string().max(10, "Postcode cannot exceed 10 characters"),
  salutation: z.string().max(10, "Salutation cannot exceed 10 characters").optional(),
  issue_type: z.string().max(30, "Issue type cannot exceed 30 characters").optional(),
  language: z.string().max(50, "Language cannot exceed 50 characters").optional(),
  additional_info: z.string().max(500, "Additional info cannot exceed 500 characters").optional(),
  country: z.string().max(50, "Country cannot exceed 50 characters"),
  image_id: z.string().max(36, "Image ID cannot exceed 36 characters").optional(),
  branch_id: z.string().optional(),
  classes: z.array(z.string()).optional(),
  vehicles: z.array(z.string()).optional(),
});

const updateInstructorSchema = instructorSchema.partial().extend({
  deleted_at: z.string().optional(),
  archived_at: z.string().optional(),
  availability: z
    .array(
      z.object({
        id: z.string().optional(),
        from_time: z.string().optional(),
        till_time: z.string().optional(),
        is_available: z.boolean().optional(),
      })
    )
    .optional(),
});

describe("Instructor Validation Middleware Schemas", () => {
  describe("instructorSchema (Create Instructor)", () => {
    // Base valid instructor data for reuse
    const baseValidInstructor = {
      first_name: "Klaus",
      last_name: "Schmidt",
      birthday: "1975-08-20",
      email: "klaus.schmidt@fahrschule.de",
      telephone: "+49 171 1234567",
      address: "Hauptstraße 42",
      city: "Berlin",
      postcode: "10115",
      country: "Deutschland",
    };

    describe("Valid Input", () => {
      it("should validate a complete valid instructor with all fields", () => {
        const validData = {
          ...baseValidInstructor,
          middle_name: "Friedrich",
          gender: "Männlich",
          salutation: "Herr",
          issue_type: "Festanstellung",
          language: "Deutsch",
          additional_info: "Spezialisiert auf Motorradausbildung",
          image_id: "image-uuid-123456",
          branch_id: "branch-uuid-789",
          classes: ["class-A", "class-A1", "class-A2", "class-B"],
          vehicles: ["vehicle-1", "vehicle-2", "vehicle-3"],
        };

        expect(() => instructorSchema.parse(validData)).not.toThrow();
      });

      it("should validate with minimum required fields", () => {
        expect(() => instructorSchema.parse(baseValidInstructor)).not.toThrow();
      });

      it("should accept different email formats", () => {
        const emails = [
          "instructor@school.de",
          "klaus.schmidt@fahrschule-berlin.de",
          "k.schmidt+work@company.org",
          "instructor123@driving-school.com",
        ];

        for (const email of emails) {
          const validData = { ...baseValidInstructor, email };
          expect(() => instructorSchema.parse(validData)).not.toThrow();
        }
      });

      it("should accept various phone number formats", () => {
        const phones = [
          "+49 171 1234567",
          "0171-1234567",
          "+49171234567",
          "0049 171 123 4567",
        ];

        for (const telephone of phones) {
          const validData = { ...baseValidInstructor, telephone };
          expect(() => instructorSchema.parse(validData)).not.toThrow();
        }
      });

      it("should accept empty classes array", () => {
        const validData = { ...baseValidInstructor, classes: [] };
        expect(() => instructorSchema.parse(validData)).not.toThrow();
      });

      it("should accept multiple classes", () => {
        const validData = {
          ...baseValidInstructor,
          classes: ["class-A", "class-A1", "class-A2", "class-AM", "class-B", "class-B96", "class-BE"],
        };
        expect(() => instructorSchema.parse(validData)).not.toThrow();
      });

      it("should accept empty vehicles array", () => {
        const validData = { ...baseValidInstructor, vehicles: [] };
        expect(() => instructorSchema.parse(validData)).not.toThrow();
      });

      it("should accept multiple vehicles", () => {
        const validData = {
          ...baseValidInstructor,
          vehicles: ["car-1", "car-2", "motorcycle-1", "motorcycle-2"],
        };
        expect(() => instructorSchema.parse(validData)).not.toThrow();
      });

      it("should accept maximum length first_name (50 chars)", () => {
        const validData = { ...baseValidInstructor, first_name: "K".repeat(50) };
        expect(() => instructorSchema.parse(validData)).not.toThrow();
      });

      it("should accept maximum length last_name (50 chars)", () => {
        const validData = { ...baseValidInstructor, last_name: "S".repeat(50) };
        expect(() => instructorSchema.parse(validData)).not.toThrow();
      });

      it("should accept maximum length country (50 chars)", () => {
        const validData = { ...baseValidInstructor, country: "D".repeat(50) };
        expect(() => instructorSchema.parse(validData)).not.toThrow();
      });

      it("should accept maximum length additional_info (500 chars)", () => {
        const validData = { ...baseValidInstructor, additional_info: "A".repeat(500) };
        expect(() => instructorSchema.parse(validData)).not.toThrow();
      });

      it("should accept maximum length image_id (36 chars)", () => {
        const validData = { ...baseValidInstructor, image_id: "I".repeat(36) };
        expect(() => instructorSchema.parse(validData)).not.toThrow();
      });

      it("should accept various date formats for birthday", () => {
        const birthdays = ["1975-08-20", "20.08.1975", "1975/08/20", "Aug 20, 1975"];

        for (const birthday of birthdays) {
          const validData = { ...baseValidInstructor, birthday };
          expect(() => instructorSchema.parse(validData)).not.toThrow();
        }
      });

      it("should accept German gender values", () => {
        const genders = ["Männlich", "Weiblich", "Divers"];

        for (const gender of genders) {
          const validData = { ...baseValidInstructor, gender };
          expect(() => instructorSchema.parse(validData)).not.toThrow();
        }
      });

      it("should accept German salutation values", () => {
        const salutations = ["Herr", "Frau", "Dr.", "Prof."];

        for (const salutation of salutations) {
          const validData = { ...baseValidInstructor, salutation };
          expect(() => instructorSchema.parse(validData)).not.toThrow();
        }
      });
    });

    describe("Invalid Input - Missing Required Fields", () => {
      it("should reject missing first_name", () => {
        const { first_name, ...invalidData } = baseValidInstructor;
        expect(() => instructorSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing last_name", () => {
        const { last_name, ...invalidData } = baseValidInstructor;
        expect(() => instructorSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing birthday", () => {
        const { birthday, ...invalidData } = baseValidInstructor;
        expect(() => instructorSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing email", () => {
        const { email, ...invalidData } = baseValidInstructor;
        expect(() => instructorSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing telephone", () => {
        const { telephone, ...invalidData } = baseValidInstructor;
        expect(() => instructorSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing address", () => {
        const { address, ...invalidData } = baseValidInstructor;
        expect(() => instructorSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing city", () => {
        const { city, ...invalidData } = baseValidInstructor;
        expect(() => instructorSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing postcode", () => {
        const { postcode, ...invalidData } = baseValidInstructor;
        expect(() => instructorSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing country", () => {
        const { country, ...invalidData } = baseValidInstructor;
        expect(() => instructorSchema.parse(invalidData)).toThrow();
      });
    });

    describe("Invalid Input - Field Length Validation", () => {
      it("should reject first_name exceeding 50 characters", () => {
        const invalidData = { ...baseValidInstructor, first_name: "F".repeat(51) };
        expect(() => instructorSchema.parse(invalidData)).toThrow(/50/);
      });

      it("should reject last_name exceeding 50 characters", () => {
        const invalidData = { ...baseValidInstructor, last_name: "L".repeat(51) };
        expect(() => instructorSchema.parse(invalidData)).toThrow(/50/);
      });

      it("should reject middle_name exceeding 50 characters", () => {
        const invalidData = { ...baseValidInstructor, middle_name: "M".repeat(51) };
        expect(() => instructorSchema.parse(invalidData)).toThrow(/50/);
      });

      it("should reject gender exceeding 10 characters", () => {
        const invalidData = { ...baseValidInstructor, gender: "G".repeat(11) };
        expect(() => instructorSchema.parse(invalidData)).toThrow(/10/);
      });

      it("should reject birthday exceeding 50 characters", () => {
        const invalidData = { ...baseValidInstructor, birthday: "B".repeat(51) };
        expect(() => instructorSchema.parse(invalidData)).toThrow(/50/);
      });

      it("should reject email exceeding 50 characters", () => {
        const invalidData = {
          ...baseValidInstructor,
          email: "a".repeat(40) + "@example.com", // 52 chars
        };
        expect(() => instructorSchema.parse(invalidData)).toThrow(/50/);
      });

      it("should reject telephone exceeding 20 characters", () => {
        const invalidData = { ...baseValidInstructor, telephone: "1".repeat(21) };
        expect(() => instructorSchema.parse(invalidData)).toThrow(/20/);
      });

      it("should reject address exceeding 80 characters", () => {
        const invalidData = { ...baseValidInstructor, address: "A".repeat(81) };
        expect(() => instructorSchema.parse(invalidData)).toThrow(/80/);
      });

      it("should reject city exceeding 30 characters", () => {
        const invalidData = { ...baseValidInstructor, city: "C".repeat(31) };
        expect(() => instructorSchema.parse(invalidData)).toThrow(/30/);
      });

      it("should reject postcode exceeding 10 characters", () => {
        const invalidData = { ...baseValidInstructor, postcode: "P".repeat(11) };
        expect(() => instructorSchema.parse(invalidData)).toThrow(/10/);
      });

      it("should reject salutation exceeding 10 characters", () => {
        const invalidData = { ...baseValidInstructor, salutation: "S".repeat(11) };
        expect(() => instructorSchema.parse(invalidData)).toThrow(/10/);
      });

      it("should reject issue_type exceeding 30 characters", () => {
        const invalidData = { ...baseValidInstructor, issue_type: "I".repeat(31) };
        expect(() => instructorSchema.parse(invalidData)).toThrow(/30/);
      });

      it("should reject language exceeding 50 characters", () => {
        const invalidData = { ...baseValidInstructor, language: "L".repeat(51) };
        expect(() => instructorSchema.parse(invalidData)).toThrow(/50/);
      });

      it("should reject additional_info exceeding 500 characters", () => {
        const invalidData = { ...baseValidInstructor, additional_info: "A".repeat(501) };
        expect(() => instructorSchema.parse(invalidData)).toThrow(/500/);
      });

      it("should reject country exceeding 50 characters", () => {
        const invalidData = { ...baseValidInstructor, country: "C".repeat(51) };
        expect(() => instructorSchema.parse(invalidData)).toThrow(/50/);
      });

      it("should reject image_id exceeding 36 characters", () => {
        const invalidData = { ...baseValidInstructor, image_id: "I".repeat(37) };
        expect(() => instructorSchema.parse(invalidData)).toThrow(/36/);
      });
    });

    describe("Invalid Input - Email Validation", () => {
      it("should reject invalid email format without @", () => {
        const invalidData = { ...baseValidInstructor, email: "invalidemail.com" };
        expect(() => instructorSchema.parse(invalidData)).toThrow(/email/i);
      });

      it("should reject invalid email format without domain", () => {
        const invalidData = { ...baseValidInstructor, email: "user@" };
        expect(() => instructorSchema.parse(invalidData)).toThrow(/email/i);
      });

      it("should reject invalid email format without username", () => {
        const invalidData = { ...baseValidInstructor, email: "@example.com" };
        expect(() => instructorSchema.parse(invalidData)).toThrow(/email/i);
      });

      it("should reject email with spaces", () => {
        const invalidData = { ...baseValidInstructor, email: "user name@example.com" };
        expect(() => instructorSchema.parse(invalidData)).toThrow(/email/i);
      });

      it("should reject empty email string", () => {
        const invalidData = { ...baseValidInstructor, email: "" };
        expect(() => instructorSchema.parse(invalidData)).toThrow(/email/i);
      });
    });

    describe("Edge Cases", () => {
      it("should handle empty object", () => {
        expect(() => instructorSchema.parse({})).toThrow();
      });

      it("should handle null input", () => {
        expect(() => instructorSchema.parse(null)).toThrow();
      });

      it("should handle undefined input", () => {
        expect(() => instructorSchema.parse(undefined)).toThrow();
      });

      it("should accept non-array classes (rejects)", () => {
        const invalidData = { ...baseValidInstructor, classes: "class-A" };
        expect(() => instructorSchema.parse(invalidData)).toThrow();
      });

      it("should accept non-array vehicles (rejects)", () => {
        const invalidData = { ...baseValidInstructor, vehicles: "vehicle-1" };
        expect(() => instructorSchema.parse(invalidData)).toThrow();
      });

      it("should accept whitespace-only first_name (schema does not trim)", () => {
        const validData = { ...baseValidInstructor, first_name: "   " };
        expect(() => instructorSchema.parse(validData)).not.toThrow();
      });
    });
  });

  describe("updateInstructorSchema", () => {
    describe("Valid Input", () => {
      it("should validate empty update (all fields optional)", () => {
        const validData = {};
        expect(() => updateInstructorSchema.parse(validData)).not.toThrow();
      });

      it("should validate partial update with only first_name", () => {
        const validData = { first_name: "Maximilian" };
        expect(() => updateInstructorSchema.parse(validData)).not.toThrow();
      });

      it("should validate partial update with only email", () => {
        const validData = { email: "new.email@fahrschule.de" };
        expect(() => updateInstructorSchema.parse(validData)).not.toThrow();
      });

      it("should validate update with deleted_at for soft delete", () => {
        const validData = { deleted_at: "2025-02-15T10:00:00.000Z" };
        expect(() => updateInstructorSchema.parse(validData)).not.toThrow();
      });

      it("should validate update with archived_at", () => {
        const validData = { archived_at: "2025-02-15T10:00:00.000Z" };
        expect(() => updateInstructorSchema.parse(validData)).not.toThrow();
      });

      it("should validate update with availability array", () => {
        const validData = {
          availability: [
            { id: "avail-1", from_time: "08:00", till_time: "17:00", is_available: true },
            { id: "avail-2", from_time: "18:00", till_time: "21:00", is_available: true },
          ],
        };
        expect(() => updateInstructorSchema.parse(validData)).not.toThrow();
      });

      it("should validate update with empty availability array", () => {
        const validData = { availability: [] };
        expect(() => updateInstructorSchema.parse(validData)).not.toThrow();
      });

      it("should validate update with partial availability entry", () => {
        const validData = {
          availability: [{ from_time: "09:00", till_time: "12:00" }],
        };
        expect(() => updateInstructorSchema.parse(validData)).not.toThrow();
      });

      it("should validate update with availability is_available false", () => {
        const validData = {
          availability: [{ id: "avail-3", is_available: false }],
        };
        expect(() => updateInstructorSchema.parse(validData)).not.toThrow();
      });

      it("should validate update with classes reassignment", () => {
        const validData = { classes: ["class-B", "class-BE", "class-C"] };
        expect(() => updateInstructorSchema.parse(validData)).not.toThrow();
      });

      it("should validate update with vehicles reassignment", () => {
        const validData = { vehicles: ["vehicle-new-1", "vehicle-new-2"] };
        expect(() => updateInstructorSchema.parse(validData)).not.toThrow();
      });

      it("should validate comprehensive update", () => {
        const validData = {
          first_name: "Updated Klaus",
          last_name: "Updated Schmidt",
          email: "updated@fahrschule.de",
          telephone: "+49 172 9999999",
          additional_info: "Now certified for all motorcycle classes",
          classes: ["class-A", "class-A2", "class-B"],
          vehicles: ["bike-1", "car-1"],
          availability: [
            { from_time: "07:00", till_time: "15:00", is_available: true },
          ],
        };
        expect(() => updateInstructorSchema.parse(validData)).not.toThrow();
      });

      it("should validate update clearing optional fields", () => {
        const validData = { additional_info: "" };
        expect(() => updateInstructorSchema.parse(validData)).not.toThrow();
      });
    });

    describe("Invalid Input", () => {
      it("should reject invalid email format in update", () => {
        const invalidData = { email: "not-an-email" };
        expect(() => updateInstructorSchema.parse(invalidData)).toThrow(/email/i);
      });

      it("should reject first_name exceeding 50 characters in update", () => {
        const invalidData = { first_name: "F".repeat(51) };
        expect(() => updateInstructorSchema.parse(invalidData)).toThrow(/50/);
      });

      it("should reject additional_info exceeding 500 characters in update", () => {
        const invalidData = { additional_info: "A".repeat(501) };
        expect(() => updateInstructorSchema.parse(invalidData)).toThrow(/500/);
      });

      it("should reject non-boolean is_available in availability", () => {
        const invalidData = {
          availability: [{ is_available: "yes" }],
        };
        expect(() => updateInstructorSchema.parse(invalidData)).toThrow();
      });

      it("should reject non-array availability", () => {
        const invalidData = { availability: "not-an-array" };
        expect(() => updateInstructorSchema.parse(invalidData)).toThrow();
      });
    });

    describe("Availability Slot Scenarios", () => {
      it("should validate weekday morning availability", () => {
        const validData = {
          availability: [
            { id: "mon-am", from_time: "08:00", till_time: "12:00", is_available: true },
          ],
        };
        expect(() => updateInstructorSchema.parse(validData)).not.toThrow();
      });

      it("should validate weekday afternoon availability", () => {
        const validData = {
          availability: [
            { id: "mon-pm", from_time: "13:00", till_time: "18:00", is_available: true },
          ],
        };
        expect(() => updateInstructorSchema.parse(validData)).not.toThrow();
      });

      it("should validate evening availability for theory lessons", () => {
        const validData = {
          availability: [
            { id: "tue-eve", from_time: "18:00", till_time: "21:00", is_available: true },
          ],
        };
        expect(() => updateInstructorSchema.parse(validData)).not.toThrow();
      });

      it("should validate full day availability", () => {
        const validData = {
          availability: [
            { id: "wed-full", from_time: "07:00", till_time: "20:00", is_available: true },
          ],
        };
        expect(() => updateInstructorSchema.parse(validData)).not.toThrow();
      });

      it("should validate blocked time slot", () => {
        const validData = {
          availability: [
            { id: "thu-blocked", from_time: "09:00", till_time: "10:00", is_available: false },
          ],
        };
        expect(() => updateInstructorSchema.parse(validData)).not.toThrow();
      });

      it("should validate multiple availability slots", () => {
        const validData = {
          availability: [
            { id: "slot-1", from_time: "08:00", till_time: "12:00", is_available: true },
            { id: "slot-2", from_time: "12:00", till_time: "13:00", is_available: false }, // Lunch break
            { id: "slot-3", from_time: "13:00", till_time: "17:00", is_available: true },
            { id: "slot-4", from_time: "18:00", till_time: "20:00", is_available: true }, // Evening theory
          ],
        };
        expect(() => updateInstructorSchema.parse(validData)).not.toThrow();
      });
    });
  });

  describe("German Driving School Instructor Scenarios", () => {
    const baseInstructor = {
      first_name: "Hans",
      last_name: "Müller",
      birthday: "1980-05-15",
      email: "hans.mueller@fahrschule.de",
      telephone: "+49 30 12345678",
      address: "Fahrschulstraße 1",
      city: "Berlin",
      postcode: "10115",
      country: "Deutschland",
    };

    it("should validate motorcycle instructor", () => {
      const validData = {
        ...baseInstructor,
        additional_info: "Motorrad-Fahrlehrer mit 15 Jahren Erfahrung",
        classes: ["class-A", "class-A1", "class-A2", "class-AM"],
        vehicles: ["motorcycle-honda-1", "motorcycle-bmw-1"],
      };
      expect(() => instructorSchema.parse(validData)).not.toThrow();
    });

    it("should validate car instructor", () => {
      const validData = {
        ...baseInstructor,
        additional_info: "PKW-Fahrlehrer",
        classes: ["class-B", "class-B96", "class-BE"],
        vehicles: ["car-vw-golf", "car-vw-polo"],
      };
      expect(() => instructorSchema.parse(validData)).not.toThrow();
    });

    it("should validate truck instructor", () => {
      const validData = {
        ...baseInstructor,
        additional_info: "LKW-Fahrlehrer mit ADR-Berechtigung",
        classes: ["class-C", "class-CE", "class-C1", "class-C1E"],
        vehicles: ["truck-1", "truck-trailer-1"],
      };
      expect(() => instructorSchema.parse(validData)).not.toThrow();
    });

    it("should validate bus instructor", () => {
      const validData = {
        ...baseInstructor,
        additional_info: "Busfahrlehrer",
        classes: ["class-D", "class-DE", "class-D1", "class-D1E"],
        vehicles: ["bus-1", "bus-2"],
      };
      expect(() => instructorSchema.parse(validData)).not.toThrow();
    });

    it("should validate multi-class instructor", () => {
      const validData = {
        ...baseInstructor,
        additional_info: "Allround-Fahrlehrer für PKW und Motorrad",
        classes: ["class-A", "class-A1", "class-A2", "class-B", "class-B96", "class-BE"],
        vehicles: ["motorcycle-1", "car-1", "car-2"],
      };
      expect(() => instructorSchema.parse(validData)).not.toThrow();
    });

    it("should accept German special characters in names", () => {
      const validData = {
        ...baseInstructor,
        first_name: "Jörg",
        last_name: "Größmann",
        middle_name: "Günther",
        city: "Köln",
      };
      expect(() => instructorSchema.parse(validData)).not.toThrow();
    });

    it("should accept German address formats", () => {
      const validData = {
        ...baseInstructor,
        address: "Königsallee 100a",
        city: "Düsseldorf",
        postcode: "40212",
      };
      expect(() => instructorSchema.parse(validData)).not.toThrow();
    });
  });

  describe("Branch and Image ID Validation", () => {
    const baseInstructor = {
      first_name: "Test",
      last_name: "Instructor",
      birthday: "1985-01-01",
      email: "test@fahrschule.de",
      telephone: "+49 123 456789",
      address: "Test Straße 1",
      city: "Berlin",
      postcode: "10115",
      country: "Deutschland",
    };

    it("should accept valid UUID-style branch_id", () => {
      const validData = {
        ...baseInstructor,
        branch_id: "550e8400-e29b-41d4-a716-446655440000",
      };
      expect(() => instructorSchema.parse(validData)).not.toThrow();
    });

    it("should accept valid UUID-style image_id", () => {
      const validData = {
        ...baseInstructor,
        image_id: "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
      };
      expect(() => instructorSchema.parse(validData)).not.toThrow();
    });

    it("should accept short branch_id", () => {
      const validData = {
        ...baseInstructor,
        branch_id: "branch-1",
      };
      expect(() => instructorSchema.parse(validData)).not.toThrow();
    });

    it("should accept empty branch_id string", () => {
      const validData = {
        ...baseInstructor,
        branch_id: "",
      };
      expect(() => instructorSchema.parse(validData)).not.toThrow();
    });
  });
});
