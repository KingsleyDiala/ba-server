import {
  Contact,
  ContactEmailLabel,
  ContactPhoneLabel,
  ContactEntityType,
  GuardianRelationType,
  Prisma,
} from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { BadRequestError, ConflictError, NotFoundError } from "@/middleware/appError.js";
import { serviceMessages } from "@/utils/service-translation-helper.js";
import { checkBranchExist } from "./branches.js";
import { contactInclude, contactListInclude } from "./include-objects.js";
import { logger } from "@/utils/logger.js";

// =============================================================================
// Types
// =============================================================================

export interface ContactEmailInput {
  email: string;
  label?: ContactEmailLabel;
  is_primary?: boolean;
}

export interface ContactPhoneInput {
  phone: string;
  label?: ContactPhoneLabel;
  is_primary?: boolean;
}

export interface CreateContactInput {
  first_name: string;
  last_name: string;
  company?: string | null;
  position?: string | null;
  birthday?: Date | null;
  notes?: string | null;
  avatar_url?: string | null;
  is_favorite?: boolean;
  street?: string | null;
  city?: string | null;
  postal_code?: string | null;
  country?: string | null;
  branch_id?: string | null;
  emails?: ContactEmailInput[];
  phones?: ContactPhoneInput[];
  tag_ids?: string[];
}

export interface UpdateContactInput extends Partial<CreateContactInput> {
  // For updating, we may need to specify which emails/phones to update/remove
  emails_to_remove?: string[];
  phones_to_remove?: string[];
}

export interface ContactFilters {
  search?: string;
  is_favorite?: boolean;
  tag_ids?: string[];
  branch_id?: string;
  has_entity_link?: boolean;
  entity_type?: ContactEntityType;
  letter?: string; // A-Z filter
  include_archived?: boolean;
}

export interface ContactListOptions {
  filters?: ContactFilters;
  page?: number;
  limit?: number;
  sortBy?: "first_name" | "last_name" | "created_at" | "updated_at";
  sortOrder?: "asc" | "desc";
}

export interface EntityLinkInput {
  entity_type: ContactEntityType;
  entity_id: string;
  relationship?: string;
}

export interface GuardianLinkInput {
  student_id: string;
  relationship_type?: GuardianRelationType;
  is_primary?: boolean;
}

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Check if a contact exists by ID
 */
async function checkContactExists(id: string): Promise<boolean> {
  const contact = await prisma.contact.findFirst({
    where: { id, deleted_at: null },
    select: { id: true },
  });
  return !!contact;
}

/**
 * Check for potential duplicate contacts based on name and email
 */
async function findDuplicateContacts(
  first_name: string,
  last_name: string,
  emails?: string[],
  excludeId?: string
): Promise<Contact[]> {
  const conditions: Prisma.ContactWhereInput[] = [
    // Name match
    {
      first_name: { equals: first_name, mode: "insensitive" },
      last_name: { equals: last_name, mode: "insensitive" },
    },
  ];

  // Email match
  if (emails && emails.length > 0) {
    conditions.push({
      emails: {
        some: {
          email: { in: emails, mode: "insensitive" },
          deleted_at: null,
        },
      },
    });
  }

  const duplicates = await prisma.contact.findMany({
    where: {
      AND: [{ deleted_at: null }, excludeId ? { id: { not: excludeId } } : {}, { OR: conditions }],
    },
    include: contactListInclude,
    take: 10,
  });

  return duplicates;
}

/**
 * Build Prisma where clause from filters
 */
