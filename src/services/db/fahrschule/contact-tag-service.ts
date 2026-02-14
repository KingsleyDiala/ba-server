import { ContactTag, Prisma } from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { BadRequestError, ConflictError, NotFoundError } from "@/middleware/appError.js";
import { serviceMessages } from "@/utils/service-translation-helper.js";
import { checkBranchExist } from "./branches.js";
import { contactTagInclude } from "./include-objects.js";

// =============================================================================
// Types
// =============================================================================

export interface CreateTagInput {
  name: string;
  color: string; // Hex color (e.g., "#FF5733")
  branch_id?: string | null;
}

export interface UpdateTagInput {
  name?: string;
  color?: string;
  branch_id?: string | null;
}

export interface TagFilters {
  search?: string;
  branch_id?: string;
  include_deleted?: boolean;
}

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Check if a tag exists by ID
 */
async function checkTagExists(id: string): Promise<boolean> {
  const tag = await prisma.contactTag.findFirst({
    where: { id, deleted_at: null },
    select: { id: true },
  });
  return !!tag;
}

/**
 * Validate hex color format
 */
function isValidHexColor(color: string): boolean {
  return /^#[0-9A-Fa-f]{6}$/.test(color);
}

// =============================================================================
// CRUD Operations
// =============================================================================

/**
 * Get all tags with optional filtering
 */
async function getAllTags(filters?: TagFilters) {
  const where: Prisma.ContactTagWhereInput = {
    deleted_at: null,
  };

  if (filters) {
    if (filters.include_deleted) {
      delete where.deleted_at;
    }

    if (filters.search) {
      where.name = { contains: filters.search, mode: "insensitive" };
    }

    if (filters.branch_id) {
      where.branch_id = filters.branch_id;
    }
  }

  const tags = await prisma.contactTag.findMany({
    where,
    include: {
      branch: true,
      _count: {
        select: {
          contacts: {
            where: {
              contact: { deleted_at: null },
            },
          },
        },
      },
    },
    orderBy: { name: "asc" },
  });

  return tags.map(tag => ({
    ...tag,
    contactCount: tag._count.contacts,
    _count: undefined,
  }));
}

/**
 * Get a single tag by ID
 */
async function getTag(id: string): Promise<ContactTag> {
  if (!id) {
    throw new BadRequestError(serviceMessages.validation.idRequired("tag"));
  }

  const tag = await prisma.contactTag.findFirst({
    where: { id, deleted_at: null },
    include: contactTagInclude,
  });

  if (!tag) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Tag"));
  }

  return tag;
}

/**
 * Create a new tag
 */
async function createTag(data: CreateTagInput): Promise<ContactTag> {
  // Validate color format (expects #RRGGBB hex format)
  if (!isValidHexColor(data.color)) {
    throw new BadRequestError(serviceMessages.validation.invalidFormat("color"));
  }

  // Check for duplicate name
  const existingTag = await prisma.contactTag.findFirst({
    where: {
      name: { equals: data.name, mode: "insensitive" },
      deleted_at: null,
      ...(data.branch_id ? { branch_id: data.branch_id } : {}),
    },
  });

  if (existingTag) {
    throw new ConflictError(serviceMessages.validation.alreadyExists("Tag with this name"));
  }

  // Validate branch if provided
  if (data.branch_id) {
    const branchExists = await checkBranchExist(data.branch_id);
    if (!branchExists) {
      throw new NotFoundError(serviceMessages.validation.recordNotFound("Branch"));
    }
  }

  const tag = await prisma.contactTag.create({
    data: {
      name: data.name,
      color: data.color.toUpperCase(),
      branch_id: data.branch_id,
    },
    include: {
      branch: true,
    },
  });

  return tag;
}

/**
 * Update an existing tag
 */
async function updateTag(id: string, data: UpdateTagInput): Promise<ContactTag> {
  const exists = await checkTagExists(id);
  if (!exists) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Tag"));
  }

  // Validate color format if provided (expects #RRGGBB hex format)
  if (data.color && !isValidHexColor(data.color)) {
    throw new BadRequestError(serviceMessages.validation.invalidFormat("color"));
  }

  // Check for duplicate name if name is being changed
  if (data.name) {
    const existingTag = await prisma.contactTag.findFirst({
      where: {
        name: { equals: data.name, mode: "insensitive" },
        id: { not: id },
        deleted_at: null,
        ...(data.branch_id ? { branch_id: data.branch_id } : {}),
      },
    });

    if (existingTag) {
      throw new ConflictError(serviceMessages.validation.alreadyExists("Tag with this name"));
    }
  }

  // Validate branch if provided
  if (data.branch_id) {
    const branchExists = await checkBranchExist(data.branch_id);
    if (!branchExists) {
      throw new NotFoundError(serviceMessages.validation.recordNotFound("Branch"));
    }
  }

  const tag = await prisma.contactTag.update({
    where: { id },
    data: {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.color !== undefined && { color: data.color.toUpperCase() }),
      ...(data.branch_id !== undefined && { branch_id: data.branch_id }),
    },
    include: {
      branch: true,
    },
  });

  return tag;
}

/**
 * Soft delete a tag
 */
async function deleteTag(id: string): Promise<ContactTag> {
  const exists = await checkTagExists(id);
  if (!exists) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Tag"));
  }

  // Use transaction to ensure atomicity
  return prisma.$transaction(async tx => {
    // Soft delete the tag
    const tag = await tx.contactTag.update({
      where: { id },
      data: { deleted_at: new Date() },
    });

    // Also remove all tag assignments
    await tx.contactTagAssignment.deleteMany({
      where: { tag_id: id },
    });

    return tag;
  });
}

/**
 * Bulk delete tags
 */
