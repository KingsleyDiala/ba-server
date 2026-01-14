import { z } from "zod";
import {
  ContactEmailLabel,
  ContactPhoneLabel,
  ContactEntityType,
  GuardianRelationType,
} from "@prisma/client";
import { validateBody, validateParams, validateQuery } from "./zod-validation.js";

// =============================================================================
// Shared Schemas
// =============================================================================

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

// =============================================================================
// Contact Schemas
// =============================================================================

// Create contact schema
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

// Update contact schema (all fields optional)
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

// Contact list query schema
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

// Bulk delete schema
const bulkDeleteSchema = z.object({
  ids: z.array(z.string().uuid()).min(1, "At least one ID is required"),
});

// Duplicate check schema
const duplicateCheckSchema = z.object({
  first_name: z.string().min(1).max(50),
  last_name: z.string().min(1).max(50),
  emails: z.array(z.string().email()).optional(),
});

// =============================================================================
// Entity Link Schemas
// =============================================================================

const entityLinkSchema = z.object({
  entity_type: entityTypeEnum,
  entity_id: z.string().min(1, "Entity ID is required"),
  relationship: z.string().max(50).optional(),
});

// =============================================================================
// Guardian Link Schemas
// =============================================================================

const guardianLinkSchema = z.object({
  student_id: z.string().min(1, "Student ID is required"),
  relationship_type: guardianRelationTypeEnum.optional(),
  is_primary: z.boolean().optional(),
});

// =============================================================================
// Tag Schemas
// =============================================================================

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

const tagListQuerySchema = z.object({
  search: z.string().optional(),
  branch_id: z.string().uuid().optional(),
  include_deleted: z
    .string()
    .transform(val => val === "true")
    .optional(),
});

const setTagsSchema = z.object({
  tag_ids: z.array(z.string().uuid()),
});

// =============================================================================
// ID Param Schema
// =============================================================================

const idParamSchema = z.object({
  id: z.string().uuid("Invalid ID format"),
});

const contactIdParamSchema = z.object({
  contactId: z.string().uuid("Invalid contact ID format"),
});

const linkIdParamSchema = z.object({
  contactId: z.string().uuid("Invalid contact ID format"),
  linkId: z.string().uuid("Invalid link ID format"),
});

// =============================================================================
// Middleware Exports
// =============================================================================

// Contact validators
export const validateCreateContact = validateBody(createContactSchema);
export const validateUpdateContact = validateBody(updateContactSchema);
export const validateContactListQuery = validateQuery(contactListQuerySchema);
export const validateBulkDelete = validateBody(bulkDeleteSchema);
export const validateDuplicateCheck = validateBody(duplicateCheckSchema);

// Entity link validators
export const validateEntityLink = validateBody(entityLinkSchema);

// Guardian link validators
export const validateGuardianLink = validateBody(guardianLinkSchema);

// Tag validators
export const validateCreateTag = validateBody(createTagSchema);
export const validateUpdateTag = validateBody(updateTagSchema);
export const validateTagListQuery = validateQuery(tagListQuerySchema);
export const validateSetTags = validateBody(setTagsSchema);

// Param validators
export const validateIdParam = validateParams(idParamSchema);
export const validateContactIdParam = validateParams(contactIdParamSchema);
export const validateLinkIdParam = validateParams(linkIdParamSchema);

// Schema exports (for type inference)
export {
  createContactSchema,
  updateContactSchema,
  contactListQuerySchema,
  createTagSchema,
  updateTagSchema,
  entityLinkSchema,
  guardianLinkSchema,
};

// Type exports
export type CreateContactInput = z.infer<typeof createContactSchema>;
export type UpdateContactInput = z.infer<typeof updateContactSchema>;
export type ContactListQuery = z.infer<typeof contactListQuerySchema>;
export type CreateTagInput = z.infer<typeof createTagSchema>;
export type UpdateTagInput = z.infer<typeof updateTagSchema>;
export type EntityLinkInput = z.infer<typeof entityLinkSchema>;
export type GuardianLinkInput = z.infer<typeof guardianLinkSchema>;
