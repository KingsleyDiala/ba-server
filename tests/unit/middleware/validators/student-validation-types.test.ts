import { describe, it, expect } from "@jest/globals";
import { z } from "zod";

/**
 * Tests for registration type-specific (Ausbildungsarten) conditional validation
 * in studentValidationMiddleware.ts.
 *
 * We re-create the schema locally because the middleware does not export
 * the raw Zod schemas directly. The schema mirrors the actual implementation.
 */

// --- Enum constants (must match middleware) ---

const ISSUE_TYPES = [
  "FIRST_ISSUE",
  "EXTENSION",
  "CONVERSION",
  "REISSUANCE",
  "SCHOOL_TRANSFER",
  "CLASS_UPGRADE",
  "KEY_NUMBER",
  "RENEWAL",
  "PROFESSIONAL_QUALIFICATION",
] as const;

const REISSUANCE_SUB_TYPES = [
  "COURT_REVOCATION",
  "ADMINISTRATIVE_REVOCATION",
  "VOLUNTARY_SURRENDER",
] as const;

const KEY_NUMBER_TYPES = ["B196", "B96"] as const;

const PROF_QUAL_TYPES = ["INITIAL_QUALIFICATION", "REFRESHER"] as const;

// --- Schemas (mirror of middleware) ---

const existingLicenseSchema = z.object({
  class_id: z.string().max(36),
  issue_date: z.string().max(30),
  license_number: z.string().max(50).optional(),
  is_bf17: z.boolean().optional(),
});

const transferTrainingImportSchema = z.object({
  class_id: z.string().max(50),
  training_type: z.string().max(50),
  hours_completed: z.number().int().min(0),
  notes: z.string().max(500).optional(),
});

const studentSchema = z
  .object({
    first_name: z.string().max(50),
    last_name: z.string().max(50),
    middle_name: z.string().max(50).optional(),
    gender: z.string().max(10).optional(),
    birthday: z.string().max(30),
    email: z.string().email().max(50),
    telephone: z.string().max(20),
    address: z.string().max(80),
    city: z.string().max(30),
    postcode: z.string().max(10),
    registered_at: z.string().optional(),
    salutation: z.string().max(10).optional(),
    issue_type: z.enum(ISSUE_TYPES).optional(),
    language: z.string().max(50).optional(),
    citizenship: z.string().max(50).optional(),
    visual_aid: z.boolean().optional(),
    application_date: z.string().optional(),
    extra_personal_info: z.string().max(500).optional(),
    extra_training_info: z.string().max(500).optional(),
    place_of_birth: z.string().max(50).optional(),
    return_number: z.string().max(20).optional(),
    test_center: z.string().max(50).optional(),
    title: z.string().max(20).optional(),
    country: z.string().max(50).optional(),
    expiration_date: z.string().optional(),
    balance: z.union([z.number(), z.string()]).optional(),
    paid: z.union([z.number(), z.string()]).optional(),
    total: z.union([z.number(), z.string()]).optional(),
    status: z.string().max(50).optional(),
    branch_id: z.string().max(36).optional(),
    image_id: z.string().max(36).nullable().optional(),
    price_list_id: z.string().max(36).optional(),
    benefactors: z.array(z.string()).optional(),
    classes: z.array(z.string()).optional(),
    instructors: z.array(z.string()).optional(),
    payment_methods: z.array(z.string()).optional(),
    courses: z.array(z.string()).optional(),
    tuvs: z.array(z.string()).optional(),
    existing_licenses: z.array(existingLicenseSchema).optional(),

    // REISSUANCE fields
    reissuance_sub_type: z.enum(REISSUANCE_SUB_TYPES).optional(),
    sperrfrist_end: z.string().optional(),
    mpu_required: z.boolean().optional(),
    mpu_completed_at: z.string().optional(),
    revocation_date: z.string().optional(),
    revocation_authority: z.string().max(100).optional(),

    // SCHOOL_TRANSFER fields
    previous_school_name: z.string().max(200).optional(),
    previous_school_city: z.string().max(100).optional(),
    transfer_certificate_date: z.string().optional(),
    previous_application_ref: z.string().max(50).optional(),
    transfer_training_imports: z.array(transferTrainingImportSchema).optional(),

    // CLASS_UPGRADE fields
    upgrade_from_class_id: z.string().max(50).optional(),
    upgrade_holding_since: z.string().optional(),

    // KEY_NUMBER fields
    key_number_type: z.enum(KEY_NUMBER_TYPES).optional(),

    // RENEWAL fields
    renewal_expiry_date: z.string().optional(),

    // PROFESSIONAL_QUALIFICATION fields
    prof_qual_type: z.enum(PROF_QUAL_TYPES).optional(),
  })
  .passthrough()
  .superRefine((data, ctx) => {
    const issueType = data.issue_type;

    if (issueType === "REISSUANCE") {
      if (!data.reissuance_sub_type) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Reissuance sub-type is required for Neuerteilung",
          path: ["reissuance_sub_type"],
        });
      }
    }

    if (issueType === "SCHOOL_TRANSFER") {
      if (!data.previous_school_name || data.previous_school_name.trim() === "") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Previous school name is required for Fahrschulwechsel",
          path: ["previous_school_name"],
        });
      }
    }

    if (issueType === "CLASS_UPGRADE") {
      if (!data.upgrade_from_class_id) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Source class is required for class upgrade",
          path: ["upgrade_from_class_id"],
        });
      }
      if (!data.upgrade_holding_since) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Holding since date is required for class upgrade",
          path: ["upgrade_holding_since"],
        });
      }
    }

    if (issueType === "KEY_NUMBER") {
      if (!data.key_number_type) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Key number type (B196/B96) is required",
          path: ["key_number_type"],
        });
      }
    }

    if (issueType === "RENEWAL") {
      if (!data.renewal_expiry_date) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Current license expiry date is required for renewal",
          path: ["renewal_expiry_date"],
        });
      }
    }

    if (issueType === "PROFESSIONAL_QUALIFICATION") {
      if (!data.prof_qual_type) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Professional qualification type is required",
          path: ["prof_qual_type"],
        });
      }
    }
  });

