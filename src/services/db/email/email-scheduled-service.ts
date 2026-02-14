import prisma from "../../../prismaClient.js";
import { BadRequestError, NotFoundError } from "@/middleware/appError.js";
import { serviceMessages } from "@/utils/service-translation-helper.js";
import { uploadAttachment, bulkDeleteAttachments } from "./email-attachment-service.js";
import { UploadedFile } from "express-fileupload";

// =============================================================================
// Types
// =============================================================================

export interface CreateScheduledEmailInput {
  email_account_id: string;
  created_by_account_id: string;
  to_addresses: string[];
  cc_addresses?: string[];
  bcc_addresses?: string[];
  subject: string;
  body_html: string;
  scheduled_for: Date;
  attachments?: UploadedFile[];
}

export interface UpdateScheduledEmailInput {
  to_addresses?: string[];
  cc_addresses?: string[];
  bcc_addresses?: string[];
  subject?: string;
  body_html?: string;
  scheduled_for?: Date;
  attachments?: UploadedFile[];
  /** Optional: IDs of existing attachments to keep (any not listed will be deleted) */
  keep_attachment_ids?: string[];
}

export interface ScheduledEmailFilters {
  email_account_id?: string;
  created_by_account_id?: string;
  status?: "PENDING" | "SENT" | "FAILED" | "CANCELLED";
  search?: string;
}

export interface ScheduledEmailListOptions {
  filters?: ScheduledEmailFilters;
  page?: number;
  limit?: number;
  sortBy?: "created_at" | "updated_at" | "scheduled_for" | "subject";
  sortOrder?: "asc" | "desc";
}

// Generic where input type for scheduled email queries
interface ScheduledEmailWhereInput {
  email_account_id?: string;
  created_by_account_id?: string;
  status?: "PENDING" | "SENT" | "FAILED" | "CANCELLED";
  OR?: Array<{
    subject?: { contains: string; mode: "insensitive" };
    body_html?: { contains: string; mode: "insensitive" };
  }>;
}

// =============================================================================
// Include Objects
// =============================================================================

const scheduledEmailInclude = {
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
    },
  },
};

const scheduledEmailListInclude = {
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
 * Check if a scheduled email exists by ID
 */
async function checkScheduledEmailExists(id: string): Promise<boolean> {
  const scheduledEmail = await (prisma as any).scheduledEmail.findFirst({
    where: { id },
    select: { id: true },
  });
  return !!scheduledEmail;
}

/**
 * Build Prisma where clause from filters
 */
function buildWhereClause(filters?: ScheduledEmailFilters): ScheduledEmailWhereInput {
  const where: ScheduledEmailWhereInput = {};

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

  // Filter by status
  if (filters.status) {
    where.status = filters.status;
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
 * Create a new scheduled email
 */
async function createScheduledEmail(data: CreateScheduledEmailInput) {
  if (!data.email_account_id) {
    throw new BadRequestError(serviceMessages.validation.idRequired("email account"));
  }

  if (!data.created_by_account_id) {
    throw new BadRequestError(serviceMessages.validation.idRequired("account"));
  }

  if (!data.to_addresses || data.to_addresses.length === 0) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("to_addresses"));
  }

  if (!data.subject) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("subject"));
  }

  if (!data.body_html) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("body_html"));
  }

  if (!data.scheduled_for) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("scheduled_for"));
  }

  // Ensure scheduled_for is in the future
  if (new Date(data.scheduled_for) <= new Date()) {
    throw new BadRequestError(serviceMessages.custom("email.scheduled_time_past"));
  }

  const scheduledEmail = await (prisma as any).scheduledEmail.create({
    data: {
      email_account_id: data.email_account_id,
      created_by_account_id: data.created_by_account_id,
      to_addresses: data.to_addresses,
      cc_addresses: data.cc_addresses || [],
      bcc_addresses: data.bcc_addresses || [],
      subject: data.subject,
      body_html: data.body_html,
      scheduled_for: new Date(data.scheduled_for),
      status: "PENDING",
    },
    include: scheduledEmailInclude,
  });

  // Upload attachments if provided
  if (data.attachments && data.attachments.length > 0) {
    for (const file of data.attachments) {
      await uploadAttachment({
        file: {
          name: file.name,
          data: file.data,
          mimetype: file.mimetype,
          size: file.size,
        },
        email_account_id: data.email_account_id,
        scheduled_email_id: scheduledEmail.id,
      });
    }

    // Re-fetch to include attachments
    const emailWithAttachments = await (prisma as any).scheduledEmail.findUnique({
      where: { id: scheduledEmail.id },
      include: scheduledEmailInclude,
    });

    return emailWithAttachments;
  }

  return scheduledEmail;
}

