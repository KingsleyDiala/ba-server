import prisma from "../../../prismaClient.js";
import { BadRequestError, NotFoundError } from "@/middleware/appError.js";
import { serviceMessages } from "@/utils/service-translation-helper.js";
import { setEmailLabels } from "./email-label-service.js";

// =============================================================================
// Types
// =============================================================================

// Email folder enum (matches Prisma schema)
export type EmailFolder = "INBOX" | "SENT" | "DRAFTS" | "TRASH" | "SPAM" | "ARCHIVE";

export interface EmailFilters {
  email_account_id?: string;
  folder?: EmailFolder;
  is_read?: boolean;
  is_starred?: boolean;
  label_id?: string;
  label_ids?: string[];
  search?: string;
}

export interface EmailListOptions {
  filters?: EmailFilters;
  page?: number;
  limit?: number;
  sortBy?: "sent_at" | "received_at" | "subject" | "from_address";
  sortOrder?: "asc" | "desc";
}

export interface UpdateEmailInput {
  is_read?: boolean;
  is_starred?: boolean;
  is_flagged?: boolean;
  folder?: EmailFolder;
  label_ids?: string[];
}

export interface SearchEmailsOptions {
  email_account_id?: string;
  query: string;
  page?: number;
  limit?: number;
}

// Generic where input type for email queries
interface EmailWhereInput {
  deleted_at?: null | Date;
  email_account_id?: string;
  folder?: EmailFolder;
  is_read?: boolean;
  is_starred?: boolean;
  labels?: {
    some: {
      label_id: string | { in: string[] };
    };
  };
  OR?: Array<{
    subject?: { contains: string; mode: "insensitive" };
    from_address?: { contains: string; mode: "insensitive" };
    from_name?: { contains: string; mode: "insensitive" };
    body_text?: { contains: string; mode: "insensitive" };
  }>;
}

// =============================================================================
// Include Objects
// =============================================================================

const emailInclude = {
  attachments: true,
  labels: {
    include: {
      label: true,
    },
  },
  email_account: {
    select: {
      id: true,
      name: true,
      email_address: true,
    },
  },
};

const emailListInclude = {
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
};

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Check if an email exists by ID
 */
async function checkEmailExists(id: string): Promise<boolean> {
  const email = await (prisma as any).email.findFirst({
    where: { id, deleted_at: null },
    select: { id: true },
  });
  return !!email;
}

/**
 * Build Prisma where clause from filters
 */
function buildWhereClause(filters?: EmailFilters): EmailWhereInput {
  const where: EmailWhereInput = {
    deleted_at: null,
  };

  if (!filters) {
    return where;
  }

  // Filter by email account
  if (filters.email_account_id) {
    where.email_account_id = filters.email_account_id;
  }

  // Filter by folder
  if (filters.folder) {
    where.folder = filters.folder;
  }

  // Filter by read status
  if (filters.is_read !== undefined) {
    where.is_read = filters.is_read;
  }

  // Filter by starred status
  if (filters.is_starred !== undefined) {
    where.is_starred = filters.is_starred;
  }

  // Filter by label (single label)
  if (filters.label_id) {
    where.labels = {
      some: {
        label_id: filters.label_id,
      },
    };
  }

  // Filter by labels (multiple labels - match emails with ANY of these labels)
  if (filters.label_ids && filters.label_ids.length > 0) {
    where.labels = {
      some: {
        label_id: { in: filters.label_ids },
      },
    };
  }

  // Search across subject, from_address, body_text
  if (filters.search) {
    const searchTerm = filters.search.trim();
    where.OR = [
      { subject: { contains: searchTerm, mode: "insensitive" } },
      { from_address: { contains: searchTerm, mode: "insensitive" } },
      { from_name: { contains: searchTerm, mode: "insensitive" } },
      { body_text: { contains: searchTerm, mode: "insensitive" } },
    ];
  }

  return where;
}

// =============================================================================
// CRUD Operations
// =============================================================================

/**
 * Get all emails with pagination and filtering
 */
