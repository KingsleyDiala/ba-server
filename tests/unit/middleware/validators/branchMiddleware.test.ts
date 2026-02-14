import { describe, it, expect } from "@jest/globals";
import { z } from "zod";

// Re-create the schemas locally for testing since the middleware doesn't export them directly
// This mirrors the branchMiddleware.ts implementation

const branchSchema = z.object({
  name: z.string().min(1, "Name is required").max(100, "Name cannot exceed 100 characters"),
  address: z.string().min(1, "Address is required").max(80, "Address cannot exceed 80 characters"),
  postcode: z.string().min(1, "Postcode is required").max(10, "Postcode cannot exceed 10 characters"),
  city: z.string().min(1, "City is required").max(30, "City cannot exceed 30 characters"),
  country: z.string().min(1, "Country is required").max(30, "Country cannot exceed 30 characters"),
  email: z
    .string()
    .email("Invalid email address")
    .max(80, "Email cannot exceed 80 characters")
    .optional()
    .or(z.literal("")),
  phone: z.string().max(80, "Phone cannot exceed 80 characters").optional().or(z.literal("")),
  is_active: z.boolean(),
});

// Update branch schema (all fields optional)
const updateBranchSchema = branchSchema.partial().extend({
  deleted_at: z.string().datetime("Invalid date format").optional(),
  archived_at: z.string().datetime("Invalid date format").optional(),
});

// Delete branch schema
const deleteBranchSchema = z.object({
  ids: z.array(z.string().min(1, "ID is required")).min(1, "At least one ID is required"),
});