function buildWhereClause(filters?: ContactFilters): Prisma.ContactWhereInput {
  const where: Prisma.ContactWhereInput = {
    deleted_at: null,
  };

  if (!filters) {
    return where;
  }

  // Include archived contacts if requested
  if (filters.include_archived) {
    delete where.deleted_at;
  }

  // Search across name, company, emails, phones
  if (filters.search) {
    const searchTerm = filters.search.trim();
    where.OR = [
      { first_name: { contains: searchTerm, mode: "insensitive" } },
      { last_name: { contains: searchTerm, mode: "insensitive" } },
      { company: { contains: searchTerm, mode: "insensitive" } },
      {
        emails: {
          some: {
            email: { contains: searchTerm, mode: "insensitive" },
            deleted_at: null,
          },
        },
      },
      {
        phones: {
          some: {
            phone: { contains: searchTerm },
            deleted_at: null,
          },
        },
      },
    ];
  }

  // Favorites filter
  if (filters.is_favorite !== undefined) {
    where.is_favorite = filters.is_favorite;
  }

  // Tag filter
  if (filters.tag_ids && filters.tag_ids.length > 0) {
    where.tags = {
      some: {
        tag_id: { in: filters.tag_ids },
      },
    };
  }

  // Branch filter
  if (filters.branch_id) {
    where.branch_id = filters.branch_id;
  }

  // Entity link filter
  if (filters.has_entity_link !== undefined) {
    if (filters.has_entity_link) {
      where.entity_links = {
        some: { deleted_at: null },
      };
    } else {
      where.entity_links = {
        none: { deleted_at: null },
      };
    }
  }

  // Entity type filter
  if (filters.entity_type) {
    where.entity_links = {
      some: {
        entity_type: filters.entity_type,
        deleted_at: null,
      },
    };
  }

  // A-Z letter filter
  if (filters.letter) {
    where.last_name = {
      startsWith: filters.letter.toUpperCase(),
      mode: "insensitive",
    };
  }

  return where;
}

// =============================================================================
// CRUD Operations
// =============================================================================

/**
 * Get all contacts with pagination and filtering
 */