async function deleteTags(ids: string[]): Promise<Prisma.BatchPayload> {
  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    throw new BadRequestError(serviceMessages.validation.idsRequired("tag"));
  }

  // Verify all tags exist
  const existingTags = await prisma.contactTag.findMany({
    where: { id: { in: ids }, deleted_at: null },
    select: { id: true },
  });

  if (existingTags.length !== ids.length) {
    const existingIds = existingTags.map(t => t.id);
    const invalidIds = ids.filter(id => !existingIds.includes(id));
    throw new NotFoundError(serviceMessages.validation.invalidIds("tag", invalidIds.join(", ")));
  }

  // Remove all tag assignments first
  await prisma.contactTagAssignment.deleteMany({
    where: { tag_id: { in: ids } },
  });

  // Soft delete the tags
  return prisma.contactTag.updateMany({
    where: { id: { in: ids } },
    data: { deleted_at: new Date() },
  });
}

// =============================================================================
// Tag Assignment Operations
// =============================================================================

/**
 * Assign tags to a contact
 */
async function assignTagsToContact(contactId: string, tagIds: string[]): Promise<void> {
  // Verify contact exists
  const contactExists = await prisma.contact.findFirst({
    where: { id: contactId, deleted_at: null },
    select: { id: true },
  });

  if (!contactExists) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Contact"));
  }

  // Verify all tags exist
  const existingTags = await prisma.contactTag.findMany({
    where: { id: { in: tagIds }, deleted_at: null },
    select: { id: true },
  });

  if (existingTags.length !== tagIds.length) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Tag"));
  }

  // Get existing assignments
  const existingAssignments = await prisma.contactTagAssignment.findMany({
    where: { contact_id: contactId },
    select: { tag_id: true },
  });
  const existingTagIds = existingAssignments.map(a => a.tag_id);

  // Filter out already assigned tags
  const newTagIds = tagIds.filter(id => !existingTagIds.includes(id));

  // Create new assignments
  if (newTagIds.length > 0) {
    await prisma.contactTagAssignment.createMany({
      data: newTagIds.map(tag_id => ({
        contact_id: contactId,
        tag_id,
      })),
      skipDuplicates: true,
    });
  }
}

/**
 * Remove tags from a contact
 */
async function removeTagsFromContact(contactId: string, tagIds: string[]): Promise<void> {
  await prisma.contactTagAssignment.deleteMany({
    where: {
      contact_id: contactId,
      tag_id: { in: tagIds },
    },
  });
}

/**
 * Set tags for a contact (replaces all existing assignments)
 */
async function setContactTags(contactId: string, tagIds: string[]): Promise<void> {
  // Verify contact exists
  const contactExists = await prisma.contact.findFirst({
    where: { id: contactId, deleted_at: null },
    select: { id: true },
  });

  if (!contactExists) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Contact"));
  }

  // Verify all tags exist if any provided
  if (tagIds.length > 0) {
    const existingTags = await prisma.contactTag.findMany({
      where: { id: { in: tagIds }, deleted_at: null },
      select: { id: true },
    });

    if (existingTags.length !== tagIds.length) {
      throw new NotFoundError(serviceMessages.validation.recordNotFound("Tag"));
    }
  }

  await prisma.$transaction([
    // Remove all existing assignments
    prisma.contactTagAssignment.deleteMany({
      where: { contact_id: contactId },
    }),
    // Create new assignments
    ...(tagIds.length > 0
      ? [
          prisma.contactTagAssignment.createMany({
            data: tagIds.map(tag_id => ({
              contact_id: contactId,
              tag_id,
            })),
          }),
        ]
      : []),
  ]);
}

// =============================================================================
// Predefined Tags
// =============================================================================

/**
 * Default tag colors for predefined categories
 */
const DEFAULT_TAG_COLORS = {
  FAMILY: "#4CAF50", // Green
  WORK: "#2196F3", // Blue
  FRIEND: "#FF9800", // Orange
  VIP: "#9C27B0", // Purple
  EMERGENCY: "#F44336", // Red
  GUARDIAN: "#00BCD4", // Cyan
  STUDENT_CONTACT: "#795548", // Brown
  INSTRUCTOR_CONTACT: "#607D8B", // Blue Grey
};

/**
 * Create predefined tags for a branch
 */
async function createPredefinedTags(branchId?: string): Promise<ContactTag[]> {
  const predefinedTags = [
    { name: "Familie", color: DEFAULT_TAG_COLORS.FAMILY },
    { name: "Arbeit", color: DEFAULT_TAG_COLORS.WORK },
    { name: "Freund", color: DEFAULT_TAG_COLORS.FRIEND },
    { name: "VIP", color: DEFAULT_TAG_COLORS.VIP },
    { name: "Notfallkontakt", color: DEFAULT_TAG_COLORS.EMERGENCY },
    { name: "Erziehungsberechtigter", color: DEFAULT_TAG_COLORS.GUARDIAN },
  ];

  const createdTags: ContactTag[] = [];

  for (const tagData of predefinedTags) {
    // Check if tag already exists
    const existing = await prisma.contactTag.findFirst({
      where: {
        name: { equals: tagData.name, mode: "insensitive" },
        branch_id: branchId ?? null,
        deleted_at: null,
      },
    });

    if (!existing) {
      const tag = await prisma.contactTag.create({
        data: {
          name: tagData.name,
          color: tagData.color,
          branch_id: branchId,
        },
      });
      createdTags.push(tag);
    }
  }

  return createdTags;
}

// =============================================================================
// Exports
// =============================================================================

export {
  getAllTags,
  getTag,
  createTag,
  updateTag,
  deleteTag,
  deleteTags,
  checkTagExists,
  assignTagsToContact,
  removeTagsFromContact,
  setContactTags,
  createPredefinedTags,
  DEFAULT_TAG_COLORS,
};
