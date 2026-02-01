import { describe, it, expect } from "@jest/globals";
import { z } from "zod";

/**
 * Contact Validators Tests
 *
 * Tests for contact-related validation schemas including
 * contact CRUD, tags, entity links, and guardian relationships.
 */

// Mock Prisma enums for testing
const ContactEmailLabel = {
  WORK: "WORK",
  PERSONAL: "PERSONAL",
  OTHER: "OTHER",
} as const;

const ContactPhoneLabel = {
  WORK: "WORK",
  MOBILE: "MOBILE",
  HOME: "HOME",
  FAX: "FAX",
  OTHER: "OTHER",
} as const;

const ContactEntityType = {
  STUDENT: "STUDENT",
  INSTRUCTOR: "INSTRUCTOR",
  BENEFACTOR: "BENEFACTOR",
  STAFF: "STAFF",
  PARTNER: "PARTNER",
} as const;

const GuardianRelationType = {
  PARENT: "PARENT",
  GUARDIAN: "GUARDIAN",
  EMPLOYER: "EMPLOYER",
  SPONSOR: "SPONSOR",
  OTHER: "OTHER",
} as const;

// Recreate schemas for testing
const emailLabelEnum = z.nativeEnum(ContactEmailLabel);
const phoneLabelEnum = z.nativeEnum(ContactPhoneLabel);
const entityTypeEnum = z.nativeEnum(ContactEntityType);
const guardianRelationTypeEnum = z.nativeEnum(GuardianRelationType);

const contactEmailSchema = z.object({
  email: z.string().email("Invalid email format").max(100),
  label: emailLabelEnum.optional(),
  is_primary: z.boolean().optional(),
});

const contactPhoneSchema = z.object({
  phone: z.string().min(5, "Phone number too short").max(30, "Phone number too long"),
  label: phoneLabelEnum.optional(),
  is_primary: z.boolean().optional(),
});

const hexColorRegex = /^#[0-9A-Fa-f]{6}$/;

const createContactSchema = z.object({
  first_name: z
    .string()
    .min(1, "First name is required")
    .max(50, "First name must be 50 characters or less"),
  last_name: z
    .string()
    .min(1, "Last name is required")
    .max(50, "Last name must be 50 characters or less"),
  company: z.string().max(100).nullable().optional(),
  position: z.string().max(100).nullable().optional(),
  birthday: z
    .string()
    .transform(val => (val ? new Date(val) : null))
    .nullable()
    .optional(),
  notes: z.string().nullable().optional(),
  avatar_url: z.string().url().max(500).nullable().optional(),
  is_favorite: z.boolean().optional(),
  street: z.string().max(100).nullable().optional(),
  city: z.string().max(50).nullable().optional(),
  postal_code: z.string().max(10).nullable().optional(),
  country: z.string().max(50).nullable().optional(),
  branch_id: z.string().uuid().nullable().optional(),
  emails: z.array(contactEmailSchema).optional(),
  phones: z.array(contactPhoneSchema).optional(),
  tag_ids: z.array(z.string().uuid()).optional(),
});

const updateContactSchema = z.object({
  first_name: z.string().min(1).max(50).optional(),
  last_name: z.string().min(1).max(50).optional(),
  company: z.string().max(100).nullable().optional(),
  position: z.string().max(100).nullable().optional(),
  birthday: z
    .string()
    .transform(val => (val ? new Date(val) : null))
    .nullable()
    .optional(),
  notes: z.string().nullable().optional(),
  avatar_url: z.string().url().max(500).nullable().optional(),
  is_favorite: z.boolean().optional(),
  street: z.string().max(100).nullable().optional(),
  city: z.string().max(50).nullable().optional(),
  postal_code: z.string().max(10).nullable().optional(),
  country: z.string().max(50).nullable().optional(),
  branch_id: z.string().uuid().nullable().optional(),
  emails: z.array(contactEmailSchema).optional(),
  phones: z.array(contactPhoneSchema).optional(),
  emails_to_remove: z.array(z.string().uuid()).optional(),
  phones_to_remove: z.array(z.string().uuid()).optional(),
  tag_ids: z.array(z.string().uuid()).optional(),
});

