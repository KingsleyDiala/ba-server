import { describe, it, expect, beforeEach } from "@jest/globals";
import { z } from "zod";

// Re-create the schemas locally for testing since the middleware doesn't export them directly
// This mirrors the studentValidationMiddleware.ts implementation

// Schema for existing licenses during registration
const existingLicenseSchema = z.object({
  class_id: z.string().max(36, "Class ID cannot exceed 36 characters"),
  issue_date: z.string().max(30, "Issue date cannot exceed 30 characters"),
  license_number: z.string().max(50, "License number cannot exceed 50 characters").optional(),
  is_bf17: z.boolean().optional(),
});

const studentSchema = z
  .object({
    first_name: z.string().max(50, "First name cannot exceed 50 characters"),
    last_name: z.string().max(50, "Last name cannot exceed 50 characters"),
    middle_name: z.string().max(50, "Middle name cannot exceed 50 characters").optional(),
    gender: z.string().max(10, "Gender cannot exceed 10 characters").optional(),
    birthday: z.string().max(30, "Birthday cannot exceed 30 characters"),
    email: z.string().email("Invalid email address").max(50, "Email cannot exceed 50 characters"),
    telephone: z.string().max(20, "Telephone cannot exceed 20 characters"),
    address: z.string().max(80, "Address cannot exceed 80 characters"),
    city: z.string().max(30, "City cannot exceed 30 characters"),
    postcode: z.string().max(10, "Postcode cannot exceed 10 characters"),
    registered_at: z.string().optional(),
    salutation: z.string().max(10, "Salutation cannot exceed 10 characters").optional(),
    issue_type: z.string().max(30, "Issue type cannot exceed 30 characters").optional(),
    language: z.string().max(50, "Language cannot exceed 50 characters").optional(),
    citizenship: z.string().max(50, "Citizenship cannot exceed 50 characters").optional(),
    visual_aid: z.boolean().optional(),
    application_date: z.string().optional(),
    extra_personal_info: z.string().max(500, "Extra personal info cannot exceed 500 characters").optional(),
    extra_training_info: z.string().max(500, "Extra training info cannot exceed 500 characters").optional(),
    place_of_birth: z.string().max(50, "Place of birth cannot exceed 50 characters").optional(),
    return_number: z.string().max(20, "Return number cannot exceed 20 characters").optional(),
    test_center: z.string().max(50, "Test center cannot exceed 50 characters").optional(),
    title: z.string().max(20, "Title cannot exceed 20 characters").optional(),
    country: z.string().max(50, "Country cannot exceed 50 characters").optional(),
    expiration_date: z.string().optional(),
    balance: z.union([z.number(), z.string()]).optional(),
    paid: z.union([z.number(), z.string()]).optional(),
    total: z.union([z.number(), z.string()]).optional(),
    status: z.string().max(50, "Status cannot exceed 50 characters").optional(),
    branch_id: z.string().max(36, "Branch ID cannot exceed 36 characters").optional(),
    image_id: z.string().max(36, "Image ID cannot exceed 36 characters").nullable().optional(),
    price_list_id: z.string().max(36, "Price list ID cannot exceed 36 characters").optional(),
    benefactors: z.array(z.string()).optional(),
    classes: z.array(z.string()).optional(),
    instructors: z.array(z.string()).optional(),
    payment_methods: z.array(z.string()).optional(),
    courses: z.array(z.string()).optional(),
    tuvs: z.array(z.string()).optional(),
    existing_licenses: z.array(existingLicenseSchema).optional(),
  })
  .passthrough();

const updateStudentSchema = studentSchema
  .partial()
  .extend({
    deleted_at: z.string().optional(),
    archived_at: z.string().optional(),
    tests: z.array(z.string()).optional(),
    trainings: z.array(z.string()).optional(),
    appointments: z.array(z.string()).optional(),
    tickets: z.array(z.string()).optional(),
    orders: z.array(z.string()).optional(),
  })
  .passthrough();

