import prisma from "../../../prismaClient.js";
import { BadRequestError, ConflictError, NotFoundError } from "@/middleware/appError.js";
import { serviceMessages } from "@/utils/service-translation-helper.js";
import { checkEmailAccountExists } from "./email-account-service.js";
import { checkEmailExists } from "./email-service.js";
import {
  addImapKeywords,
  removeImapKeywords,
  updateImapKeyword,
} from "@/services/email/imap-service.js";

// =============================================================================
// Types
// =============================================================================

export interface CreateLabelInput {
  email_account_id: string;
  name: string;
  color: string; // Hex color (e.g., "#FF5733")
}

export interface UpdateLabelInput {
  name?: string;
  color?: string;
}

export interface LabelFilters {
  email_account_id?: string;
  search?: string;
  include_deleted?: boolean;
}

// Generic where input type for label queries
interface LabelWhereInput {
  deleted_at?: null | Date;
  email_account_id?: string;
  name?: { contains: string; mode: "insensitive" } | { equals: string; mode: "insensitive" };
  id?: { not: string };
}

// Generic where input type for email queries
interface EmailWhereInput {
  deleted_at?: null;
  labels?: {
    some: {
      label_id: string;
    };
  };
}

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Check if a label exists by ID
 */
async function checkLabelExists(id: string): Promise<boolean> {
  const label = await (prisma as any).emailLabel.findFirst({
    where: { id, deleted_at: null },
    select: { id: true },
  });
  return !!label;
}

/**
 * Validate color format (hex or Tailwind class)
 */
function isValidHexColor(color: string): boolean {
  // Allow hex colors: #RRGGBB or #RRGGBBAA (with alpha)
  const hexPattern = /^#[0-9A-Fa-f]{6}([0-9A-Fa-f]{2})?$/;
  // Allow Tailwind color classes: bg-{color}-{shade}
  const tailwindPattern =
    /^bg-(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-(50|100|200|300|400|500|600|700|800|900|950)$/;

  return hexPattern.test(color) || tailwindPattern.test(color);
}

/**
 * Normalize color value for storage
 * - Hex colors are converted to uppercase
 * - Tailwind classes are kept as-is (lowercase)
 */
function normalizeColor(color: string): string {
  if (color.startsWith("#")) {
    return color.toUpperCase();
  }
  return color; // Tailwind class, keep as-is
}

// =============================================================================
// CRUD Operations
// =============================================================================

/**
 * Get all labels with optional filtering
 */
async function getAllLabels(filters?: LabelFilters) {
  const where: LabelWhereInput = {
    deleted_at: null,
  };

  if (filters) {
    if (filters.include_deleted) {
      delete where.deleted_at;
    }

    if (filters.email_account_id) {
      where.email_account_id = filters.email_account_id;
    }

    if (filters.search) {
      where.name = { contains: filters.search, mode: "insensitive" };
    }
  }

  const labels = await (prisma as any).emailLabel.findMany({
    where,
    include: {
      _count: {
        select: {
          assignments: {
            where: {
              email: { deleted_at: null },
            },
          },
        },
      },
    },
    orderBy: { name: "asc" },
  });

  return labels.map((label: any) => ({
    ...label,
    emailCount: label._count.assignments,
    _count: undefined,
  }));
}

/**
 * Get a single label by ID
 */
async function getLabel(id: string) {
  if (!id) {
    throw new BadRequestError(serviceMessages.validation.idRequired("label"));
  }

  const label = await (prisma as any).emailLabel.findFirst({
    where: { id, deleted_at: null },
    include: {
      email_account: {
        select: {
          id: true,
          name: true,
          email_address: true,
        },
      },
      _count: {
        select: {
          assignments: {
            where: {
              email: { deleted_at: null },
            },
          },
        },
      },
    },
  });

  if (!label) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Label"));
  }

  return {
    ...label,
    emailCount: label._count.assignments,
    _count: undefined,
  };
}

/**
 * Create a new label
 */
async function createLabel(data: CreateLabelInput) {
  // Validate required fields
  if (!data.email_account_id) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("email_account_id"));
  }

  if (!data.name || data.name.trim().length === 0) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("name"));
  }

  if (!data.color) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("color"));
  }

  // Validate color format (expects #RRGGBB hex format)
  if (!isValidHexColor(data.color)) {
    throw new BadRequestError(serviceMessages.validation.invalidFormat("color"));
  }

  // Check if email account exists
  const accountExists = await checkEmailAccountExists(data.email_account_id);
  if (!accountExists) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("EmailAccount"));
  }

  // Check for duplicate name within the same email account

  const existingLabel = await (prisma as any).emailLabel.findFirst({
    where: {
      email_account_id: data.email_account_id,
      name: { equals: data.name, mode: "insensitive" },
      deleted_at: null,
    },
  });

  if (existingLabel) {
    throw new ConflictError(serviceMessages.validation.alreadyExists("Label with this name"));
  }

  const label = await (prisma as any).emailLabel.create({
    data: {
      email_account_id: data.email_account_id,
      name: data.name.trim(),
      color: normalizeColor(data.color),
    },
    include: {
      email_account: {
        select: {
          id: true,
          name: true,
          email_address: true,
        },
      },
    },
  });

  return label;
}