const contactListQuerySchema = z.object({
  search: z.string().optional(),
  is_favorite: z
    .string()
    .transform(val => val === "true")
    .optional(),
  tag_ids: z
    .string()
    .transform(val => val.split(",").filter(Boolean))
    .optional(),
  branch_id: z.string().uuid().optional(),
  has_entity_link: z
    .string()
    .transform(val => val === "true")
    .optional(),
  entity_type: entityTypeEnum.optional(),
  letter: z
    .string()
    .length(1)
    .regex(/^[A-Za-z]$/)
    .optional(),
  include_archived: z
    .string()
    .transform(val => val === "true")
    .optional(),
  page: z
    .string()
    .transform(val => parseInt(val, 10))
    .default("1"),
  limit: z
    .string()
    .transform(val => Math.min(parseInt(val, 10) || 50, 100))
    .default("50"),
  sortBy: z.enum(["first_name", "last_name", "created_at", "updated_at"]).optional(),
  sortOrder: z.enum(["asc", "desc"]).optional(),
});

const bulkDeleteSchema = z.object({
  ids: z.array(z.string().uuid()).min(1, "At least one ID is required"),
});

const duplicateCheckSchema = z.object({
  first_name: z.string().min(1).max(50),
  last_name: z.string().min(1).max(50),
  emails: z.array(z.string().email()).optional(),
});

const entityLinkSchema = z.object({
  entity_type: entityTypeEnum,
  entity_id: z.string().min(1, "Entity ID is required"),
  relationship: z.string().max(50).optional(),
});

const guardianLinkSchema = z.object({
  student_id: z.string().min(1, "Student ID is required"),
  relationship_type: guardianRelationTypeEnum.optional(),
  is_primary: z.boolean().optional(),
});

const createTagSchema = z.object({
  name: z.string().min(1, "Tag name is required").max(50, "Tag name must be 50 characters or less"),
  color: z.string().regex(hexColorRegex, "Color must be a valid hex color (e.g., #FF5733)"),
  branch_id: z.string().uuid().nullable().optional(),
});

const updateTagSchema = z.object({
  name: z.string().min(1).max(50).optional(),
  color: z.string().regex(hexColorRegex).optional(),
  branch_id: z.string().uuid().nullable().optional(),
});

const idParamSchema = z.object({
  id: z.string().uuid("Invalid ID format"),
});