async function getAllContacts(options: ContactListOptions = {}) {
  const { filters, page = 1, limit = 50, sortBy = "last_name", sortOrder = "asc" } = options;

  const where = buildWhereClause(filters);
  const skip = (page - 1) * limit;

  const [contacts, total] = await Promise.all([
    prisma.contact.findMany({
      where,
      include: contactListInclude,
      orderBy: [
        { is_favorite: "desc" }, // Favorites first
        { [sortBy]: sortOrder },
      ],
      skip,
      take: limit,
    }),
    prisma.contact.count({ where }),
  ]);

  return {
    data: contacts,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

/**
 * Get a single contact by ID with full details
 */
async function getContact(id: string): Promise<Contact> {
  if (!id) {
    throw new BadRequestError(serviceMessages.validation.idRequired("contact"));
  }

  const contact = await prisma.contact.findFirst({
    where: { id, deleted_at: null },
    include: contactInclude,
  });

  if (!contact) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Contact"));
  }

  return contact;
}

/**
 * Create a new contact
 */
async function createContact(data: CreateContactInput): Promise<Contact> {
  // Validate branch if provided
  if (data.branch_id) {
    const branchExists = await checkBranchExist(data.branch_id);
    if (!branchExists) {
      throw new NotFoundError(serviceMessages.validation.recordNotFound("Branch"));
    }
  }

  // Validate tags if provided
  if (data.tag_ids && data.tag_ids.length > 0) {
    const existingTags = await prisma.contactTag.findMany({
      where: { id: { in: data.tag_ids }, deleted_at: null },
      select: { id: true },
    });
    if (existingTags.length !== data.tag_ids.length) {
      throw new NotFoundError(serviceMessages.validation.recordNotFound("ContactTag"));
    }
  }

  // Ensure at least one primary email if emails provided
  const emails = data.emails || [];
  if (emails.length > 0 && !emails.some(e => e.is_primary)) {
    emails[0].is_primary = true;
  }

  // Ensure at least one primary phone if phones provided
  const phones = data.phones || [];
  if (phones.length > 0 && !phones.some(p => p.is_primary)) {
    phones[0].is_primary = true;
  }

  const contact = await prisma.contact.create({
    data: {
      first_name: data.first_name,
      last_name: data.last_name,
      company: data.company,
      position: data.position,
      birthday: data.birthday,
      notes: data.notes,
      avatar_url: data.avatar_url,
      is_favorite: data.is_favorite ?? false,
      street: data.street,
      city: data.city,
      postal_code: data.postal_code,
      country: data.country,
      branch_id: data.branch_id,
      emails: {
        create: emails.map(email => ({
          email: email.email,
          label: email.label ?? ContactEmailLabel.PRIMARY,
          is_primary: email.is_primary ?? false,
        })),
      },
      phones: {
        create: phones.map(phone => ({
          phone: phone.phone,
          label: phone.label ?? ContactPhoneLabel.MOBILE,
          is_primary: phone.is_primary ?? false,
        })),
      },
      tags: data.tag_ids
        ? {
            create: data.tag_ids.map(tag_id => ({
              tag: { connect: { id: tag_id } },
            })),
          }
        : undefined,
    },
    include: contactInclude,
  });

  return contact;
}

/**
 * Update an existing contact
 */
async function updateContact(id: string, data: UpdateContactInput): Promise<Contact> {
  const exists = await checkContactExists(id);
  if (!exists) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Contact"));
  }

  // Validate branch if provided
  if (data.branch_id) {
    const branchExists = await checkBranchExist(data.branch_id);
    if (!branchExists) {
      throw new NotFoundError(serviceMessages.validation.recordNotFound("Branch"));
    }
  }

  // Validate tags if provided
  if (data.tag_ids && data.tag_ids.length > 0) {
    const existingTags = await prisma.contactTag.findMany({
      where: { id: { in: data.tag_ids }, deleted_at: null },
      select: { id: true },
    });
    if (existingTags.length !== data.tag_ids.length) {
      throw new NotFoundError(serviceMessages.validation.recordNotFound("ContactTag"));
    }
  }

  // Build update data
  const updateData: Prisma.ContactUpdateInput = {
    ...(data.first_name !== undefined && { first_name: data.first_name }),
    ...(data.last_name !== undefined && { last_name: data.last_name }),
    ...(data.company !== undefined && { company: data.company }),
    ...(data.position !== undefined && { position: data.position }),
    ...(data.birthday !== undefined && { birthday: data.birthday }),
    ...(data.notes !== undefined && { notes: data.notes }),
    ...(data.avatar_url !== undefined && { avatar_url: data.avatar_url }),
    ...(data.is_favorite !== undefined && { is_favorite: data.is_favorite }),
    ...(data.street !== undefined && { street: data.street }),
    ...(data.city !== undefined && { city: data.city }),
    ...(data.postal_code !== undefined && { postal_code: data.postal_code }),
    ...(data.country !== undefined && { country: data.country }),
    ...(data.branch_id !== undefined && { branch_id: data.branch_id }),
  };

  // Use transaction for complex updates
  const contact = await prisma.$transaction(async tx => {
    // Soft delete specified emails
    if (data.emails_to_remove && data.emails_to_remove.length > 0) {
      await tx.contactEmail.updateMany({
        where: {
          id: { in: data.emails_to_remove },
          contact_id: id,
        },
        data: { deleted_at: new Date() },
      });
    }

    // Soft delete specified phones
    if (data.phones_to_remove && data.phones_to_remove.length > 0) {
      await tx.contactPhone.updateMany({
        where: {
          id: { in: data.phones_to_remove },
          contact_id: id,
        },
        data: { deleted_at: new Date() },
      });
    }

    // Replace emails if provided (delete all existing, then create new)
    if (data.emails !== undefined) {
      // Delete all existing emails for this contact
      await tx.contactEmail.deleteMany({
        where: { contact_id: id },
      });

      // Create new emails if any
      if (data.emails.length > 0) {
        await tx.contactEmail.createMany({
          data: data.emails.map(email => ({
            contact_id: id,
            email: email.email,
            label: email.label ?? ContactEmailLabel.PRIMARY,
            is_primary: email.is_primary ?? false,
          })),
        });
      }
    }

    // Replace phones if provided (delete all existing, then create new)
    if (data.phones !== undefined) {
      // Delete all existing phones for this contact
      await tx.contactPhone.deleteMany({
        where: { contact_id: id },
      });

      // Create new phones if any
      if (data.phones.length > 0) {
        await tx.contactPhone.createMany({
          data: data.phones.map(phone => ({
            contact_id: id,
            phone: phone.phone,
            label: phone.label ?? ContactPhoneLabel.MOBILE,
            is_primary: phone.is_primary ?? false,
          })),
        });
      }
    }

    // Update tags if provided
    if (data.tag_ids !== undefined) {
      // Remove all existing tag assignments
      await tx.contactTagAssignment.deleteMany({
        where: { contact_id: id },
      });

      // Add new tag assignments
      if (data.tag_ids.length > 0) {
        await tx.contactTagAssignment.createMany({
          data: data.tag_ids.map(tag_id => ({
            contact_id: id,
            tag_id,
          })),
        });
      }
    }

    // Update contact
    return tx.contact.update({
      where: { id },
      data: updateData,
      include: contactInclude,
    });
  });

  return contact;
}