describe("Branch Validation Middleware Schemas", () => {
  describe("branchSchema (Create Branch)", () => {
    // Base valid branch data for reuse
    const baseValidBranch = {
      name: "Fahrschule Berlin Mitte",
      address: "Friedrichstraße 100",
      postcode: "10117",
      city: "Berlin",
      country: "Deutschland",
      is_active: true,
    };

    describe("Valid Input", () => {
      it("should validate a complete valid branch with all fields", () => {
        const validData = {
          ...baseValidBranch,
          email: "berlin-mitte@fahrschule.de",
          phone: "+49 30 12345678",
        };

        expect(() => branchSchema.parse(validData)).not.toThrow();
      });

      it("should validate with minimum required fields", () => {
        expect(() => branchSchema.parse(baseValidBranch)).not.toThrow();
      });

      it("should accept different email formats", () => {
        const emails = [
          "info@fahrschule.de",
          "berlin.mitte@driving-school.com",
          "contact+branch@example.org",
          "office123@fahrschule-berlin.de",
        ];

        for (const email of emails) {
          const validData = { ...baseValidBranch, email };
          expect(() => branchSchema.parse(validData)).not.toThrow();
        }
      });

      it("should accept empty string for email", () => {
        const validData = { ...baseValidBranch, email: "" };
        expect(() => branchSchema.parse(validData)).not.toThrow();
      });

      it("should accept various phone number formats", () => {
        const phones = [
          "+49 30 12345678",
          "030 12345678",
          "+49 (0)30 123 456 78",
          "0049 30 12345678",
          "030-12345678",
        ];

        for (const phone of phones) {
          const validData = { ...baseValidBranch, phone };
          expect(() => branchSchema.parse(validData)).not.toThrow();
        }
      });

      it("should accept empty string for phone", () => {
        const validData = { ...baseValidBranch, phone: "" };
        expect(() => branchSchema.parse(validData)).not.toThrow();
      });

      it("should accept is_active as true", () => {
        const validData = { ...baseValidBranch, is_active: true };
        expect(() => branchSchema.parse(validData)).not.toThrow();
      });

      it("should accept is_active as false", () => {
        const validData = { ...baseValidBranch, is_active: false };
        expect(() => branchSchema.parse(validData)).not.toThrow();
      });

      it("should accept maximum length name (100 chars)", () => {
        const validData = { ...baseValidBranch, name: "F".repeat(100) };
        expect(() => branchSchema.parse(validData)).not.toThrow();
      });

      it("should accept maximum length address (80 chars)", () => {
        const validData = { ...baseValidBranch, address: "A".repeat(80) };
        expect(() => branchSchema.parse(validData)).not.toThrow();
      });

      it("should accept maximum length postcode (10 chars)", () => {
        const validData = { ...baseValidBranch, postcode: "P".repeat(10) };
        expect(() => branchSchema.parse(validData)).not.toThrow();
      });

      it("should accept maximum length city (30 chars)", () => {
        const validData = { ...baseValidBranch, city: "C".repeat(30) };
        expect(() => branchSchema.parse(validData)).not.toThrow();
      });

      it("should accept maximum length country (30 chars)", () => {
        const validData = { ...baseValidBranch, country: "D".repeat(30) };
        expect(() => branchSchema.parse(validData)).not.toThrow();
      });

      it("should accept maximum length email (80 chars)", () => {
        const validData = { ...baseValidBranch, email: "a".repeat(68) + "@example.com" };
        expect(() => branchSchema.parse(validData)).not.toThrow();
      });

      it("should accept maximum length phone (80 chars)", () => {
        const validData = { ...baseValidBranch, phone: "1".repeat(80) };
        expect(() => branchSchema.parse(validData)).not.toThrow();
      });

      it("should accept German addresses with special characters", () => {
        const validData = {
          ...baseValidBranch,
          name: "Fahrschule Müller & Söhne GmbH",
          address: "Königsallee 42a",
          city: "Düsseldorf",
        };
        expect(() => branchSchema.parse(validData)).not.toThrow();
      });
    });

    describe("Invalid Input - Missing Required Fields", () => {
      it("should reject missing name", () => {
        const { name, ...invalidData } = baseValidBranch;
        expect(() => branchSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing address", () => {
        const { address, ...invalidData } = baseValidBranch;
        expect(() => branchSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing postcode", () => {
        const { postcode, ...invalidData } = baseValidBranch;
        expect(() => branchSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing city", () => {
        const { city, ...invalidData } = baseValidBranch;
        expect(() => branchSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing country", () => {
        const { country, ...invalidData } = baseValidBranch;
        expect(() => branchSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing is_active", () => {
        const { is_active, ...invalidData } = baseValidBranch;
        expect(() => branchSchema.parse(invalidData)).toThrow();
      });

      it("should reject empty name", () => {
        const invalidData = { ...baseValidBranch, name: "" };
        expect(() => branchSchema.parse(invalidData)).toThrow();
      });

      it("should reject empty address", () => {
        const invalidData = { ...baseValidBranch, address: "" };
        expect(() => branchSchema.parse(invalidData)).toThrow();
      });

      it("should reject empty postcode", () => {
        const invalidData = { ...baseValidBranch, postcode: "" };
        expect(() => branchSchema.parse(invalidData)).toThrow();
      });

      it("should reject empty city", () => {
        const invalidData = { ...baseValidBranch, city: "" };
        expect(() => branchSchema.parse(invalidData)).toThrow();
      });

      it("should reject empty country", () => {
        const invalidData = { ...baseValidBranch, country: "" };
        expect(() => branchSchema.parse(invalidData)).toThrow();
      });
    });

    describe("Invalid Input - Field Length Validation", () => {
      it("should reject name exceeding 100 characters", () => {
        const invalidData = { ...baseValidBranch, name: "N".repeat(101) };
        expect(() => branchSchema.parse(invalidData)).toThrow(/100/);
      });

      it("should reject address exceeding 80 characters", () => {
        const invalidData = { ...baseValidBranch, address: "A".repeat(81) };
        expect(() => branchSchema.parse(invalidData)).toThrow(/80/);
      });

      it("should reject postcode exceeding 10 characters", () => {
        const invalidData = { ...baseValidBranch, postcode: "P".repeat(11) };
        expect(() => branchSchema.parse(invalidData)).toThrow(/10/);
      });

      it("should reject city exceeding 30 characters", () => {
        const invalidData = { ...baseValidBranch, city: "C".repeat(31) };
        expect(() => branchSchema.parse(invalidData)).toThrow(/30/);
      });

      it("should reject country exceeding 30 characters", () => {
        const invalidData = { ...baseValidBranch, country: "D".repeat(31) };
        expect(() => branchSchema.parse(invalidData)).toThrow(/30/);
      });

      it("should reject email exceeding 80 characters", () => {
        const invalidData = { ...baseValidBranch, email: "a".repeat(70) + "@example.com" }; // 82 chars
        expect(() => branchSchema.parse(invalidData)).toThrow(/80/);
      });

      it("should reject phone exceeding 80 characters", () => {
        const invalidData = { ...baseValidBranch, phone: "1".repeat(81) };
        expect(() => branchSchema.parse(invalidData)).toThrow(/80/);
      });
    });

    describe("Invalid Input - Email Validation", () => {
      it("should reject invalid email format without @", () => {
        const invalidData = { ...baseValidBranch, email: "invalidemail.com" };
        expect(() => branchSchema.parse(invalidData)).toThrow(/email/i);
      });

      it("should reject invalid email format without domain", () => {
        const invalidData = { ...baseValidBranch, email: "user@" };
        expect(() => branchSchema.parse(invalidData)).toThrow(/email/i);
      });

      it("should reject invalid email format without username", () => {
        const invalidData = { ...baseValidBranch, email: "@example.com" };
        expect(() => branchSchema.parse(invalidData)).toThrow(/email/i);
      });

      it("should reject email with spaces", () => {
        const invalidData = { ...baseValidBranch, email: "user name@example.com" };
        expect(() => branchSchema.parse(invalidData)).toThrow(/email/i);
      });
    });

    describe("Invalid Input - Boolean Validation", () => {
      it("should reject string 'true' for is_active", () => {
        const invalidData = { ...baseValidBranch, is_active: "true" };
        expect(() => branchSchema.parse(invalidData)).toThrow();
      });

      it("should reject string 'false' for is_active", () => {
        const invalidData = { ...baseValidBranch, is_active: "false" };
        expect(() => branchSchema.parse(invalidData)).toThrow();
      });

      it("should reject number 1 for is_active", () => {
        const invalidData = { ...baseValidBranch, is_active: 1 };
        expect(() => branchSchema.parse(invalidData)).toThrow();
      });

      it("should reject number 0 for is_active", () => {
        const invalidData = { ...baseValidBranch, is_active: 0 };
        expect(() => branchSchema.parse(invalidData)).toThrow();
      });

      it("should reject null for is_active", () => {
        const invalidData = { ...baseValidBranch, is_active: null };
        expect(() => branchSchema.parse(invalidData)).toThrow();
      });
    });

    describe("Edge Cases", () => {
      it("should handle empty object", () => {
        expect(() => branchSchema.parse({})).toThrow();
      });

      it("should handle null input", () => {
        expect(() => branchSchema.parse(null)).toThrow();
      });

      it("should handle undefined input", () => {
        expect(() => branchSchema.parse(undefined)).toThrow();
      });

      it("should accept whitespace-only name (schema does not trim)", () => {
        const validData = { ...baseValidBranch, name: "   " };
        expect(() => branchSchema.parse(validData)).not.toThrow();
      });
    });
  });

  describe("updateBranchSchema", () => {
    describe("Valid Input", () => {
      it("should validate empty update (all fields optional)", () => {
        const validData = {};
        expect(() => updateBranchSchema.parse(validData)).not.toThrow();
      });

      it("should validate partial update with only name", () => {
        const validData = { name: "Updated Branch Name" };
        expect(() => updateBranchSchema.parse(validData)).not.toThrow();
      });

      it("should validate partial update with only address", () => {
        const validData = { address: "Neue Straße 42" };
        expect(() => updateBranchSchema.parse(validData)).not.toThrow();
      });

      it("should validate partial update with only email", () => {
        const validData = { email: "updated@fahrschule.de" };
        expect(() => updateBranchSchema.parse(validData)).not.toThrow();
      });

      it("should validate partial update with only phone", () => {
        const validData = { phone: "+49 30 99999999" };
        expect(() => updateBranchSchema.parse(validData)).not.toThrow();
      });

      it("should validate partial update with only is_active", () => {
        const validData = { is_active: false };
        expect(() => updateBranchSchema.parse(validData)).not.toThrow();
      });

      it("should validate update with deleted_at for soft delete", () => {
        const validData = { deleted_at: "2025-02-15T10:00:00.000Z" };
        expect(() => updateBranchSchema.parse(validData)).not.toThrow();
      });

      it("should validate update with archived_at", () => {
        const validData = { archived_at: "2025-02-15T10:00:00.000Z" };
        expect(() => updateBranchSchema.parse(validData)).not.toThrow();
      });

      it("should validate update with both deleted_at and archived_at", () => {
        const validData = {
          deleted_at: "2025-02-15T10:00:00.000Z",
          archived_at: "2025-02-15T10:00:00.000Z",
        };
        expect(() => updateBranchSchema.parse(validData)).not.toThrow();
      });

      it("should validate comprehensive update", () => {
        const validData = {
          name: "Fahrschule Berlin Mitte - Aktualisiert",
          address: "Neue Adresse 123",
          postcode: "10178",
          city: "Berlin",
          country: "Deutschland",
          email: "neu@fahrschule.de",
          phone: "+49 30 88888888",
          is_active: true,
        };
        expect(() => updateBranchSchema.parse(validData)).not.toThrow();
      });

      it("should validate update clearing optional fields with empty string", () => {
        const validData = { email: "", phone: "" };
        expect(() => updateBranchSchema.parse(validData)).not.toThrow();
      });
    });

    describe("Invalid Input", () => {
      it("should reject invalid email format in update", () => {
        const invalidData = { email: "not-an-email" };
        expect(() => updateBranchSchema.parse(invalidData)).toThrow(/email/i);
      });

      it("should reject name exceeding 100 characters in update", () => {
        const invalidData = { name: "N".repeat(101) };
        expect(() => updateBranchSchema.parse(invalidData)).toThrow(/100/);
      });

      it("should reject address exceeding 80 characters in update", () => {
        const invalidData = { address: "A".repeat(81) };
        expect(() => updateBranchSchema.parse(invalidData)).toThrow(/80/);
      });

      it("should reject invalid datetime for deleted_at", () => {
        const invalidData = { deleted_at: "2025-02-15" };
        expect(() => updateBranchSchema.parse(invalidData)).toThrow();
      });

      it("should reject invalid datetime for archived_at", () => {
        const invalidData = { archived_at: "not-a-date" };
        expect(() => updateBranchSchema.parse(invalidData)).toThrow();
      });

      it("should reject string 'true' for is_active in update", () => {
        const invalidData = { is_active: "true" };
        expect(() => updateBranchSchema.parse(invalidData)).toThrow();
      });
    });
  });

  describe("deleteBranchSchema", () => {
    describe("Valid Input", () => {
      it("should validate single id in array", () => {
        const validData = { ids: ["branch-uuid-123"] };
        expect(() => deleteBranchSchema.parse(validData)).not.toThrow();
      });

      it("should validate multiple ids in array", () => {
        const validData = { ids: ["branch-uuid-1", "branch-uuid-2", "branch-uuid-3"] };
        expect(() => deleteBranchSchema.parse(validData)).not.toThrow();
      });
    });

    describe("Invalid Input", () => {
      it("should reject missing ids array", () => {
        const invalidData = {};
        expect(() => deleteBranchSchema.parse(invalidData)).toThrow();
      });

      it("should reject empty ids array", () => {
        const invalidData = { ids: [] };
        expect(() => deleteBranchSchema.parse(invalidData)).toThrow();
      });

      it("should reject non-array ids", () => {
        const invalidData = { ids: "branch-uuid-123" };
        expect(() => deleteBranchSchema.parse(invalidData)).toThrow();
      });

      it("should reject array with empty string id", () => {
        const invalidData = { ids: [""] };
        expect(() => deleteBranchSchema.parse(invalidData)).toThrow();
      });

      it("should reject array with mixed valid and empty ids", () => {
        const invalidData = { ids: ["branch-uuid-1", ""] };
        expect(() => deleteBranchSchema.parse(invalidData)).toThrow();
      });

      it("should reject null ids", () => {
        const invalidData = { ids: null };
        expect(() => deleteBranchSchema.parse(invalidData)).toThrow();
      });
    });
  });

  describe("German Driving School Branch Scenarios", () => {
    it("should validate a main branch in Berlin", () => {
      const validData = {
        name: "Fahrschule Hauptfiliale Berlin",
        address: "Alexanderplatz 1",
        postcode: "10178",
        city: "Berlin",
        country: "Deutschland",
        email: "hauptfiliale@fahrschule-berlin.de",
        phone: "+49 30 12345678",
        is_active: true,
      };
      expect(() => branchSchema.parse(validData)).not.toThrow();
    });

    it("should validate a branch in Munich", () => {
      const validData = {
        name: "Fahrschule München Schwabing",
        address: "Leopoldstraße 50",
        postcode: "80802",
        city: "München",
        country: "Deutschland",
        email: "schwabing@fahrschule-muenchen.de",
        phone: "+49 89 99887766",
        is_active: true,
      };
      expect(() => branchSchema.parse(validData)).not.toThrow();
    });

    it("should validate a branch in Hamburg", () => {
      const validData = {
        name: "Fahrschule Hamburg Altona",
        address: "Max-Brauer-Allee 100",
        postcode: "22765",
        city: "Hamburg",
        country: "Deutschland",
        email: "altona@fahrschule-hamburg.de",
        phone: "+49 40 11223344",
        is_active: true,
      };
      expect(() => branchSchema.parse(validData)).not.toThrow();
    });

    it("should accept German postcodes", () => {
      const postcodes = [
        "10115", // Berlin
        "80331", // München
        "20095", // Hamburg
        "50667", // Köln
        "60311", // Frankfurt
        "70173", // Stuttgart
        "01067", // Dresden (with leading zero)
      ];

      for (const postcode of postcodes) {
        const validData = {
          name: "Test Branch",
          address: "Test Address 1",
          postcode,
          city: "Test City",
          country: "Deutschland",
          is_active: true,
        };
        expect(() => branchSchema.parse(validData)).not.toThrow();
      }
    });

    it("should accept branch names with German company suffixes", () => {
      const names = [
        "Fahrschule Müller GmbH",
        "Fahrschule Schmidt e.K.",
        "Fahrschule Meyer & Co. KG",
        "Fahrschule Weber UG (haftungsbeschränkt)",
        "Fahrschule Fischer Inh. Hans Fischer",
      ];

      for (const name of names) {
        const validData = {
          name,
          address: "Teststraße 1",
          postcode: "10115",
          city: "Berlin",
          country: "Deutschland",
          is_active: true,
        };
        expect(() => branchSchema.parse(validData)).not.toThrow();
      }
    });

    it("should accept German street address formats", () => {
      const addresses = [
        "Hauptstraße 42",
        "Berliner Str. 100a",
        "Am Marktplatz 1-3",
        "Königsallee 100",
        "Bahnhofstraße 10/12",
        "Am Grünen Weg 5",
      ];

      for (const address of addresses) {
        const validData = {
          name: "Test Fahrschule",
          address,
          postcode: "10115",
          city: "Berlin",
          country: "Deutschland",
          is_active: true,
        };
        expect(() => branchSchema.parse(validData)).not.toThrow();
      }
    });

    it("should validate inactive branch", () => {
      const validData = {
        name: "Fahrschule Geschlossen",
        address: "Alte Straße 1",
        postcode: "10115",
        city: "Berlin",
        country: "Deutschland",
        is_active: false,
      };
      expect(() => branchSchema.parse(validData)).not.toThrow();
    });

    it("should accept branches in Austria", () => {
      const validData = {
        name: "Fahrschule Wien",
        address: "Ringstraße 1",
        postcode: "1010",
        city: "Wien",
        country: "Österreich",
        email: "wien@fahrschule.at",
        phone: "+43 1 12345678",
        is_active: true,
      };
      expect(() => branchSchema.parse(validData)).not.toThrow();
    });

    it("should accept branches in Switzerland", () => {
      const validData = {
        name: "Fahrschule Zürich",
        address: "Bahnhofstrasse 1",
        postcode: "8001",
        city: "Zürich",
        country: "Schweiz",
        email: "zuerich@fahrschule.ch",
        phone: "+41 44 12345678",
        is_active: true,
      };
      expect(() => branchSchema.parse(validData)).not.toThrow();
    });
  });
});