/**
 * Update an existing label
 */
async function updateLabel(id: string, data: UpdateLabelInput) {
  const p = prisma as any;

  const label = await p.emailLabel.findFirst({
    where: { id, deleted_at: null },
    select: { id: true, email_account_id: true, name: true },
  });

  if (!label) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Label"));
  }

  // Validate color format if provided (expects #RRGGBB hex format)
  if (data.color && !isValidHexColor(data.color)) {
    throw new BadRequestError(serviceMessages.validation.invalidFormat("color"));
  }

  // Check for duplicate name if name is being changed
  if (data.name) {
    const existingLabel = await p.emailLabel.findFirst({
      where: {
        email_account_id: label.email_account_id,
        name: { equals: data.name, mode: "insensitive" },
        id: { not: id },
        deleted_at: null,
      },
    });

    if (existingLabel) {
      throw new ConflictError(serviceMessages.validation.alreadyExists("Label with this name"));
    }
  }

  // Store old name for IMAP keyword update
  const oldName = label.name;
  const isNameChanged = data.name && data.name.trim() !== oldName;

  // Get all emails with this label (for IMAP sync if name changed)
  let emailIds: string[] = [];
  if (isNameChanged) {
    const assignments = await p.emailLabelAssignment.findMany({
      where: { label_id: id },
      select: { email_id: true },
    });
    emailIds = assignments.map((a: any) => a.email_id);
  }

  const updatedLabel = await p.emailLabel.update({
    where: { id },
    data: {
      ...(data.name !== undefined && { name: data.name.trim() }),
      ...(data.color !== undefined && { color: normalizeColor(data.color) }),
    },
    include: {
      email_account: {
        select: {
          id: true,
          name: true,
          email_address: true,
        },
      },
    },
  });

  // Sync label rename to IMAP keywords (two-way sync)
  // This happens after the database update to not block the operation
  if (isNameChanged && emailIds.length > 0) {
    const newName = data.name!.trim();
    // Update keyword on all emails in parallel (best-effort)
    await Promise.allSettled(
      emailIds.map((emailId: string) => updateImapKeyword(emailId, oldName, newName))
    );
  }

  return updatedLabel;
}

/**
 * Soft delete a label
 */
async function deleteLabel(id: string): Promise<void> {
  const exists = await checkLabelExists(id);
  if (!exists) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Label"));
  }

  const p = prisma as any;

  // Get label info and all emails that have this label (for IMAP sync)
  const label = await p.emailLabel.findUnique({
    where: { id },
    select: { name: true },
  });

  const assignments = await p.emailLabelAssignment.findMany({
    where: { label_id: id },
    select: { email_id: true },
  });

  const emailIds = assignments.map((a: any) => a.email_id);

  // Use transaction to ensure atomicity
  await p.$transaction(async (tx: any) => {
    // Soft delete the label
    await tx.emailLabel.update({
      where: { id },
      data: { deleted_at: new Date() },
    });

    // Remove all label assignments
    await tx.emailLabelAssignment.deleteMany({
      where: { label_id: id },
    });
  });

  // Sync removal to IMAP keywords for all affected emails (two-way sync)
  // This happens after the transaction to not block the database operation
  if (label && emailIds.length > 0) {
    const labelName = label.name;
    // Remove keyword from all emails in parallel (best-effort)
    await Promise.allSettled(
      emailIds.map((emailId: string) => removeImapKeywords(emailId, [labelName]))
    );
  }
}

/**
 * Bulk delete labels
 */
async function deleteLabels(ids: string[]): Promise<number> {
  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    throw new BadRequestError(serviceMessages.validation.idsRequired("label"));
  }

  const p = prisma as any;

  // Verify all labels exist
  const existingLabels = await p.emailLabel.findMany({
    where: { id: { in: ids }, deleted_at: null },
    select: { id: true },
  });

  if (existingLabels.length !== ids.length) {
    const existingIds = existingLabels.map((l: any) => l.id);
    const invalidIds = ids.filter(id => !existingIds.includes(id));
    throw new NotFoundError(serviceMessages.validation.invalidIds("label", invalidIds.join(", ")));
  }

  // Remove all label assignments first
  await p.emailLabelAssignment.deleteMany({
    where: { label_id: { in: ids } },
  });

  // Soft delete the labels
  const result = await p.emailLabel.updateMany({
    where: { id: { in: ids } },
    data: { deleted_at: new Date() },
  });

  return result.count;
}

// =============================================================================
// Label Assignment Operations
// =============================================================================

/**
 * Assign labels to an email
 */