describe("Contact Validators", () => {
  describe("createContactSchema", () => {
    const validContact = {
      first_name: "Max",
      last_name: "Mustermann",
    };

    it("should accept valid contact with minimal fields", () => {
      expect(() => createContactSchema.parse(validContact)).not.toThrow();
    });

    it("should accept contact with all fields", () => {
      const fullContact = {
        ...validContact,
        company: "ACME Corp",
        position: "Manager",
        birthday: "1990-05-15",
        notes: "Important contact",
        avatar_url: "https://example.com/avatar.jpg",
        is_favorite: true,
        street: "Musterstraße 123",
        city: "Berlin",
        postal_code: "10115",
        country: "Germany",
        branch_id: "550e8400-e29b-41d4-a716-446655440000",
        emails: [
          { email: "max@example.com", label: "WORK", is_primary: true },
          { email: "max.private@example.com", label: "PERSONAL" },
        ],
        phones: [
          { phone: "+49 30 12345678", label: "WORK", is_primary: true },
          { phone: "+49 170 1234567", label: "MOBILE" },
        ],
        tag_ids: ["550e8400-e29b-41d4-a716-446655440000"],
      };

      expect(() => createContactSchema.parse(fullContact)).not.toThrow();
    });

    it("should reject missing first_name", () => {
      const { first_name, ...data } = validContact;
      expect(() => createContactSchema.parse(data)).toThrow();
    });

    it("should reject missing last_name", () => {
      const { last_name, ...data } = validContact;
      expect(() => createContactSchema.parse(data)).toThrow();
    });

    it("should reject first_name exceeding 50 characters", () => {
      const data = { ...validContact, first_name: "A".repeat(51) };
      expect(() => createContactSchema.parse(data)).toThrow(/50/);
    });

    it("should reject last_name exceeding 50 characters", () => {
      const data = { ...validContact, last_name: "A".repeat(51) };
      expect(() => createContactSchema.parse(data)).toThrow(/50/);
    });

    it("should accept null company", () => {
      const data = { ...validContact, company: null };
      expect(() => createContactSchema.parse(data)).not.toThrow();
    });

    it("should reject company exceeding 100 characters", () => {
      const data = { ...validContact, company: "A".repeat(101) };
      expect(() => createContactSchema.parse(data)).toThrow();
    });

    it("should reject invalid avatar_url", () => {
      const data = { ...validContact, avatar_url: "not-a-url" };
      expect(() => createContactSchema.parse(data)).toThrow();
    });

    it("should transform birthday string to Date", () => {
      const data = { ...validContact, birthday: "1990-05-15" };
      const result = createContactSchema.parse(data);
      expect(result.birthday).toBeInstanceOf(Date);
    });

    it("should accept null birthday", () => {
      const data = { ...validContact, birthday: null };
      expect(() => createContactSchema.parse(data)).not.toThrow();
    });

    it("should reject invalid branch_id format", () => {
      const data = { ...validContact, branch_id: "invalid-uuid" };
      expect(() => createContactSchema.parse(data)).toThrow();
    });
  });

  describe("contactEmailSchema", () => {
    it("should accept valid email", () => {
      const data = { email: "test@example.com" };
      expect(() => contactEmailSchema.parse(data)).not.toThrow();
    });

    it("should accept email with label", () => {
      const data = { email: "test@example.com", label: "WORK" };
      expect(() => contactEmailSchema.parse(data)).not.toThrow();
    });

    it("should accept all valid email labels", () => {
      const labels = Object.values(ContactEmailLabel);
      for (const label of labels) {
        const data = { email: "test@example.com", label };
        expect(() => contactEmailSchema.parse(data)).not.toThrow();
      }
    });

    it("should reject invalid email format", () => {
      const data = { email: "invalid-email" };
      expect(() => contactEmailSchema.parse(data)).toThrow(/email/i);
    });

    it("should reject email exceeding 100 characters", () => {
      const data = { email: "a".repeat(90) + "@example.com" };
      expect(() => contactEmailSchema.parse(data)).toThrow();
    });

    it("should reject invalid label", () => {
      const data = { email: "test@example.com", label: "INVALID" };
      expect(() => contactEmailSchema.parse(data)).toThrow();
    });
  });

  describe("contactPhoneSchema", () => {
    it("should accept valid phone", () => {
      const data = { phone: "+49 30 12345678" };
      expect(() => contactPhoneSchema.parse(data)).not.toThrow();
    });

    it("should accept phone with label", () => {
      const data = { phone: "+49 170 1234567", label: "MOBILE" };
      expect(() => contactPhoneSchema.parse(data)).not.toThrow();
    });

    it("should accept all valid phone labels", () => {
      const labels = Object.values(ContactPhoneLabel);
      for (const label of labels) {
        const data = { phone: "+49 30 12345678", label };
        expect(() => contactPhoneSchema.parse(data)).not.toThrow();
      }
    });

    it("should reject phone too short", () => {
      const data = { phone: "123" };
      expect(() => contactPhoneSchema.parse(data)).toThrow(/short/i);
    });

    it("should reject phone too long", () => {
      const data = { phone: "1".repeat(31) };
      expect(() => contactPhoneSchema.parse(data)).toThrow(/long/i);
    });

    it("should accept phone at minimum length", () => {
      const data = { phone: "12345" };
      expect(() => contactPhoneSchema.parse(data)).not.toThrow();
    });

    it("should accept phone at maximum length", () => {
      const data = { phone: "1".repeat(30) };
      expect(() => contactPhoneSchema.parse(data)).not.toThrow();
    });
  });

  describe("updateContactSchema", () => {
    it("should accept empty object", () => {
      expect(() => updateContactSchema.parse({})).not.toThrow();
    });

    it("should accept partial update", () => {
      const data = { first_name: "Updated" };
      expect(() => updateContactSchema.parse(data)).not.toThrow();
    });

    it("should accept emails_to_remove", () => {
      const data = {
        emails_to_remove: ["550e8400-e29b-41d4-a716-446655440000"],
      };
      expect(() => updateContactSchema.parse(data)).not.toThrow();
    });

    it("should accept phones_to_remove", () => {
      const data = {
        phones_to_remove: ["550e8400-e29b-41d4-a716-446655440000"],
      };
      expect(() => updateContactSchema.parse(data)).not.toThrow();
    });

    it("should reject invalid UUID in emails_to_remove", () => {
      const data = { emails_to_remove: ["invalid-uuid"] };
      expect(() => updateContactSchema.parse(data)).toThrow();
    });
  });

  describe("contactListQuerySchema", () => {
    it("should accept empty query", () => {
      const result = contactListQuerySchema.parse({});
      expect(result.page).toBe(1);
      expect(result.limit).toBe(50);
    });

    it("should transform is_favorite string to boolean", () => {
      const result = contactListQuerySchema.parse({ is_favorite: "true" });
      expect(result.is_favorite).toBe(true);

      const result2 = contactListQuerySchema.parse({ is_favorite: "false" });
      expect(result2.is_favorite).toBe(false);
    });

    it("should transform tag_ids string to array", () => {
      const result = contactListQuerySchema.parse({ tag_ids: "id1,id2,id3" });
      expect(result.tag_ids).toEqual(["id1", "id2", "id3"]);
    });

    it("should handle empty tag_ids", () => {
      const result = contactListQuerySchema.parse({ tag_ids: "" });
      expect(result.tag_ids).toEqual([]);
    });

    it("should accept valid letter filter", () => {
      const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
      for (const letter of letters) {
        expect(() => contactListQuerySchema.parse({ letter })).not.toThrow();
      }
    });

    it("should reject invalid letter filter", () => {
      expect(() => contactListQuerySchema.parse({ letter: "1" })).toThrow();
      expect(() => contactListQuerySchema.parse({ letter: "AB" })).toThrow();
      expect(() => contactListQuerySchema.parse({ letter: "!" })).toThrow();
    });

    it("should accept valid sortBy values", () => {
      const validSortBy = ["first_name", "last_name", "created_at", "updated_at"];
      for (const sortBy of validSortBy) {
        expect(() => contactListQuerySchema.parse({ sortBy })).not.toThrow();
      }
    });

    it("should reject invalid sortBy value", () => {
      expect(() => contactListQuerySchema.parse({ sortBy: "invalid" })).toThrow();
    });

    it("should accept valid sortOrder values", () => {
      expect(() => contactListQuerySchema.parse({ sortOrder: "asc" })).not.toThrow();
      expect(() => contactListQuerySchema.parse({ sortOrder: "desc" })).not.toThrow();
    });

    it("should cap limit at 100", () => {
      const result = contactListQuerySchema.parse({ limit: "200" });
      expect(result.limit).toBe(100);
    });

    it("should accept valid entity_type filter", () => {
      for (const entityType of Object.values(ContactEntityType)) {
        expect(() => contactListQuerySchema.parse({ entity_type: entityType })).not.toThrow();
      }
    });
  });

  describe("bulkDeleteSchema", () => {
    it("should accept array of valid UUIDs", () => {
      const data = {
        ids: [
          "550e8400-e29b-41d4-a716-446655440000",
          "550e8400-e29b-41d4-a716-446655440001",
        ],
      };
      expect(() => bulkDeleteSchema.parse(data)).not.toThrow();
    });

    it("should reject empty array", () => {
      const data = { ids: [] };
      expect(() => bulkDeleteSchema.parse(data)).toThrow(/at least one/i);
    });

    it("should reject invalid UUIDs", () => {
      const data = { ids: ["invalid-uuid"] };
      expect(() => bulkDeleteSchema.parse(data)).toThrow();
    });
  });

  describe("duplicateCheckSchema", () => {
    it("should accept valid duplicate check data", () => {
      const data = {
        first_name: "Max",
        last_name: "Mustermann",
      };
      expect(() => duplicateCheckSchema.parse(data)).not.toThrow();
    });

    it("should accept with emails array", () => {
      const data = {
        first_name: "Max",
        last_name: "Mustermann",
        emails: ["max@example.com", "max2@example.com"],
      };
      expect(() => duplicateCheckSchema.parse(data)).not.toThrow();
    });

    it("should reject invalid email in array", () => {
      const data = {
        first_name: "Max",
        last_name: "Mustermann",
        emails: ["invalid-email"],
      };
      expect(() => duplicateCheckSchema.parse(data)).toThrow();
    });

    it("should reject missing first_name", () => {
      const data = { last_name: "Mustermann" };
      expect(() => duplicateCheckSchema.parse(data)).toThrow();
    });
  });

  describe("entityLinkSchema", () => {
    it("should accept valid entity link", () => {
      const data = {
        entity_type: "STUDENT",
        entity_id: "student-123",
      };
      expect(() => entityLinkSchema.parse(data)).not.toThrow();
    });

    it("should accept all valid entity types", () => {
      for (const entity_type of Object.values(ContactEntityType)) {
        const data = { entity_type, entity_id: "id-123" };
        expect(() => entityLinkSchema.parse(data)).not.toThrow();
      }
    });

    it("should accept optional relationship", () => {
      const data = {
        entity_type: "STUDENT",
        entity_id: "student-123",
        relationship: "Primary Contact",
      };
      expect(() => entityLinkSchema.parse(data)).not.toThrow();
    });

    it("should reject missing entity_id", () => {
      const data = { entity_type: "STUDENT" };
      // When field is missing, Zod throws "Required" (not the custom min message)
      expect(() => entityLinkSchema.parse(data)).toThrow(/required/i);
    });

    it("should reject empty entity_id", () => {
      const data = { entity_type: "STUDENT", entity_id: "" };
      expect(() => entityLinkSchema.parse(data)).toThrow(/entity id/i);
    });

    it("should reject invalid entity_type", () => {
      const data = { entity_type: "INVALID", entity_id: "id-123" };
      expect(() => entityLinkSchema.parse(data)).toThrow();
    });

    it("should reject relationship exceeding 50 characters", () => {
      const data = {
        entity_type: "STUDENT",
        entity_id: "id-123",
        relationship: "A".repeat(51),
      };
      expect(() => entityLinkSchema.parse(data)).toThrow();
    });
  });

  describe("guardianLinkSchema", () => {
    it("should accept valid guardian link", () => {
      const data = {
        student_id: "student-123",
      };
      expect(() => guardianLinkSchema.parse(data)).not.toThrow();
    });

    it("should accept all valid relationship types", () => {
      for (const relationship_type of Object.values(GuardianRelationType)) {
        const data = { student_id: "student-123", relationship_type };
        expect(() => guardianLinkSchema.parse(data)).not.toThrow();
      }
    });

    it("should accept is_primary flag", () => {
      const data = {
        student_id: "student-123",
        relationship_type: "PARENT",
        is_primary: true,
      };
      expect(() => guardianLinkSchema.parse(data)).not.toThrow();
    });

    it("should reject missing student_id", () => {
      const data = { relationship_type: "PARENT" };
      // When field is missing, Zod throws "Required" (not the custom min message)
      expect(() => guardianLinkSchema.parse(data)).toThrow(/required/i);
    });

    it("should reject empty student_id", () => {
      const data = { student_id: "" };
      expect(() => guardianLinkSchema.parse(data)).toThrow(/student id/i);
    });
  });

  describe("createTagSchema", () => {
    it("should accept valid tag", () => {
      const data = {
        name: "VIP",
        color: "#FF5733",
      };
      expect(() => createTagSchema.parse(data)).not.toThrow();
    });

    it("should accept lowercase hex color", () => {
      const data = {
        name: "Test",
        color: "#ff5733",
      };
      expect(() => createTagSchema.parse(data)).not.toThrow();
    });

    it("should accept mixed case hex color", () => {
      const data = {
        name: "Test",
        color: "#Ff5733",
      };
      expect(() => createTagSchema.parse(data)).not.toThrow();
    });

    it("should reject invalid hex color formats", () => {
      const invalidColors = [
        "FF5733", // Missing #
        "#FF573", // Too short
        "#FF57333", // Too long
        "#GGGGGG", // Invalid hex characters
        "red", // Named color
        "#FF5733FF", // With alpha
      ];

      for (const color of invalidColors) {
        const data = { name: "Test", color };
        expect(() => createTagSchema.parse(data)).toThrow(/hex color/i);
      }
    });

    it("should reject missing name", () => {
      const data = { color: "#FF5733" };
      expect(() => createTagSchema.parse(data)).toThrow();
    });

    it("should reject empty name", () => {
      const data = { name: "", color: "#FF5733" };
      expect(() => createTagSchema.parse(data)).toThrow(/required/i);
    });

    it("should reject name exceeding 50 characters", () => {
      const data = { name: "A".repeat(51), color: "#FF5733" };
      expect(() => createTagSchema.parse(data)).toThrow(/50/);
    });

    it("should accept optional branch_id", () => {
      const data = {
        name: "Test",
        color: "#FF5733",
        branch_id: "550e8400-e29b-41d4-a716-446655440000",
      };
      expect(() => createTagSchema.parse(data)).not.toThrow();
    });

    it("should accept null branch_id", () => {
      const data = {
        name: "Test",
        color: "#FF5733",
        branch_id: null,
      };
      expect(() => createTagSchema.parse(data)).not.toThrow();
    });
  });

  describe("updateTagSchema", () => {
    it("should accept empty update", () => {
      expect(() => updateTagSchema.parse({})).not.toThrow();
    });

    it("should accept partial name update", () => {
      const data = { name: "Updated Tag" };
      expect(() => updateTagSchema.parse(data)).not.toThrow();
    });

    it("should accept partial color update", () => {
      const data = { color: "#00FF00" };
      expect(() => updateTagSchema.parse(data)).not.toThrow();
    });
  });

  describe("idParamSchema", () => {
    it("should accept valid UUID", () => {
      const data = { id: "550e8400-e29b-41d4-a716-446655440000" };
      expect(() => idParamSchema.parse(data)).not.toThrow();
    });

    it("should reject invalid UUID", () => {
      const data = { id: "invalid-uuid" };
      expect(() => idParamSchema.parse(data)).toThrow(/invalid.*id.*format/i);
    });

    it("should reject missing id", () => {
      const data = {};
      expect(() => idParamSchema.parse(data)).toThrow();
    });
  });
});