/**
 * Get a single scheduled email by ID with full details
 */
async function getScheduledEmail(id: string) {
  if (!id) {
    throw new BadRequestError(serviceMessages.validation.idRequired("scheduled email"));
  }

  const scheduledEmail = await (prisma as any).scheduledEmail.findFirst({
    where: { id },
    include: scheduledEmailInclude,
  });

  if (!scheduledEmail) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Scheduled email"));
  }

  return scheduledEmail;
}

/**
 * Get all scheduled emails with pagination and filtering
 */
async function getAllScheduledEmails(options: ScheduledEmailListOptions = {}) {
  const { filters, page = 1, limit = 50, sortBy = "scheduled_for", sortOrder = "asc" } = options;

  const where = buildWhereClause(filters);
  const skip = (page - 1) * limit;

  const p = prisma as any;

  const [scheduledEmails, total] = await Promise.all([
    p.scheduledEmail.findMany({
      where,
      include: scheduledEmailListInclude,
      orderBy: { [sortBy]: sortOrder },
      skip,
      take: limit,
    }),
    p.scheduledEmail.count({ where }),
  ]);

  return {
    data: scheduledEmails,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

/**
 * Update a scheduled email
 * Only PENDING emails can be updated
 */
async function updateScheduledEmail(id: string, data: UpdateScheduledEmailInput) {
  if (!id) {
    throw new BadRequestError(serviceMessages.validation.idRequired("scheduled email"));
  }

  const existing = await (prisma as any).scheduledEmail.findFirst({
    where: { id },
    select: { id: true, status: true },
  });

  if (!existing) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Scheduled email"));
  }

  // Only PENDING emails can be updated
  if (existing.status !== "PENDING") {
    throw new BadRequestError(
      serviceMessages.custom("email.scheduled_cannot_update", { status: existing.status })
    );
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
  if (data.scheduled_for !== undefined) {
    // Ensure scheduled_for is in the future
    if (new Date(data.scheduled_for) <= new Date()) {
      throw new BadRequestError(serviceMessages.custom("email.scheduled_time_past"));
    }
    updateData.scheduled_for = new Date(data.scheduled_for);
  }

  const scheduledEmail = await (prisma as any).scheduledEmail.update({
    where: { id },
    data: updateData,
    include: scheduledEmailInclude,
  });

  // Handle attachment updates if provided
  if (data.attachments !== undefined || data.keep_attachment_ids !== undefined) {
    // Get existing attachments
    const existingAttachments = await (prisma as any).scheduledEmailAttachment.findMany({
      where: { scheduled_email_id: id },
      select: { id: true },
    });

    const existingIds = existingAttachments.map((a: any) => a.id);
    const keepIds = data.keep_attachment_ids || [];

    // Delete attachments that should be removed (from both S3 and database)
    const idsToDelete = existingIds.filter((existingId: string) => !keepIds.includes(existingId));
    if (idsToDelete.length > 0) {
      await bulkDeleteAttachments(idsToDelete);
    }

    // Upload new attachments if provided
    if (data.attachments && data.attachments.length > 0) {
      const emailAccount = await (prisma as any).scheduledEmail.findUnique({
        where: { id },
        select: { email_account_id: true },
      });

      for (const file of data.attachments) {
        await uploadAttachment({
          file: {
            name: file.name,
            data: file.data,
            mimetype: file.mimetype,
            size: file.size,
          },
          email_account_id: emailAccount.email_account_id,
          scheduled_email_id: id,
        });
      }
    }

    // Re-fetch to include updated attachments
    const emailWithAttachments = await (prisma as any).scheduledEmail.findUnique({
      where: { id },
      include: scheduledEmailInclude,
    });

    return emailWithAttachments;
  }

  return scheduledEmail;
}

/**
 * Cancel a scheduled email
 * Only PENDING emails can be cancelled
 */
async function cancelScheduledEmail(id: string) {
  if (!id) {
    throw new BadRequestError(serviceMessages.validation.idRequired("scheduled email"));
  }

  const existing = await (prisma as any).scheduledEmail.findFirst({
    where: { id },
    select: { id: true, status: true },
  });

  if (!existing) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Scheduled email"));
  }

  // Check current status
  if (existing.status === "SENT") {
    throw new BadRequestError(serviceMessages.custom("email.scheduled_already_sent"));
  }

  if (existing.status === "CANCELLED") {
    throw new BadRequestError(serviceMessages.custom("email.scheduled_already_cancelled"));
  }

  // Get all attachments for this scheduled email
  const attachments = await (prisma as any).scheduledEmailAttachment.findMany({
    where: { scheduled_email_id: id },
    select: { id: true },
  });

  // Delete all attachments from S3 and database
  if (attachments.length > 0) {
    const attachmentIds = attachments.map((a: any) => a.id);
    await bulkDeleteAttachments(attachmentIds);
  }

  const scheduledEmail = await (prisma as any).scheduledEmail.update({
    where: { id },
    data: { status: "CANCELLED" },
    include: scheduledEmailInclude,
  });

  return scheduledEmail;
}

/**
 * Get scheduled emails that are due to be sent
 * Returns PENDING emails where scheduled_for <= now
 */
async function getScheduledEmailsDue() {
  const now = new Date();

  const scheduledEmails = await (prisma as any).scheduledEmail.findMany({
    where: {
      status: "PENDING",
      scheduled_for: {
        lte: now,
      },
    },
    include: scheduledEmailInclude,
    orderBy: { scheduled_for: "asc" },
  });

  return scheduledEmails;
}

/**
 * Mark a scheduled email as sent
 */
async function markAsSent(id: string) {
  if (!id) {
    throw new BadRequestError(serviceMessages.validation.idRequired("scheduled email"));
  }

  const exists = await checkScheduledEmailExists(id);
  if (!exists) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Scheduled email"));
  }

  const scheduledEmail = await (prisma as any).scheduledEmail.update({
    where: { id },
    data: {
      status: "SENT",
      sent_at: new Date(),
    },
    include: scheduledEmailInclude,
  });

  return scheduledEmail;
}