/**
 * Soft delete contacts
 */
async function deleteContacts(ids: string[]): Promise<Prisma.BatchPayload> {
  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    throw new BadRequestError(serviceMessages.validation.idsRequired("contact"));
  }

  // Verify all contacts exist
  const existingContacts = await prisma.contact.findMany({
    where: { id: { in: ids }, deleted_at: null },
    select: { id: true },
  });

  if (existingContacts.length !== ids.length) {
    const existingIds = existingContacts.map(c => c.id);
    const invalidIds = ids.filter(id => !existingIds.includes(id));
    throw new NotFoundError(
      serviceMessages.validation.invalidIds("contact", invalidIds.join(", "))
    );
  }

  return prisma.contact.updateMany({
    where: { id: { in: ids } },
    data: { deleted_at: new Date() },
  });
}

/**
 * Toggle favorite status
 */
async function toggleFavorite(id: string): Promise<Contact> {
  const contact = await prisma.contact.findFirst({
    where: { id, deleted_at: null },
    select: { id: true, is_favorite: true },
  });

  if (!contact) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Contact"));
  }

  return prisma.contact.update({
    where: { id },
    data: { is_favorite: !contact.is_favorite },
    include: contactInclude,
  });
}

// =============================================================================
// Entity Link Operations
// =============================================================================

/**
 * Add an entity link to a contact
 */
async function addEntityLink(contactId: string, link: EntityLinkInput): Promise<Contact> {
  const exists = await checkContactExists(contactId);
  if (!exists) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Contact"));
  }

  // Check if link already exists
  const existingLink = await prisma.contactEntityLink.findFirst({
    where: {
      contact_id: contactId,
      entity_type: link.entity_type,
      entity_id: link.entity_id,
      deleted_at: null,
    },
  });

  if (existingLink) {
    throw new ConflictError(serviceMessages.validation.alreadyExists("Entity link"));
  }

  // Verify the entity exists based on type
  let entityExists = false;
  switch (link.entity_type) {
    case ContactEntityType.STUDENT:
      entityExists = !!(await prisma.student.findFirst({
        where: { id: link.entity_id, deleted_at: null },
      }));
      break;
    case ContactEntityType.INSTRUCTOR:
      entityExists = !!(await prisma.drivingInstructor.findFirst({
        where: { id: link.entity_id, deleted_at: null },
      }));
      break;
    case ContactEntityType.BENEFACTOR:
      entityExists = !!(await prisma.benefactor.findFirst({
        where: { id: link.entity_id, deleted_at: null },
      }));
      break;
    case ContactEntityType.CUSTOMER:
      entityExists = !!(await prisma.customer.findFirst({
        where: { id: link.entity_id, deleted_at: null },
      }));
      break;
  }

  if (!entityExists) {
    throw new NotFoundError(
      serviceMessages.validation.recordNotFound(link.entity_type.toLowerCase())
    );
  }

  await prisma.contactEntityLink.create({
    data: {
      contact_id: contactId,
      entity_type: link.entity_type,
      entity_id: link.entity_id,
      relationship: link.relationship,
    },
  });

  return getContact(contactId);
}

