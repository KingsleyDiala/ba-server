import prisma from "../../../prismaClient.js";
import { BadRequestError, NotFoundError } from "@/middleware/appError.js";
import { serviceMessages } from "@/utils/service-translation-helper.js";

// =============================================================================
// Types
// =============================================================================

export interface CreateDraftInput {
  email_account_id: string;
  created_by_account_id: string;
  to_addresses?: string[];
  cc_addresses?: string[];
  bcc_addresses?: string[];
  subject?: string;
  body_html?: string;
  reply_to_email_id?: string;
}

export interface UpdateDraftInput {
  to_addresses?: string[];
  cc_addresses?: string[];
  bcc_addresses?: string[];
  subject?: string;
  body_html?: string;
  reply_to_email_id?: string | null;
}

export interface DraftFilters {
  email_account_id?: string;
  created_by_account_id?: string;
  search?: string;
}

export interface DraftListOptions {
  filters?: DraftFilters;
  page?: number;
  limit?: number;
  sortBy?: "created_at" | "updated_at" | "subject";
  sortOrder?: "asc" | "desc";
}

// Generic where input type for draft queries
interface DraftWhereInput {
  email_account_id?: string;
  created_by_account_id?: string;
  OR?: Array<{
    subject?: { contains: string; mode: "insensitive" };
    body_html?: { contains: string; mode: "insensitive" };
  }>;
}

// =============================================================================
// Include Objects
// =============================================================================

const draftInclude = {
  attachments: true,
  email_account: {
    select: {
      id: true,
      name: true,
      email_address: true,
    },
  },
  created_by: {
    select: {
      id: true,
      email: true,
      first_name: true,
      last_name: true,
    },
  },
};