async function assignLabelsToEmail(emailId: string, labelIds: string[]): Promise<void> {
  // Verify email exists
  const emailExists = await checkEmailExists(emailId);
  if (!emailExists) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Email"));
  }

  if (!labelIds || labelIds.length === 0) {
    return;
  }

  const p = prisma as any;

  // Verify all labels exist
  const existingLabels = await p.emailLabel.findMany({
    where: { id: { in: labelIds }, deleted_at: null },
    select: { id: true },
  });

  if (existingLabels.length !== labelIds.length) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Label"));
  }

  // Get existing assignments
  const existingAssignments = await p.emailLabelAssignment.findMany({
    where: { email_id: emailId },
    select: { label_id: true },
  });

  const existingLabelIds = existingAssignments.map((a: any) => a.label_id);

  // Filter out already assigned labels
  const newLabelIds = labelIds.filter(id => !existingLabelIds.includes(id));

  // Create new assignments
  if (newLabelIds.length > 0) {
    await p.emailLabelAssignment.createMany({
      data: newLabelIds.map(label_id => ({
        email_id: emailId,
        label_id,
      })),
      skipDuplicates: true,
    });

    // Sync new labels to IMAP keywords (two-way sync)
    // Get label names for the newly assigned labels
    const newLabels = await p.emailLabel.findMany({
      where: { id: { in: newLabelIds } },
      select: { name: true },
    });

    const labelNames = newLabels.map((label: any) => label.name);
    if (labelNames.length > 0) {
      // Best-effort sync - don't fail if IMAP sync fails
      await addImapKeywords(emailId, labelNames);
    }
  }
}

/**
 * Remove labels from an email
 */
async function removeLabelsFromEmail(emailId: string, labelIds: string[]): Promise<void> {
  if (!labelIds || labelIds.length === 0) {
    return;
  }

  const p = prisma as any;

  // Get label names before removing (for IMAP sync)
  const labels = await p.emailLabel.findMany({
    where: { id: { in: labelIds } },
    select: { name: true },
  });

  const labelNames = labels.map((label: any) => label.name);

  // Remove from database
  await p.emailLabelAssignment.deleteMany({
    where: {
      email_id: emailId,
      label_id: { in: labelIds },
    },
  });

  // Sync removal to IMAP keywords (two-way sync)
  if (labelNames.length > 0) {
    // Best-effort sync - don't fail if IMAP sync fails
    await removeImapKeywords(emailId, labelNames);
  }
}

/**
 * Set labels for an email (replaces all existing assignments)
 */
async function setEmailLabels(emailId: string, labelIds: string[]): Promise<void> {
  // Verify email exists
  const emailExists = await checkEmailExists(emailId);
  if (!emailExists) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Email"));
  }

  const p = prisma as any;

  // Verify all labels exist if any provided
  if (labelIds.length > 0) {
    const existingLabels = await p.emailLabel.findMany({
      where: { id: { in: labelIds }, deleted_at: null },
      select: { id: true },
    });

    if (existingLabels.length !== labelIds.length) {
      throw new NotFoundError(serviceMessages.validation.recordNotFound("Label"));
    }
  }

  await p.$transaction([
    // Remove all existing assignments
    p.emailLabelAssignment.deleteMany({
      where: { email_id: emailId },
    }),
    // Create new assignments
    ...(labelIds.length > 0
      ? [
          p.emailLabelAssignment.createMany({
            data: labelIds.map(label_id => ({
              email_id: emailId,
              label_id,
            })),
          }),
        ]
      : []),
  ]);
}

/**
 * Get emails by label
 */
async function getEmailsByLabel(labelId: string, page = 1, limit = 50) {
  // Verify label exists
  const labelExists = await checkLabelExists(labelId);
  if (!labelExists) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Label"));
  }

  const skip = (page - 1) * limit;

  const where: EmailWhereInput = {
    deleted_at: null,
    labels: {
      some: {
        label_id: labelId,
      },
    },
  };

  const p = prisma as any;

  const [emails, total] = await Promise.all([
    p.email.findMany({
      where,
      include: {
        attachments: {
          select: {
            id: true,
            filename: true,
            content_type: true,
            size: true,
          },
        },
        labels: {
          include: {
            label: {
              select: {
                id: true,
                name: true,
                color: true,
              },
            },
          },
        },
      },
      orderBy: { received_at: "desc" },
      skip,
      take: limit,
    }),
    p.email.count({ where }),
  ]);

  // Transform labels to flat array

  const transformedEmails = emails.map((email: any) => ({
    ...email,

    labels: email.labels.map((la: any) => la.label),
  }));

  return {
    data: transformedEmails,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

// =============================================================================
// Exports
// =============================================================================

export {
  getAllLabels,
  getLabel,
  createLabel,
  updateLabel,
  deleteLabel,
  deleteLabels,
  checkLabelExists,
  assignLabelsToEmail,
  removeLabelsFromEmail,
  setEmailLabels,
  getEmailsByLabel,
};