async function getAllEmails(options: EmailListOptions = {}) {
  const { filters, page = 1, limit = 50, sortBy = "received_at", sortOrder = "desc" } = options;

  const where = buildWhereClause(filters);
  const skip = (page - 1) * limit;

  const p = prisma as any;

  const [emails, total] = await Promise.all([
    p.email.findMany({
      where,
      include: emailListInclude,
      orderBy: { [sortBy]: sortOrder },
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

/**
 * Get a single email by ID with full details
 */
async function getEmail(id: string) {
  if (!id) {
    throw new BadRequestError(serviceMessages.validation.idRequired("email"));
  }

  const email = await (prisma as any).email.findFirst({
    where: { id, deleted_at: null },
    include: emailInclude,
  });

  if (!email) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Email"));
  }

  // Transform labels to flat array
  return {
    ...email,

    labels: email.labels.map((la: any) => la.label),
  };
}

/**
 * Update an email (mark read/unread, starred, move folder, assign labels)
 */
async function updateEmail(id: string, data: UpdateEmailInput) {
  const exists = await checkEmailExists(id);
  if (!exists) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Email"));
  }

  const updateData: Record<string, unknown> = {};

  if (data.is_read !== undefined) {
    updateData.is_read = data.is_read;
  }
  if (data.is_starred !== undefined) {
    updateData.is_starred = data.is_starred;
  }
  if (data.is_flagged !== undefined) {
    updateData.is_flagged = data.is_flagged;
  }
  if (data.folder !== undefined) {
    updateData.folder = data.folder;
  }

  // Update basic fields
  await (prisma as any).email.update({
    where: { id },
    data: updateData,
    include: emailInclude,
  });

  // Update labels if provided
  if (data.label_ids !== undefined) {
    await setEmailLabels(id, data.label_ids);
  }

  // Fetch the updated email with labels
  const updatedEmail = await (prisma as any).email.findUnique({
    where: { id },
    include: emailInclude,
  });

  // Transform labels to flat array
  return {
    ...updatedEmail,

    labels: updatedEmail.labels.map((la: any) => la.label),
  };
}

/**
 * Soft delete an email
 */
async function deleteEmail(id: string): Promise<void> {
  const exists = await checkEmailExists(id);
  if (!exists) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Email"));
  }

  await (prisma as any).email.update({
    where: { id },
    data: { deleted_at: new Date() },
  });
}

/**
 * Bulk update emails (mark read/unread, starred, move folder)
 */
async function bulkUpdateEmails(ids: string[], data: UpdateEmailInput): Promise<number> {
  if (!ids || ids.length === 0) {
    throw new BadRequestError(serviceMessages.validation.idsRequired("email"));
  }

  const p = prisma as any;

  // Verify all emails exist
  const existingEmails = await p.email.findMany({
    where: { id: { in: ids }, deleted_at: null },
    select: { id: true },
  });

  if (existingEmails.length !== ids.length) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Some emails"));
  }

  const updateData: Record<string, unknown> = {};

  if (data.is_read !== undefined) {
    updateData.is_read = data.is_read;
  }
  if (data.is_starred !== undefined) {
    updateData.is_starred = data.is_starred;
  }
  if (data.is_flagged !== undefined) {
    updateData.is_flagged = data.is_flagged;
  }
  if (data.folder !== undefined) {
    updateData.folder = data.folder;
  }

  const result = await p.email.updateMany({
    where: { id: { in: ids }, deleted_at: null },
    data: updateData,
  });

  return result.count;
}

/**
 * Bulk soft delete emails
 */
async function bulkDeleteEmails(ids: string[]): Promise<number> {
  if (!ids || ids.length === 0) {
    throw new BadRequestError(serviceMessages.validation.idsRequired("email"));
  }

  const result = await (prisma as any).email.updateMany({
    where: { id: { in: ids }, deleted_at: null },
    data: { deleted_at: new Date() },
  });

  return result.count;
}

/**
 * Search emails with full-text search
 */
async function searchEmails(options: SearchEmailsOptions) {
  const { email_account_id, query, page = 1, limit = 50 } = options;

  if (!query || query.trim().length === 0) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("search query"));
  }

  const searchTerm = query.trim();
  const skip = (page - 1) * limit;

  const where: EmailWhereInput = {
    deleted_at: null,
    OR: [
      { subject: { contains: searchTerm, mode: "insensitive" } },
      { from_address: { contains: searchTerm, mode: "insensitive" } },
      { from_name: { contains: searchTerm, mode: "insensitive" } },
      { body_text: { contains: searchTerm, mode: "insensitive" } },
    ],
  };

  if (email_account_id) {
    where.email_account_id = email_account_id;
  }

  const p = prisma as any;

  const [emails, total] = await Promise.all([
    p.email.findMany({
      where,
      include: emailListInclude,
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

/**
 * Get email statistics for an email account
 */
async function getEmailStats(emailAccountId: string) {
  const p = prisma as any;

  const [inbox, unread, starred, sent, drafts, trash, spam] = await Promise.all([
    p.email.count({
      where: { email_account_id: emailAccountId, folder: "INBOX", deleted_at: null },
    }),
    p.email.count({
      where: {
        email_account_id: emailAccountId,
        folder: "INBOX",
        is_read: false,
        deleted_at: null,
      },
    }),
    p.email.count({
      where: { email_account_id: emailAccountId, is_starred: true, deleted_at: null },
    }),
    p.email.count({
      where: { email_account_id: emailAccountId, folder: "SENT", deleted_at: null },
    }),
    p.emailDraft.count({
      where: { email_account_id: emailAccountId },
    }),
    p.email.count({
      where: { email_account_id: emailAccountId, folder: "TRASH", deleted_at: null },
    }),
    p.email.count({
      where: { email_account_id: emailAccountId, folder: "SPAM", deleted_at: null },
    }),
  ]);

  return {
    inbox,
    unread,
    starred,
    sent,
    drafts,
    trash,
    spam,
  };
}

// =============================================================================
// Exports
// =============================================================================

export {
  getAllEmails,
  getEmail,
  updateEmail,
  deleteEmail,
  bulkUpdateEmails,
  bulkDeleteEmails,
  searchEmails,
  getEmailStats,
  checkEmailExists,
};