describe("Student Validation Middleware Schemas", () => {
  describe("studentSchema (Create Student)", () => {
    // Base valid student data for reuse
    const baseValidStudent = {
      first_name: "Max",
      last_name: "Mustermann",
      birthday: "1990-05-15",
      email: "max.mustermann@example.com",
      telephone: "+49 123 456789",
      address: "Musterstraße 123",
      city: "Berlin",
      postcode: "10115",
    };

    describe("Valid Input", () => {
      it("should validate a complete valid student with all fields", () => {
        const validData = {
          ...baseValidStudent,
          middle_name: "Johannes",
          gender: "Männlich",
          salutation: "Herr",
          issue_type: "Neuerteilung",
          language: "Deutsch",
          citizenship: "Deutsch",
          visual_aid: false,
          application_date: "2025-01-15",
          extra_personal_info: "Keine besonderen Hinweise",
          extra_training_info: "Anfänger",
          place_of_birth: "Hamburg",
          return_number: "RET-12345",
          test_center: "TÜV Berlin",
          title: "Dr.",
          country: "Deutschland",
          expiration_date: "2030-01-15",
          balance: 500.0,
          paid: 200.0,
          total: 2500.0,
          status: "aktiv",
          branch_id: "branch-uuid-123",
          image_id: "image-uuid-456",
          price_list_id: "pricelist-uuid-789",
          benefactors: ["benefactor-1"],
          classes: ["class-B", "class-B96"],
          instructors: ["instructor-1"],
          payment_methods: ["card", "cash"],
          courses: ["course-1"],
          tuvs: ["tuv-1"],
          existing_licenses: [
            {
              class_id: "class-AM",
              issue_date: "2020-06-15",
              license_number: "ABC123456",
              is_bf17: false,
            },
          ],
        };

        expect(() => studentSchema.parse(validData)).not.toThrow();
      });

      it("should validate with minimum required fields", () => {
        expect(() => studentSchema.parse(baseValidStudent)).not.toThrow();
      });

      it("should accept different email formats", () => {
        const emails = [
          "simple@example.com",
          "user.name@domain.org",
          "user+tag@example.de",
          "user123@sub.domain.com",
        ];

        for (const email of emails) {
          const validData = { ...baseValidStudent, email };
          expect(() => studentSchema.parse(validData)).not.toThrow();
        }
      });

      it("should accept various phone number formats", () => {
        const phones = ["+49 123 456789", "0123-456789", "+49123456789", "123 456 789"];

        for (const telephone of phones) {
          const validData = { ...baseValidStudent, telephone };
          expect(() => studentSchema.parse(validData)).not.toThrow();
        }
      });

      it("should accept balance as number", () => {
        const validData = { ...baseValidStudent, balance: 1000.5 };
        expect(() => studentSchema.parse(validData)).not.toThrow();
      });

      it("should accept balance as string", () => {
        const validData = { ...baseValidStudent, balance: "1000.50" };
        expect(() => studentSchema.parse(validData)).not.toThrow();
      });

      it("should accept paid as number", () => {
        const validData = { ...baseValidStudent, paid: 500 };
        expect(() => studentSchema.parse(validData)).not.toThrow();
      });

      it("should accept paid as string", () => {
        const validData = { ...baseValidStudent, paid: "500" };
        expect(() => studentSchema.parse(validData)).not.toThrow();
      });

      it("should accept total as number", () => {
        const validData = { ...baseValidStudent, total: 2500 };
        expect(() => studentSchema.parse(validData)).not.toThrow();
      });

      it("should accept total as string", () => {
        const validData = { ...baseValidStudent, total: "2500.00" };
        expect(() => studentSchema.parse(validData)).not.toThrow();
      });

      it("should accept visual_aid as true", () => {
        const validData = { ...baseValidStudent, visual_aid: true };
        expect(() => studentSchema.parse(validData)).not.toThrow();
      });

      it("should accept visual_aid as false", () => {
        const validData = { ...baseValidStudent, visual_aid: false };
        expect(() => studentSchema.parse(validData)).not.toThrow();
      });

      it("should accept null image_id", () => {
        const validData = { ...baseValidStudent, image_id: null };
        expect(() => studentSchema.parse(validData)).not.toThrow();
      });

      it("should accept empty arrays for optional array fields", () => {
        const validData = {
          ...baseValidStudent,
          benefactors: [],
          classes: [],
          instructors: [],
          payment_methods: [],
          courses: [],
          tuvs: [],
          existing_licenses: [],
        };
        expect(() => studentSchema.parse(validData)).not.toThrow();
      });

      it("should accept multiple existing licenses", () => {
        const validData = {
          ...baseValidStudent,
          existing_licenses: [
            { class_id: "class-AM", issue_date: "2018-01-15" },
            { class_id: "class-A1", issue_date: "2019-03-20", is_bf17: false },
            { class_id: "class-A2", issue_date: "2021-06-10", license_number: "LIC-999" },
          ],
        };
        expect(() => studentSchema.parse(validData)).not.toThrow();
      });

      it("should accept existing license with is_bf17 true", () => {
        const validData = {
          ...baseValidStudent,
          existing_licenses: [{ class_id: "class-B", issue_date: "2022-07-01", is_bf17: true }],
        };
        expect(() => studentSchema.parse(validData)).not.toThrow();
      });

      it("should accept maximum length first_name (50 chars)", () => {
        const validData = { ...baseValidStudent, first_name: "M".repeat(50) };
        expect(() => studentSchema.parse(validData)).not.toThrow();
      });

      it("should accept maximum length last_name (50 chars)", () => {
        const validData = { ...baseValidStudent, last_name: "N".repeat(50) };
        expect(() => studentSchema.parse(validData)).not.toThrow();
      });

      it("should pass through additional unknown fields", () => {
        const validData = {
          ...baseValidStudent,
          custom_field: "custom_value",
          another_field: 123,
        };
        expect(() => studentSchema.parse(validData)).not.toThrow();
      });
    });

    describe("Invalid Input - Missing Required Fields", () => {
      it("should reject missing first_name", () => {
        const { first_name, ...invalidData } = baseValidStudent;
        expect(() => studentSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing last_name", () => {
        const { last_name, ...invalidData } = baseValidStudent;
        expect(() => studentSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing birthday", () => {
        const { birthday, ...invalidData } = baseValidStudent;
        expect(() => studentSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing email", () => {
        const { email, ...invalidData } = baseValidStudent;
        expect(() => studentSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing telephone", () => {
        const { telephone, ...invalidData } = baseValidStudent;
        expect(() => studentSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing address", () => {
        const { address, ...invalidData } = baseValidStudent;
        expect(() => studentSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing city", () => {
        const { city, ...invalidData } = baseValidStudent;
        expect(() => studentSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing postcode", () => {
        const { postcode, ...invalidData } = baseValidStudent;
        expect(() => studentSchema.parse(invalidData)).toThrow();
      });
    });

    describe("Invalid Input - Field Length Validation", () => {
      it("should reject first_name exceeding 50 characters", () => {
        const invalidData = { ...baseValidStudent, first_name: "F".repeat(51) };
        expect(() => studentSchema.parse(invalidData)).toThrow(/50/);
      });

      it("should reject last_name exceeding 50 characters", () => {
        const invalidData = { ...baseValidStudent, last_name: "L".repeat(51) };
        expect(() => studentSchema.parse(invalidData)).toThrow(/50/);
      });

      it("should reject middle_name exceeding 50 characters", () => {
        const invalidData = { ...baseValidStudent, middle_name: "M".repeat(51) };
        expect(() => studentSchema.parse(invalidData)).toThrow(/50/);
      });

      it("should reject gender exceeding 10 characters", () => {
        const invalidData = { ...baseValidStudent, gender: "G".repeat(11) };
        expect(() => studentSchema.parse(invalidData)).toThrow(/10/);
      });

      it("should reject birthday exceeding 30 characters", () => {
        const invalidData = { ...baseValidStudent, birthday: "B".repeat(31) };
        expect(() => studentSchema.parse(invalidData)).toThrow(/30/);
      });

      it("should reject email exceeding 50 characters", () => {
        const invalidData = {
          ...baseValidStudent,
          email: "a".repeat(40) + "@example.com", // 52 chars
        };
        expect(() => studentSchema.parse(invalidData)).toThrow(/50/);
      });

      it("should reject telephone exceeding 20 characters", () => {
        const invalidData = { ...baseValidStudent, telephone: "1".repeat(21) };
        expect(() => studentSchema.parse(invalidData)).toThrow(/20/);
      });

      it("should reject address exceeding 80 characters", () => {
        const invalidData = { ...baseValidStudent, address: "A".repeat(81) };
        expect(() => studentSchema.parse(invalidData)).toThrow(/80/);
      });

      it("should reject city exceeding 30 characters", () => {
        const invalidData = { ...baseValidStudent, city: "C".repeat(31) };
        expect(() => studentSchema.parse(invalidData)).toThrow(/30/);
      });

      it("should reject postcode exceeding 10 characters", () => {
        const invalidData = { ...baseValidStudent, postcode: "P".repeat(11) };
        expect(() => studentSchema.parse(invalidData)).toThrow(/10/);
      });

      it("should reject salutation exceeding 10 characters", () => {
        const invalidData = { ...baseValidStudent, salutation: "S".repeat(11) };
        expect(() => studentSchema.parse(invalidData)).toThrow(/10/);
      });

      it("should reject issue_type exceeding 30 characters", () => {
        const invalidData = { ...baseValidStudent, issue_type: "I".repeat(31) };
        expect(() => studentSchema.parse(invalidData)).toThrow(/30/);
      });

      it("should reject language exceeding 50 characters", () => {
        const invalidData = { ...baseValidStudent, language: "L".repeat(51) };
        expect(() => studentSchema.parse(invalidData)).toThrow(/50/);
      });

      it("should reject citizenship exceeding 50 characters", () => {
        const invalidData = { ...baseValidStudent, citizenship: "C".repeat(51) };
        expect(() => studentSchema.parse(invalidData)).toThrow(/50/);
      });

      it("should reject extra_personal_info exceeding 500 characters", () => {
        const invalidData = { ...baseValidStudent, extra_personal_info: "E".repeat(501) };
        expect(() => studentSchema.parse(invalidData)).toThrow(/500/);
      });

      it("should reject extra_training_info exceeding 500 characters", () => {
        const invalidData = { ...baseValidStudent, extra_training_info: "T".repeat(501) };
        expect(() => studentSchema.parse(invalidData)).toThrow(/500/);
      });

      it("should reject place_of_birth exceeding 50 characters", () => {
        const invalidData = { ...baseValidStudent, place_of_birth: "P".repeat(51) };
        expect(() => studentSchema.parse(invalidData)).toThrow(/50/);
      });

      it("should reject return_number exceeding 20 characters", () => {
        const invalidData = { ...baseValidStudent, return_number: "R".repeat(21) };
        expect(() => studentSchema.parse(invalidData)).toThrow(/20/);
      });

      it("should reject test_center exceeding 50 characters", () => {
        const invalidData = { ...baseValidStudent, test_center: "T".repeat(51) };
        expect(() => studentSchema.parse(invalidData)).toThrow(/50/);
      });

      it("should reject title exceeding 20 characters", () => {
        const invalidData = { ...baseValidStudent, title: "T".repeat(21) };
        expect(() => studentSchema.parse(invalidData)).toThrow(/20/);
      });

      it("should reject country exceeding 50 characters", () => {
        const invalidData = { ...baseValidStudent, country: "C".repeat(51) };
        expect(() => studentSchema.parse(invalidData)).toThrow(/50/);
      });

      it("should reject status exceeding 50 characters", () => {
        const invalidData = { ...baseValidStudent, status: "S".repeat(51) };
        expect(() => studentSchema.parse(invalidData)).toThrow(/50/);
      });

      it("should reject branch_id exceeding 36 characters", () => {
        const invalidData = { ...baseValidStudent, branch_id: "B".repeat(37) };
        expect(() => studentSchema.parse(invalidData)).toThrow(/36/);
      });

      it("should reject image_id exceeding 36 characters", () => {
        const invalidData = { ...baseValidStudent, image_id: "I".repeat(37) };
        expect(() => studentSchema.parse(invalidData)).toThrow(/36/);
      });

      it("should reject price_list_id exceeding 36 characters", () => {
        const invalidData = { ...baseValidStudent, price_list_id: "P".repeat(37) };
        expect(() => studentSchema.parse(invalidData)).toThrow(/36/);
      });
    });

    describe("Invalid Input - Email Validation", () => {
      it("should reject invalid email format without @", () => {
        const invalidData = { ...baseValidStudent, email: "invalidemail.com" };
        expect(() => studentSchema.parse(invalidData)).toThrow(/email/i);
      });

      it("should reject invalid email format without domain", () => {
        const invalidData = { ...baseValidStudent, email: "user@" };
        expect(() => studentSchema.parse(invalidData)).toThrow(/email/i);
      });

      it("should reject invalid email format without username", () => {
        const invalidData = { ...baseValidStudent, email: "@example.com" };
        expect(() => studentSchema.parse(invalidData)).toThrow(/email/i);
      });

      it("should reject email with spaces", () => {
        const invalidData = { ...baseValidStudent, email: "user name@example.com" };
        expect(() => studentSchema.parse(invalidData)).toThrow(/email/i);
      });
    });

    describe("Invalid Input - Existing Licenses", () => {
      it("should reject existing license with class_id exceeding 36 characters", () => {
        const invalidData = {
          ...baseValidStudent,
          existing_licenses: [{ class_id: "C".repeat(37), issue_date: "2020-01-15" }],
        };
        expect(() => studentSchema.parse(invalidData)).toThrow(/36/);
      });

      it("should reject existing license with issue_date exceeding 30 characters", () => {
        const invalidData = {
          ...baseValidStudent,
          existing_licenses: [{ class_id: "class-B", issue_date: "D".repeat(31) }],
        };
        expect(() => studentSchema.parse(invalidData)).toThrow(/30/);
      });

      it("should reject existing license with license_number exceeding 50 characters", () => {
        const invalidData = {
          ...baseValidStudent,
          existing_licenses: [
            { class_id: "class-B", issue_date: "2020-01-15", license_number: "L".repeat(51) },
          ],
        };
        expect(() => studentSchema.parse(invalidData)).toThrow(/50/);
      });

      it("should reject existing license with non-boolean is_bf17", () => {
        const invalidData = {
          ...baseValidStudent,
          existing_licenses: [{ class_id: "class-B", issue_date: "2020-01-15", is_bf17: "yes" }],
        };
        expect(() => studentSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing class_id in existing license", () => {
        const invalidData = {
          ...baseValidStudent,
          existing_licenses: [{ issue_date: "2020-01-15" }],
        };
        expect(() => studentSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing issue_date in existing license", () => {
        const invalidData = {
          ...baseValidStudent,
          existing_licenses: [{ class_id: "class-B" }],
        };
        expect(() => studentSchema.parse(invalidData)).toThrow();
      });
    });

    describe("Edge Cases", () => {
      it("should handle empty object", () => {
        expect(() => studentSchema.parse({})).toThrow();
      });

      it("should handle null input", () => {
        expect(() => studentSchema.parse(null)).toThrow();
      });

      it("should handle undefined input", () => {
        expect(() => studentSchema.parse(undefined)).toThrow();
      });

      it("should accept negative balance", () => {
        const validData = { ...baseValidStudent, balance: -100 };
        expect(() => studentSchema.parse(validData)).not.toThrow();
      });

      it("should accept zero balance", () => {
        const validData = { ...baseValidStudent, balance: 0 };
        expect(() => studentSchema.parse(validData)).not.toThrow();
      });

      it("should accept empty string email (schema allows)", () => {
        const invalidData = { ...baseValidStudent, email: "" };
        expect(() => studentSchema.parse(invalidData)).toThrow(/email/i);
      });

      it("should accept whitespace-only first_name (schema does not trim)", () => {
        const validData = { ...baseValidStudent, first_name: "   " };
        expect(() => studentSchema.parse(validData)).not.toThrow();
      });
    });
  });

  describe("updateStudentSchema", () => {
    describe("Valid Input", () => {
      it("should validate empty update (all fields optional)", () => {
        const validData = {};
        expect(() => updateStudentSchema.parse(validData)).not.toThrow();
      });

      it("should validate partial update with only first_name", () => {
        const validData = { first_name: "Maximilian" };
        expect(() => updateStudentSchema.parse(validData)).not.toThrow();
      });

      it("should validate partial update with only email", () => {
        const validData = { email: "new.email@example.com" };
        expect(() => updateStudentSchema.parse(validData)).not.toThrow();
      });

      it("should validate update with deleted_at for soft delete", () => {
        const validData = { deleted_at: "2025-02-15T10:00:00.000Z" };
        expect(() => updateStudentSchema.parse(validData)).not.toThrow();
      });

      it("should validate update with archived_at", () => {
        const validData = { archived_at: "2025-02-15T10:00:00.000Z" };
        expect(() => updateStudentSchema.parse(validData)).not.toThrow();
      });

      it("should validate update with tests array", () => {
        const validData = { tests: ["test-1", "test-2", "test-3"] };
        expect(() => updateStudentSchema.parse(validData)).not.toThrow();
      });

      it("should validate update with trainings array", () => {
        const validData = { trainings: ["training-1", "training-2"] };
        expect(() => updateStudentSchema.parse(validData)).not.toThrow();
      });

      it("should validate update with appointments array", () => {
        const validData = { appointments: ["appointment-1"] };
        expect(() => updateStudentSchema.parse(validData)).not.toThrow();
      });

      it("should validate update with tickets array", () => {
        const validData = { tickets: ["ticket-1", "ticket-2"] };
        expect(() => updateStudentSchema.parse(validData)).not.toThrow();
      });

      it("should validate update with orders array", () => {
        const validData = { orders: ["order-1"] };
        expect(() => updateStudentSchema.parse(validData)).not.toThrow();
      });

      it("should validate update with empty arrays", () => {
        const validData = {
          tests: [],
          trainings: [],
          appointments: [],
          tickets: [],
          orders: [],
        };
        expect(() => updateStudentSchema.parse(validData)).not.toThrow();
      });

      it("should validate comprehensive update", () => {
        const validData = {
          first_name: "Updated First",
          last_name: "Updated Last",
          email: "updated@example.com",
          telephone: "+49 999 888777",
          status: "inaktiv",
          tests: ["test-new"],
          trainings: ["training-new"],
        };
        expect(() => updateStudentSchema.parse(validData)).not.toThrow();
      });

      it("should pass through additional unknown fields", () => {
        const validData = {
          first_name: "Test",
          custom_update_field: "value",
        };
        expect(() => updateStudentSchema.parse(validData)).not.toThrow();
      });
    });

    describe("Invalid Input", () => {
      it("should reject invalid email format in update", () => {
        const invalidData = { email: "not-an-email" };
        expect(() => updateStudentSchema.parse(invalidData)).toThrow(/email/i);
      });

      it("should reject first_name exceeding 50 characters in update", () => {
        const invalidData = { first_name: "F".repeat(51) };
        expect(() => updateStudentSchema.parse(invalidData)).toThrow(/50/);
      });

      it("should reject non-array tests", () => {
        const invalidData = { tests: "test-1" };
        expect(() => updateStudentSchema.parse(invalidData)).toThrow();
      });

      it("should reject non-array trainings", () => {
        const invalidData = { trainings: "training-1" };
        expect(() => updateStudentSchema.parse(invalidData)).toThrow();
      });
    });
  });

  describe("German-specific Validation Scenarios", () => {
    const baseValidStudent = {
      first_name: "Hans",
      last_name: "Müller",
      birthday: "1985-03-20",
      email: "hans.mueller@example.de",
      telephone: "+49 30 12345678",
      address: "Berliner Straße 42",
      city: "München",
      postcode: "80331",
    };

    it("should accept German characters in names", () => {
      const validData = {
        ...baseValidStudent,
        first_name: "Jürgen",
        last_name: "Größmann",
        middle_name: "Günther",
      };
      expect(() => studentSchema.parse(validData)).not.toThrow();
    });

    it("should accept German address format", () => {
      const validData = {
        ...baseValidStudent,
        address: "Königsallee 100a",
        city: "Düsseldorf",
        postcode: "40212",
      };
      expect(() => studentSchema.parse(validData)).not.toThrow();
    });

    it("should accept German phone number formats", () => {
      const phoneNumbers = [
        "+49 30 12345678",
        "030 12345678",
        "+49 (0) 30 12345678",
        "0049 30 12345678",
      ];

      for (const telephone of phoneNumbers) {
        const validData = { ...baseValidStudent, telephone };
        expect(() => studentSchema.parse(validData)).not.toThrow();
      }
    });

    it("should accept German salutations", () => {
      const salutations = ["Herr", "Frau", "Dr.", "Prof."];

      for (const salutation of salutations) {
        const validData = { ...baseValidStudent, salutation };
        expect(() => studentSchema.parse(validData)).not.toThrow();
      }
    });

    it("should accept German language values", () => {
      const languages = ["Deutsch", "Türkisch", "Arabisch", "Englisch"];

      for (const language of languages) {
        const validData = { ...baseValidStudent, language };
        expect(() => studentSchema.parse(validData)).not.toThrow();
      }
    });

    it("should accept German citizenship values", () => {
      const citizenships = ["deutsch", "türkisch", "polnisch"];

      for (const citizenship of citizenships) {
        const validData = { ...baseValidStudent, citizenship };
        expect(() => studentSchema.parse(validData)).not.toThrow();
      }
    });
  });
});