/**
 * Remove an entity link from a contact
 */
async function removeEntityLink(contactId: string, linkId: string): Promise<Contact> {
  const link = await prisma.contactEntityLink.findFirst({
    where: { id: linkId, contact_id: contactId, deleted_at: null },
  });

  if (!link) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Entity link"));
  }

  await prisma.contactEntityLink.update({
    where: { id: linkId },
    data: { deleted_at: new Date() },
  });

  return getContact(contactId);
}

// =============================================================================
// Guardian Link Operations
// =============================================================================

/**
 * Add a guardian link to a contact
 */
async function addGuardianLink(contactId: string, link: GuardianLinkInput): Promise<Contact> {
  const exists = await checkContactExists(contactId);
  if (!exists) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Contact"));
  }

  // Verify student exists
  const studentExists = await prisma.student.findFirst({
    where: { id: link.student_id, deleted_at: null },
  });

  if (!studentExists) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Student"));
  }

  // Check if link already exists
  const existingLink = await prisma.contactGuardianLink.findFirst({
    where: {
      contact_id: contactId,
      student_id: link.student_id,
    },
  });

  if (existingLink) {
    throw new ConflictError(serviceMessages.validation.alreadyExists("Guardian link"));
  }

  // If this is marked as primary, unset other primary guardians for this student
  if (link.is_primary) {
    await prisma.contactGuardianLink.updateMany({
      where: { student_id: link.student_id, is_primary: true },
      data: { is_primary: false },
    });
  }

  await prisma.contactGuardianLink.create({
    data: {
      contact_id: contactId,
      student_id: link.student_id,
      relationship_type: link.relationship_type ?? GuardianRelationType.PARENT,
      is_primary: link.is_primary ?? false,
    },
  });

  return getContact(contactId);
}

/**
 * Remove a guardian link from a contact
 */
async function removeGuardianLink(contactId: string, linkId: string): Promise<Contact> {
  const link = await prisma.contactGuardianLink.findFirst({
    where: { id: linkId, contact_id: contactId },
  });

  if (!link) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Guardian link"));
  }

  await prisma.contactGuardianLink.delete({
    where: { id: linkId },
  });

  return getContact(contactId);
}

// =============================================================================
// Duplicate Detection
// =============================================================================

/**
 * Check for duplicate contacts before creation
 */
async function checkDuplicates(data: {
  first_name: string;
  last_name: string;
  emails?: string[];
}): Promise<{
  hasDuplicates: boolean;
  duplicates: Contact[];
}> {
  const duplicates = await findDuplicateContacts(data.first_name, data.last_name, data.emails);

  return {
    hasDuplicates: duplicates.length > 0,
    duplicates,
  };
}

// =============================================================================
// Statistics
// =============================================================================

/**
 * Get contact statistics
 */