// --- Test helpers ---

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

function safeParse(data: Record<string, unknown>) {
  return studentSchema.safeParse(data);
}

function expectSuccess(data: Record<string, unknown>) {
  const result = safeParse(data);
  if (!result.success) {
    throw new Error(
      `Expected validation to succeed but got errors:\n${JSON.stringify(result.error.errors, null, 2)}`
    );
  }
  return result;
}

function expectFailure(data: Record<string, unknown>, pathContains?: string) {
  const result = safeParse(data);
  expect(result.success).toBe(false);
  if (!result.success && pathContains) {
    const paths = result.error.errors.map((e) => e.path.join("."));
    expect(paths.some((p) => p.includes(pathContains))).toBe(true);
  }
  return result;
}

// =================================================================
// TESTS
// =================================================================

describe("Student Registration Type Validation", () => {
  // ---------------------------------------------------------------
  // Issue Type Enum Validation
  // ---------------------------------------------------------------
  describe("issue_type enum validation", () => {
    it("should accept all 9 valid issue types with their required fields", () => {
      const typeRequiredFields: Record<string, Record<string, unknown>> = {
        FIRST_ISSUE: {},
        EXTENSION: {},
        CONVERSION: {},
        REISSUANCE: { reissuance_sub_type: "COURT_REVOCATION" },
        SCHOOL_TRANSFER: { previous_school_name: "Fahrschule Test" },
        CLASS_UPGRADE: { upgrade_from_class_id: "class-A1", upgrade_holding_since: "2023-01-01" },
        KEY_NUMBER: { key_number_type: "B196" },
        RENEWAL: { renewal_expiry_date: "2026-12-31" },
        PROFESSIONAL_QUALIFICATION: { prof_qual_type: "INITIAL_QUALIFICATION" },
      };
      for (const issueType of ISSUE_TYPES) {
        expectSuccess({
          ...baseValidStudent,
          issue_type: issueType,
          ...typeRequiredFields[issueType],
        });
      }
    });

    it("should accept missing issue_type (optional)", () => {
      expectSuccess({ ...baseValidStudent });
    });

    it("should reject invalid issue_type values", () => {
      const invalidValues = [
        "Erstausfertigung", // old German string
        "INVALID_TYPE",
        "first_issue", // wrong case
        "",
        "neuerteilung",
      ];
      for (const issue_type of invalidValues) {
        expectFailure({ ...baseValidStudent, issue_type }, "issue_type");
      }
    });

    it("should reject non-string issue_type", () => {
      expectFailure({ ...baseValidStudent, issue_type: 123 });
      expectFailure({ ...baseValidStudent, issue_type: true });
    });
  });

  // ---------------------------------------------------------------
  // FIRST_ISSUE — no extra required fields
  // ---------------------------------------------------------------
  describe("FIRST_ISSUE (Erstausfertigung)", () => {
    it("should pass with basic student data", () => {
      expectSuccess({
        ...baseValidStudent,
        issue_type: "FIRST_ISSUE",
        classes: ["class-B"],
      });
    });

    it("should not require any type-specific fields", () => {
      expectSuccess({
        ...baseValidStudent,
        issue_type: "FIRST_ISSUE",
      });
    });
  });

  // ---------------------------------------------------------------
  // EXTENSION — no extra required fields
  // ---------------------------------------------------------------
  describe("EXTENSION (Erweiterung)", () => {
    it("should pass with basic student data", () => {
      expectSuccess({
        ...baseValidStudent,
        issue_type: "EXTENSION",
        classes: ["class-A2"],
        existing_licenses: [
          { class_id: "class-B", issue_date: "2020-01-15" },
        ],
      });
    });
  });

  // ---------------------------------------------------------------
  // CONVERSION — no extra required fields
  // ---------------------------------------------------------------
  describe("CONVERSION (Umschreibung)", () => {
    it("should pass with basic student data", () => {
      expectSuccess({
        ...baseValidStudent,
        issue_type: "CONVERSION",
        classes: ["class-B"],
      });
    });
  });

  // ---------------------------------------------------------------
  // REISSUANCE — requires reissuance_sub_type
  // ---------------------------------------------------------------
  describe("REISSUANCE (Neuerteilung)", () => {
    it("should pass with valid reissuance_sub_type", () => {
      for (const subType of REISSUANCE_SUB_TYPES) {
        expectSuccess({
          ...baseValidStudent,
          issue_type: "REISSUANCE",
          reissuance_sub_type: subType,
        });
      }
    });

    it("should pass with all optional reissuance fields", () => {
      expectSuccess({
        ...baseValidStudent,
        issue_type: "REISSUANCE",
        reissuance_sub_type: "COURT_REVOCATION",
        sperrfrist_end: "2025-06-01",
        mpu_required: true,
        mpu_completed_at: "2025-03-15",
        revocation_date: "2024-01-10",
        revocation_authority: "Landratsamt München",
      });
    });

    it("should fail without reissuance_sub_type", () => {
      expectFailure(
        { ...baseValidStudent, issue_type: "REISSUANCE" },
        "reissuance_sub_type"
      );
    });

    it("should reject invalid reissuance_sub_type", () => {
      expectFailure(
        {
          ...baseValidStudent,
          issue_type: "REISSUANCE",
          reissuance_sub_type: "INVALID",
        },
        "reissuance_sub_type"
      );
    });

    it("should reject revocation_authority exceeding 100 chars", () => {
      expectFailure(
        {
          ...baseValidStudent,
          issue_type: "REISSUANCE",
          reissuance_sub_type: "COURT_REVOCATION",
          revocation_authority: "A".repeat(101),
        },
        "revocation_authority"
      );
    });
  });

  // ---------------------------------------------------------------
  // SCHOOL_TRANSFER — requires previous_school_name
  // ---------------------------------------------------------------
  describe("SCHOOL_TRANSFER (Fahrschulwechsel)", () => {
    it("should pass with valid previous school name", () => {
      expectSuccess({
        ...baseValidStudent,
        issue_type: "SCHOOL_TRANSFER",
        previous_school_name: "Fahrschule Müller",
      });
    });

    it("should pass with all optional transfer fields", () => {
      expectSuccess({
        ...baseValidStudent,
        issue_type: "SCHOOL_TRANSFER",
        previous_school_name: "Fahrschule Müller",
        previous_school_city: "Berlin",
        transfer_certificate_date: "2025-01-15",
        previous_application_ref: "REF-12345",
        transfer_training_imports: [
          {
            class_id: "class-B",
            training_type: "THEORY",
            hours_completed: 8,
            notes: "Grundstoff komplett",
          },
          {
            class_id: "class-B",
            training_type: "PRACTICAL",
            hours_completed: 12,
          },
        ],
      });
    });

    it("should fail without previous_school_name", () => {
      expectFailure(
        { ...baseValidStudent, issue_type: "SCHOOL_TRANSFER" },
        "previous_school_name"
      );
    });

    it("should fail with empty previous_school_name", () => {
      expectFailure(
        {
          ...baseValidStudent,
          issue_type: "SCHOOL_TRANSFER",
          previous_school_name: "",
        },
        "previous_school_name"
      );
    });

    it("should fail with whitespace-only previous_school_name", () => {
      expectFailure(
        {
          ...baseValidStudent,
          issue_type: "SCHOOL_TRANSFER",
          previous_school_name: "   ",
        },
        "previous_school_name"
      );
    });

    it("should reject previous_school_name exceeding 200 chars", () => {
      expectFailure(
        {
          ...baseValidStudent,
          issue_type: "SCHOOL_TRANSFER",
          previous_school_name: "A".repeat(201),
        },
        "previous_school_name"
      );
    });

    it("should reject invalid transfer_training_imports structure", () => {
      expectFailure({
        ...baseValidStudent,
        issue_type: "SCHOOL_TRANSFER",
        previous_school_name: "Fahrschule Test",
        transfer_training_imports: [
          { class_id: "class-B" }, // missing training_type and hours_completed
        ],
      });
    });

    it("should reject negative hours_completed in transfer imports", () => {
      expectFailure({
        ...baseValidStudent,
        issue_type: "SCHOOL_TRANSFER",
        previous_school_name: "Fahrschule Test",
        transfer_training_imports: [
          { class_id: "class-B", training_type: "THEORY", hours_completed: -1 },
        ],
      });
    });
  });

  // ---------------------------------------------------------------
  // CLASS_UPGRADE — requires upgrade_from_class_id and upgrade_holding_since
  // ---------------------------------------------------------------
  describe("CLASS_UPGRADE (Aufstieg)", () => {
    it("should pass with valid upgrade fields", () => {
      expectSuccess({
        ...baseValidStudent,
        issue_type: "CLASS_UPGRADE",
        upgrade_from_class_id: "class-A1",
        upgrade_holding_since: "2023-01-01",
        classes: ["class-A2"],
      });
    });

    it("should fail without upgrade_from_class_id", () => {
      expectFailure(
        {
          ...baseValidStudent,
          issue_type: "CLASS_UPGRADE",
          upgrade_holding_since: "2023-01-01",
        },
        "upgrade_from_class_id"
      );
    });

    it("should fail without upgrade_holding_since", () => {
      expectFailure(
        {
          ...baseValidStudent,
          issue_type: "CLASS_UPGRADE",
          upgrade_from_class_id: "class-A1",
        },
        "upgrade_holding_since"
      );
    });

    it("should fail without both required fields", () => {
      const result = safeParse({
        ...baseValidStudent,
        issue_type: "CLASS_UPGRADE",
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        const paths = result.error.errors.map((e) => e.path.join("."));
        expect(paths).toContain("upgrade_from_class_id");
        expect(paths).toContain("upgrade_holding_since");
      }
    });
  });

  // ---------------------------------------------------------------
  // KEY_NUMBER — requires key_number_type
  // ---------------------------------------------------------------
  describe("KEY_NUMBER (Schlüsselzahl)", () => {
    it("should pass with B196", () => {
      expectSuccess({
        ...baseValidStudent,
        issue_type: "KEY_NUMBER",
        key_number_type: "B196",
      });
    });

    it("should pass with B96", () => {
      expectSuccess({
        ...baseValidStudent,
        issue_type: "KEY_NUMBER",
        key_number_type: "B96",
      });
    });

    it("should fail without key_number_type", () => {
      expectFailure(
        { ...baseValidStudent, issue_type: "KEY_NUMBER" },
        "key_number_type"
      );
    });

    it("should reject invalid key_number_type", () => {
      expectFailure(
        {
          ...baseValidStudent,
          issue_type: "KEY_NUMBER",
          key_number_type: "B197",
        },
        "key_number_type"
      );
    });
  });

  // ---------------------------------------------------------------
  // RENEWAL — requires renewal_expiry_date
  // ---------------------------------------------------------------
  describe("RENEWAL (Verlängerung)", () => {
    it("should pass with valid renewal_expiry_date", () => {
      expectSuccess({
        ...baseValidStudent,
        issue_type: "RENEWAL",
        renewal_expiry_date: "2026-12-31",
      });
    });

    it("should fail without renewal_expiry_date", () => {
      expectFailure(
        { ...baseValidStudent, issue_type: "RENEWAL" },
        "renewal_expiry_date"
      );
    });
  });

  // ---------------------------------------------------------------
  // PROFESSIONAL_QUALIFICATION — requires prof_qual_type
  // ---------------------------------------------------------------
  describe("PROFESSIONAL_QUALIFICATION (BKrFQG)", () => {
    it("should pass with INITIAL_QUALIFICATION", () => {
      expectSuccess({
        ...baseValidStudent,
        issue_type: "PROFESSIONAL_QUALIFICATION",
        prof_qual_type: "INITIAL_QUALIFICATION",
      });
    });

    it("should pass with REFRESHER", () => {
      expectSuccess({
        ...baseValidStudent,
        issue_type: "PROFESSIONAL_QUALIFICATION",
        prof_qual_type: "REFRESHER",
      });
    });

    it("should fail without prof_qual_type", () => {
      expectFailure(
        { ...baseValidStudent, issue_type: "PROFESSIONAL_QUALIFICATION" },
        "prof_qual_type"
      );
    });

    it("should reject invalid prof_qual_type", () => {
      expectFailure(
        {
          ...baseValidStudent,
          issue_type: "PROFESSIONAL_QUALIFICATION",
          prof_qual_type: "INVALID",
        },
        "prof_qual_type"
      );
    });
  });

  // ---------------------------------------------------------------
  // Cross-type: type-specific fields are only validated for their type
  // ---------------------------------------------------------------
  describe("Cross-type isolation", () => {
    it("FIRST_ISSUE should not require reissuance_sub_type", () => {
      expectSuccess({
        ...baseValidStudent,
        issue_type: "FIRST_ISSUE",
      });
    });

    it("EXTENSION should not require key_number_type", () => {
      expectSuccess({
        ...baseValidStudent,
        issue_type: "EXTENSION",
      });
    });

    it("REISSUANCE should not require upgrade_from_class_id", () => {
      expectSuccess({
        ...baseValidStudent,
        issue_type: "REISSUANCE",
        reissuance_sub_type: "COURT_REVOCATION",
      });
    });

    it("should allow type-specific fields to be present but ignored for other types", () => {
      // FIRST_ISSUE with reissuance fields — should pass (fields are optional)
      expectSuccess({
        ...baseValidStudent,
        issue_type: "FIRST_ISSUE",
        reissuance_sub_type: "COURT_REVOCATION",
        sperrfrist_end: "2025-06-01",
        previous_school_name: "Fahrschule Test",
        upgrade_from_class_id: "class-A1",
        key_number_type: "B196",
        renewal_expiry_date: "2026-12-31",
        prof_qual_type: "REFRESHER",
      });
    });
  });

  // ---------------------------------------------------------------
  // Transfer Training Import Schema
  // ---------------------------------------------------------------
  describe("Transfer Training Import Schema", () => {
    it("should accept valid import with all fields", () => {
      expectSuccess({
        ...baseValidStudent,
        issue_type: "SCHOOL_TRANSFER",
        previous_school_name: "Fahrschule ABC",
        transfer_training_imports: [
          {
            class_id: "class-B",
            training_type: "THEORY",
            hours_completed: 12,
            notes: "Grundstoff und Zusatzstoff B abgeschlossen",
          },
        ],
      });
    });

    it("should accept import without optional notes", () => {
      expectSuccess({
        ...baseValidStudent,
        issue_type: "SCHOOL_TRANSFER",
        previous_school_name: "Fahrschule ABC",
        transfer_training_imports: [
          {
            class_id: "class-B",
            training_type: "PRACTICAL",
            hours_completed: 0,
          },
        ],
      });
    });

    it("should accept multiple imports for different training types", () => {
      expectSuccess({
        ...baseValidStudent,
        issue_type: "SCHOOL_TRANSFER",
        previous_school_name: "Fahrschule ABC",
        transfer_training_imports: [
          { class_id: "class-B", training_type: "THEORY", hours_completed: 12 },
          { class_id: "class-B", training_type: "PRACTICAL", hours_completed: 8 },
          { class_id: "class-B", training_type: "SPECIAL_HIGHWAY", hours_completed: 4 },
          { class_id: "class-B", training_type: "SPECIAL_NIGHT", hours_completed: 3 },
          { class_id: "class-B", training_type: "SPECIAL_OVERLAND", hours_completed: 5 },
        ],
      });
    });

    it("should accept empty transfer_training_imports array", () => {
      expectSuccess({
        ...baseValidStudent,
        issue_type: "SCHOOL_TRANSFER",
        previous_school_name: "Fahrschule ABC",
        transfer_training_imports: [],
      });
    });

    it("should reject non-integer hours_completed", () => {
      expectFailure({
        ...baseValidStudent,
        issue_type: "SCHOOL_TRANSFER",
        previous_school_name: "Fahrschule ABC",
        transfer_training_imports: [
          { class_id: "class-B", training_type: "THEORY", hours_completed: 4.5 },
        ],
      });
    });

    it("should reject notes exceeding 500 characters", () => {
      expectFailure({
        ...baseValidStudent,
        issue_type: "SCHOOL_TRANSFER",
        previous_school_name: "Fahrschule ABC",
        transfer_training_imports: [
          {
            class_id: "class-B",
            training_type: "THEORY",
            hours_completed: 8,
            notes: "N".repeat(501),
          },
        ],
      });
    });
  });
});