/**
 * Mark a scheduled email as failed
 */
async function markAsFailed(id: string, errorMessage: string) {
  if (!id) {
    throw new BadRequestError(serviceMessages.validation.idRequired("scheduled email"));
  }

  const existing = await (prisma as any).scheduledEmail.findFirst({
    where: { id },
    select: { id: true, retry_count: true },
  });

  if (!existing) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Scheduled email"));
  }

  const scheduledEmail = await (prisma as any).scheduledEmail.update({
    where: { id },
    data: {
      status: "FAILED",
      error_message: errorMessage,
      retry_count: existing.retry_count + 1,
    },
    include: scheduledEmailInclude,
  });

  return scheduledEmail;
}

/**
 * Get scheduled emails for a specific email account
 */
async function getScheduledEmailsByEmailAccount(
  emailAccountId: string,
  options: Omit<ScheduledEmailListOptions, "filters"> = {}
) {
  if (!emailAccountId) {
    throw new BadRequestError(serviceMessages.validation.idRequired("email account"));
  }

  const { page = 1, limit = 50, sortBy = "scheduled_for", sortOrder = "asc" } = options;

  const where = { email_account_id: emailAccountId };
  const skip = (page - 1) * limit;

  const p = prisma as any;

  const [scheduledEmails, total] = await Promise.all([
    p.scheduledEmail.findMany({
      where,
      include: scheduledEmailListInclude,
      orderBy: { [sortBy]: sortOrder },
      skip,
      take: limit,
    }),
    p.scheduledEmail.count({ where }),
  ]);

  return {
    data: scheduledEmails,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

/**
 * Get count of scheduled emails for a specific email account
 */
async function getScheduledEmailsCount(emailAccountId: string, status?: string): Promise<number> {
  if (!emailAccountId) {
    throw new BadRequestError(serviceMessages.validation.idRequired("email account"));
  }

  const where: Record<string, unknown> = { email_account_id: emailAccountId };
  if (status) {
    where.status = status;
  }

  const count = await (prisma as any).scheduledEmail.count({ where });

  return count;
}

// =============================================================================
// Exports
// =============================================================================

export {
  createScheduledEmail,
  getScheduledEmail,
  getAllScheduledEmails,
  updateScheduledEmail,
  cancelScheduledEmail,
  getScheduledEmailsDue,
  markAsSent,
  markAsFailed,
  getScheduledEmailsByEmailAccount,
  getScheduledEmailsCount,
  checkScheduledEmailExists,
};