const draftListInclude = {
  attachments: {
    select: {
      id: true,
      filename: true,
      content_type: true,
      size: true,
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

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Check if a draft exists by ID
 */
async function checkDraftExists(id: string): Promise<boolean> {
  const draft = await (prisma as any).emailDraft.findFirst({
    where: { id },
    select: { id: true },
  });
  return !!draft;
}

/**
 * Build Prisma where clause from filters
 */
function buildWhereClause(filters?: DraftFilters): DraftWhereInput {
  const where: DraftWhereInput = {};

  if (!filters) {
    return where;
  }

  // Filter by email account
  if (filters.email_account_id) {
    where.email_account_id = filters.email_account_id;
  }

  // Filter by creator
  if (filters.created_by_account_id) {
    where.created_by_account_id = filters.created_by_account_id;
  }

  // Search across subject and body
  if (filters.search) {
    const searchTerm = filters.search.trim();
    where.OR = [
      { subject: { contains: searchTerm, mode: "insensitive" } },
      { body_html: { contains: searchTerm, mode: "insensitive" } },
    ];
  }

  return where;
}

// =============================================================================
// CRUD Operations
// =============================================================================

/**
 * Create a new email draft
 */
async function createDraft(data: CreateDraftInput) {
  if (!data.email_account_id) {
    throw new BadRequestError(serviceMessages.validation.idRequired("email account"));
  }

  if (!data.created_by_account_id) {
    throw new BadRequestError(serviceMessages.validation.idRequired("account"));
  }

  const draft = await (prisma as any).emailDraft.create({
    data: {
      email_account_id: data.email_account_id,
      created_by_account_id: data.created_by_account_id,
      to_addresses: data.to_addresses || [],
      cc_addresses: data.cc_addresses || [],
      bcc_addresses: data.bcc_addresses || [],
      subject: data.subject || null,
      body_html: data.body_html || null,
      reply_to_email_id: data.reply_to_email_id || null,
    },
    include: draftInclude,
  });

  return draft;
}

/**
 * Get a single draft by ID with full details
 */
async function getDraft(id: string) {
  if (!id) {
    throw new BadRequestError(serviceMessages.validation.idRequired("draft"));
  }

  const draft = await (prisma as any).emailDraft.findFirst({
    where: { id },
    include: draftInclude,
  });

  if (!draft) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Email draft"));
  }

  return draft;
}

/**
 * Get all drafts with pagination and filtering
 */
async function getAllDrafts(options: DraftListOptions = {}) {
  const { filters, page = 1, limit = 50, sortBy = "updated_at", sortOrder = "desc" } = options;

  const where = buildWhereClause(filters);
  const skip = (page - 1) * limit;

  const p = prisma as any;

  const [drafts, total] = await Promise.all([
    p.emailDraft.findMany({
      where,
      include: draftListInclude,
      orderBy: { [sortBy]: sortOrder },
      skip,
      take: limit,
    }),
    p.emailDraft.count({ where }),
  ]);

  return {
    data: drafts,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

/**
 * Update a draft
 */
async function updateDraft(id: string, data: UpdateDraftInput) {
  if (!id) {
    throw new BadRequestError(serviceMessages.validation.idRequired("draft"));
  }

  const exists = await checkDraftExists(id);
  if (!exists) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Email draft"));
  }

  const updateData: Record<string, unknown> = {};

  if (data.to_addresses !== undefined) {
    updateData.to_addresses = data.to_addresses;
  }
  if (data.cc_addresses !== undefined) {
    updateData.cc_addresses = data.cc_addresses;
  }
  if (data.bcc_addresses !== undefined) {
    updateData.bcc_addresses = data.bcc_addresses;
  }
  if (data.subject !== undefined) {
    updateData.subject = data.subject;
  }
  if (data.body_html !== undefined) {
    updateData.body_html = data.body_html;
  }
  if (data.reply_to_email_id !== undefined) {
    updateData.reply_to_email_id = data.reply_to_email_id;
  }

  const draft = await (prisma as any).emailDraft.update({
    where: { id },
    data: updateData,
    include: draftInclude,
  });

  return draft;
}

/**
 * Delete a draft (hard delete)
 */
async function deleteDraft(id: string): Promise<void> {
  if (!id) {
    throw new BadRequestError(serviceMessages.validation.idRequired("draft"));
  }

  const exists = await checkDraftExists(id);
  if (!exists) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Email draft"));
  }

  // Hard delete - attachments will be cascade deleted due to onDelete: Cascade in schema
  await (prisma as any).emailDraft.delete({
    where: { id },
  });
}

/**
 * Get drafts for a specific email account
 */
async function getDraftsByEmailAccount(
  emailAccountId: string,
  options: Omit<DraftListOptions, "filters"> = {}
) {
  if (!emailAccountId) {
    throw new BadRequestError(serviceMessages.validation.idRequired("email account"));
  }

  const { page = 1, limit = 50, sortBy = "updated_at", sortOrder = "desc" } = options;

  const where = { email_account_id: emailAccountId };
  const skip = (page - 1) * limit;

  const p = prisma as any;

  const [drafts, total] = await Promise.all([
    p.emailDraft.findMany({
      where,
      include: draftListInclude,
      orderBy: { [sortBy]: sortOrder },
      skip,
      take: limit,
    }),
    p.emailDraft.count({ where }),
  ]);

  return {
    data: drafts,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

/**
 * Get drafts count for a specific email account
 */
async function getDraftsCount(emailAccountId: string): Promise<number> {
  if (!emailAccountId) {
    throw new BadRequestError(serviceMessages.validation.idRequired("email account"));
  }

  const count = await (prisma as any).emailDraft.count({
    where: { email_account_id: emailAccountId },
  });

  return count;
}

/**
 * Bulk delete drafts
 */
async function bulkDeleteDrafts(ids: string[]): Promise<number> {
  if (!ids || ids.length === 0) {
    throw new BadRequestError(serviceMessages.validation.idsRequired("draft"));
  }

  const result = await (prisma as any).emailDraft.deleteMany({
    where: { id: { in: ids } },
  });

  return result.count;
}

// =============================================================================
// Exports
// =============================================================================

export {
  createDraft,
  getDraft,
  getAllDrafts,
  updateDraft,
  deleteDraft,
  getDraftsByEmailAccount,
  getDraftsCount,
  bulkDeleteDrafts,
  checkDraftExists,
};