async function getContactStats(branchId?: string) {
  const where: Prisma.ContactWhereInput = {
    deleted_at: null,
    ...(branchId && { branch_id: branchId }),
  };

  const [total, favorites, withEntityLinks, byTag] = await Promise.all([
    prisma.contact.count({ where }),
    prisma.contact.count({ where: { ...where, is_favorite: true } }),
    prisma.contact.count({
      where: {
        ...where,
        entity_links: { some: { deleted_at: null } },
      },
    }),
    prisma.contactTag.findMany({
      where: { deleted_at: null, ...(branchId && { branch_id: branchId }) },
      include: {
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
    }),
  ]);

  return {
    total,
    favorites,
    withEntityLinks,
    byTag: byTag.map(tag => ({
      id: tag.id,
      name: tag.name,
      color: tag.color,
      count: tag._count.contacts,
    })),
  };
}

// =============================================================================
// Auto-Create Contact for Entities
// =============================================================================

export interface AutoCreateContactInput {
  entity_type: ContactEntityType;
  entity_id: string;
  first_name: string;
  last_name: string;
  email?: string | null;
  phone?: string | null;
  street?: string | null;
  city?: string | null;
  postal_code?: string | null;
  country?: string | null;
  birthday?: Date | string | null;
  branch_id?: string | null;
  company?: string | null;
  position?: string | null;
}

/**
 * Auto-create a contact when an entity (student, instructor, benefactor) is created.
 * This creates a contact record and links it to the entity.
 * If a contact with the same entity link already exists, it returns that contact.
 *
 * This is designed to be non-blocking - errors are logged but don't fail entity creation.
 */
async function autoCreateContactForEntity(data: AutoCreateContactInput): Promise<Contact | null> {
  try {
    // Check if a contact already exists for this entity
    const existingLink = await prisma.contactEntityLink.findFirst({
      where: {
        entity_type: data.entity_type,
        entity_id: data.entity_id,
        deleted_at: null,
      },
      include: {
        contact: true,
      },
    });

    if (existingLink && existingLink.contact) {
      logger.info(`Contact already exists for ${data.entity_type} ${data.entity_id}`);
      return existingLink.contact;
    }

    // Build email array if provided
    const emails: ContactEmailInput[] = [];
    if (data.email) {
      emails.push({
        email: data.email,
        label: ContactEmailLabel.PRIMARY,
        is_primary: true,
      });
    }

    // Build phone array if provided
    const phones: ContactPhoneInput[] = [];
    if (data.phone) {
      phones.push({
        phone: data.phone,
        label: ContactPhoneLabel.MOBILE,
        is_primary: true,
      });
    }

    // Parse birthday if it's a string
    let birthday: Date | null = null;
    if (data.birthday) {
      birthday = typeof data.birthday === "string" ? new Date(data.birthday) : data.birthday;
    }

    // Create the contact
    const contact = await prisma.contact.create({
      data: {
        first_name: data.first_name,
        last_name: data.last_name,
        company: data.company,
        position: data.position,
        birthday: birthday,
        street: data.street,
        city: data.city,
        postal_code: data.postal_code,
        country: data.country,
        branch_id: data.branch_id,
        emails: {
          create: emails.map(email => ({
            email: email.email,
            label: email.label ?? ContactEmailLabel.PRIMARY,
            is_primary: email.is_primary ?? false,
          })),
        },
        phones: {
          create: phones.map(phone => ({
            phone: phone.phone,
            label: phone.label ?? ContactPhoneLabel.MOBILE,
            is_primary: phone.is_primary ?? false,
          })),
        },
        // Create the entity link at the same time
        entity_links: {
          create: {
            entity_type: data.entity_type,
            entity_id: data.entity_id,
          },
        },
      },
      include: contactInclude,
    });

    logger.info(`Auto-created contact ${contact.id} for ${data.entity_type} ${data.entity_id}`);

    return contact;
  } catch (error) {
    // Log error but don't fail entity creation
    logger.error(
      `Failed to auto-create contact for ${data.entity_type} ${data.entity_id}:`,
      error instanceof Error ? error.message : error
    );
    return null;
  }
}

// =============================================================================
// Exports
// =============================================================================

export {
  getAllContacts,
  getContact,
  createContact,
  updateContact,
  deleteContacts,
  toggleFavorite,
  addEntityLink,
  removeEntityLink,
  addGuardianLink,
  removeGuardianLink,
  checkDuplicates,
  findDuplicateContacts,
  checkContactExists,
  getContactStats,
  autoCreateContactForEntity,
};
