import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import prisma from "../../../prismaClient.js";
import { BadRequestError, NotFoundError } from "@/middleware/appError.js";
import { serviceMessages } from "@/utils/service-translation-helper.js";
import { logger } from "@/utils/logger.js";
import { env } from "@/config/env.js";
import { Prisma } from "@prisma/client";

// =============================================================================
// Constants
// =============================================================================

const MAX_ATTACHMENT_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB
const EMAIL_ATTACHMENTS_PREFIX = "email-attachments";

// =============================================================================
// S3 Client
// =============================================================================

const s3Client = new S3Client({
  region: env.AWS_REGION,
  credentials: {
    accessKeyId: env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: env.AWS_SECRET_ACCESS_KEY!,
  },
});

// =============================================================================
// Types
// =============================================================================

export interface UploadAttachmentInput {
  file: {
    name: string;
    data: Buffer;
    mimetype: string;
    size: number;
  };
  /** ID of the email account (for organization) */
  email_account_id: string;
  /** Optional: Link to an existing email (for incoming attachments) */
  email_id?: string;
  /** Optional: Link to a draft (for outgoing attachments) */
  draft_id?: string;
  /** Optional: Link to a scheduled email (for scheduled attachments) */
  scheduled_email_id?: string;
}

export interface AttachmentFilters {
  email_account_id?: string;
  email_id?: string;
  draft_id?: string;
  scheduled_email_id?: string;
}

export interface AttachmentListOptions {
  filters?: AttachmentFilters;
  page?: number;
  limit?: number;
  sortBy?: "created_at" | "filename" | "size";
  sortOrder?: "asc" | "desc";
}

// Generic type for attachment records from different tables
export interface AttachmentRecord {
  id: string;
  filename: string;
  content_type: string;
  size: number;
  storage_key: string | null;
  created_at: Date;
  // These fields are optional and depend on the attachment type
  email_id?: string;
  draft_id?: string;
  scheduled_email_id?: string;
  // IMAP-specific fields (for attachments fetched from mail server)
  imap_part_id?: string | null;
  content_id?: string | null;
  is_inline?: boolean;
}

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Generate a unique storage key for an attachment
 */
function generateStorageKey(emailAccountId: string, filename: string): string {
  const timestamp = Date.now();
  const randomSuffix = Math.random().toString(36).slice(2, 8);
  const sanitizedFilename = filename.replace(/[^a-zA-Z0-9._-]/g, "_");
  return `${EMAIL_ATTACHMENTS_PREFIX}/${emailAccountId}/${timestamp}-${randomSuffix}-${sanitizedFilename}`;
}

/**
 * Upload file buffer to S3
 */
async function uploadToS3(buffer: Buffer, storageKey: string, contentType: string): Promise<void> {
  const command = new PutObjectCommand({
    Bucket: env.AWS_S3_PRIVATE_BUCKET_NAME,
    Key: storageKey,
    Body: buffer,
    ContentType: contentType,
    ContentDisposition: "attachment",
  });

  await s3Client.send(command);
}

/**
 * Delete file from S3
 */
async function deleteFromS3(storageKey: string): Promise<void> {
  const command = new DeleteObjectCommand({
    Bucket: env.AWS_S3_PRIVATE_BUCKET_NAME,
    Key: storageKey,
  });

  await s3Client.send(command);
}

/**
 * Get a signed download URL for an attachment
 */
async function getSignedDownloadUrl(
  storageKey: string,
  filename: string,
  expiresInSeconds: number = 3600
): Promise<string> {
  const command = new GetObjectCommand({
    Bucket: env.AWS_S3_PRIVATE_BUCKET_NAME,
    Key: storageKey,
    ResponseContentDisposition: `attachment; filename="${filename}"`,
  });

  return getSignedUrl(s3Client, command, { expiresIn: expiresInSeconds });
}

// =============================================================================
// Upload Attachment
// =============================================================================

/**
 * Upload an attachment to S3 and create a database record
 *
 * This function handles three types of attachments:
 * 1. Email attachments (linked to received emails via email_id)
 * 2. Draft attachments (linked to drafts via draft_id)
 * 3. Scheduled email attachments (linked to scheduled emails via scheduled_email_id)
 */
async function uploadAttachment(
  input: UploadAttachmentInput,
  tx?: Prisma.TransactionClient
): Promise<AttachmentRecord> {
  const { file, email_account_id, email_id, draft_id, scheduled_email_id } = input;

  // Validate file
  if (!file) {
    throw new BadRequestError(serviceMessages.file.noFileUploaded());
  }

  if (!file.data || file.data.length === 0) {
    throw new BadRequestError(serviceMessages.file.noFileUploaded());
  }

  if (file.size > MAX_ATTACHMENT_SIZE_BYTES) {
    throw new BadRequestError(serviceMessages.file.fileTooLarge());
  }

  // Validate that at least email_account_id is provided
  if (!email_account_id) {
    throw new BadRequestError(serviceMessages.validation.idRequired("email account"));
  }

  // Generate storage key and upload to S3
  const storageKey = generateStorageKey(email_account_id, file.name);
  await uploadToS3(file.data, storageKey, file.mimetype);

  const client = tx || (prisma as any);

  try {
    // Create database record based on the type of attachment
    if (email_id) {
      // Email attachment (for received/sent emails)
      const attachment = await client.emailAttachment.create({
        data: {
          email_id,
          filename: file.name,
          content_type: file.mimetype,
          size: file.size,
          storage_key: storageKey,
        },
      });

      return {
        id: attachment.id,
        email_id: attachment.email_id,
        filename: attachment.filename,
        content_type: attachment.content_type,
        size: attachment.size,
        storage_key: attachment.storage_key,
        created_at: attachment.created_at,
      };
    } else if (draft_id) {
      // Draft attachment
      const attachment = await client.emailDraftAttachment.create({
        data: {
          draft_id,
          filename: file.name,
          content_type: file.mimetype,
          size: file.size,
          storage_key: storageKey,
        },
      });

      return {
        id: attachment.id,
        draft_id: attachment.draft_id,
        filename: attachment.filename,
        content_type: attachment.content_type,
        size: attachment.size,
        storage_key: attachment.storage_key,
        created_at: attachment.created_at,
      };
    } else if (scheduled_email_id) {
      // Scheduled email attachment
      const attachment = await client.scheduledEmailAttachment.create({
        data: {
          scheduled_email_id,
          filename: file.name,
          content_type: file.mimetype,
          size: file.size,
          storage_key: storageKey,
        },
      });

      return {
        id: attachment.id,
        scheduled_email_id: attachment.scheduled_email_id,
        filename: attachment.filename,
        content_type: attachment.content_type,
        size: attachment.size,
        storage_key: attachment.storage_key,
        created_at: new Date(), // ScheduledEmailAttachment doesn't have created_at
      };
    } else {
      // If no parent ID is provided, create as a draft attachment that can be linked later
      // This is useful for uploading attachments before the draft is saved
      throw new BadRequestError(
        serviceMessages.validation.fieldRequired("email_id, draft_id, or scheduled_email_id")
      );
    }
  } catch (error) {
    // Clean up S3 file if database operation fails
    try {
      await deleteFromS3(storageKey);
    } catch {
      // Ignore S3 cleanup errors
    }
    throw error;
  }
}

// =============================================================================
// Get Attachment
// =============================================================================

/**
 * Get an attachment by ID
 *
 * Searches across all attachment tables (email, draft, scheduled)
 */
async function getAttachment(
  id: string,
  tx?: Prisma.TransactionClient
): Promise<AttachmentRecord | null> {
  if (!id) {
    throw new BadRequestError(serviceMessages.validation.idRequired("attachment"));
  }

  const client = tx || (prisma as any);

  // Try to find in email attachments
  const emailAttachment = await client.emailAttachment.findUnique({
    where: { id },
  });
  if (emailAttachment) {
    return {
      id: emailAttachment.id,
      email_id: emailAttachment.email_id,
      filename: emailAttachment.filename,
      content_type: emailAttachment.content_type,
      size: emailAttachment.size,
      storage_key: emailAttachment.storage_key,
      created_at: emailAttachment.created_at,
      // IMAP-specific fields
      imap_part_id: emailAttachment.imap_part_id,
      content_id: emailAttachment.content_id,
      is_inline: emailAttachment.is_inline,
    };
  }

  // Try to find in draft attachments
  const draftAttachment = await client.emailDraftAttachment.findUnique({
    where: { id },
  });
  if (draftAttachment) {
    return {
      id: draftAttachment.id,
      draft_id: draftAttachment.draft_id,
      filename: draftAttachment.filename,
      content_type: draftAttachment.content_type,
      size: draftAttachment.size,
      storage_key: draftAttachment.storage_key,
      created_at: draftAttachment.created_at,
    };
  }

  // Try to find in scheduled email attachments
  const scheduledAttachment = await client.scheduledEmailAttachment.findUnique({
    where: { id },
  });
  if (scheduledAttachment) {
    return {
      id: scheduledAttachment.id,
      scheduled_email_id: scheduledAttachment.scheduled_email_id,
      filename: scheduledAttachment.filename,
      content_type: scheduledAttachment.content_type,
      size: scheduledAttachment.size,
      storage_key: scheduledAttachment.storage_key,
      created_at: new Date(),
    };
  }

  return null;
}

// =============================================================================
// Get All Attachments
// =============================================================================

/**
 * Get all attachments with pagination and filtering
 *
 * Note: Since attachments are stored in three separate tables,
 * this function queries each table separately and combines results
 */
async function getAllAttachments(
  options: AttachmentListOptions = {},
  tx?: Prisma.TransactionClient
) {
  const { filters, page = 1, limit = 50, sortBy = "created_at", sortOrder = "desc" } = options;

  const client = tx || (prisma as any);
  const skip = (page - 1) * limit;
  const results: AttachmentRecord[] = [];
  let total = 0;

  // If filtering by email_id, only query email attachments
  if (filters?.email_id) {
    const where = { email_id: filters.email_id };
    const [attachments, count] = await Promise.all([
      client.emailAttachment.findMany({
        where,
        orderBy: { [sortBy === "filename" ? "filename" : sortBy]: sortOrder },
        skip,
        take: limit,
      }),
      client.emailAttachment.count({ where }),
    ]);

    results.push(
      ...attachments.map((a: any) => ({
        id: a.id,
        email_id: a.email_id,
        filename: a.filename,
        content_type: a.content_type,
        size: a.size,
        storage_key: a.storage_key,
        created_at: a.created_at,
      }))
    );
    total = count;
  }

  // If filtering by draft_id, only query draft attachments
  else if (filters?.draft_id) {
    const where = { draft_id: filters.draft_id };
    const [attachments, count] = await Promise.all([
      client.emailDraftAttachment.findMany({
        where,
        orderBy: { [sortBy === "filename" ? "filename" : sortBy]: sortOrder },
        skip,
        take: limit,
      }),
      client.emailDraftAttachment.count({ where }),
    ]);

    results.push(
      ...attachments.map((a: any) => ({
        id: a.id,
        draft_id: a.draft_id,
        filename: a.filename,
        content_type: a.content_type,
        size: a.size,
        storage_key: a.storage_key,
        created_at: a.created_at,
      }))
    );
    total = count;
  }

  // If filtering by scheduled_email_id, only query scheduled attachments
  else if (filters?.scheduled_email_id) {
    const where = { scheduled_email_id: filters.scheduled_email_id };
    const [attachments, count] = await Promise.all([
      client.scheduledEmailAttachment.findMany({
        where,
        skip,
        take: limit,
      }),
      client.scheduledEmailAttachment.count({ where }),
    ]);

    results.push(
      ...attachments.map((a: any) => ({
        id: a.id,
        scheduled_email_id: a.scheduled_email_id,
        filename: a.filename,
        content_type: a.content_type,
        size: a.size,
        storage_key: a.storage_key,
        created_at: new Date(),
      }))
    );
    total = count;
  }

  // If filtering by email_account_id, we need to query related emails/drafts
  else if (filters?.email_account_id) {
    // Get email attachments from this account's emails
    const emailAttachments = await client.emailAttachment.findMany({
      where: {
        email: {
          email_account_id: filters.email_account_id,
          deleted_at: null,
        },
      },
      orderBy: { [sortBy === "filename" ? "filename" : sortBy]: sortOrder },
      include: {
        email: {
          select: {
            id: true,
            subject: true,
          },
        },
      },
    });

    // Get draft attachments from this account's drafts
    const draftAttachments = await client.emailDraftAttachment.findMany({
      where: {
        draft: {
          email_account_id: filters.email_account_id,
        },
      },
      orderBy: { [sortBy === "filename" ? "filename" : sortBy]: sortOrder },
      include: {
        draft: {
          select: {
            id: true,
            subject: true,
          },
        },
      },
    });

    // Combine and sort
    const combined: AttachmentRecord[] = [
      ...emailAttachments.map((a: any) => ({
        id: a.id,
        email_id: a.email_id,
        filename: a.filename,
        content_type: a.content_type,
        size: a.size,
        storage_key: a.storage_key,
        created_at: a.created_at,
      })),
      ...draftAttachments.map((a: any) => ({
        id: a.id,
        draft_id: a.draft_id,
        filename: a.filename,
        content_type: a.content_type,
        size: a.size,
        storage_key: a.storage_key,
        created_at: a.created_at,
      })),
    ];

    // Sort combined results
    combined.sort((a, b) => {
      const aVal = sortBy === "filename" ? a.filename : sortBy === "size" ? a.size : a.created_at;
      const bVal = sortBy === "filename" ? b.filename : sortBy === "size" ? b.size : b.created_at;

      if (sortOrder === "asc") {
        return aVal < bVal ? -1 : aVal > bVal ? 1 : 0;
      }
      return aVal > bVal ? -1 : aVal < bVal ? 1 : 0;
    });

    total = combined.length;
    results.push(...combined.slice(skip, skip + limit));
  }

  return {
    data: results,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

// =============================================================================
// Download Attachment
// =============================================================================

export interface DownloadAttachmentResult {
  url: string;
  filename: string;
  content_type: string;
  /** Whether this attachment needs to be fetched from IMAP (no S3 storage) */
  requires_imap_fetch?: boolean;
  /** The attachment ID (for IMAP fetch endpoint) */
  attachment_id?: string;
}

/**
 * Get a download URL for an attachment
 *
 * For S3-stored attachments: Returns a signed S3 URL
 * For IMAP-sourced attachments: Returns info to fetch from IMAP endpoint
 */
async function downloadAttachment(
  id: string,
  expiresInSeconds: number = 3600,
  tx?: Prisma.TransactionClient
): Promise<DownloadAttachmentResult> {
  const attachment = await getAttachment(id, tx);

  if (!attachment) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Attachment"));
  }

  // If attachment has a storage_key, it's stored in S3
  if (attachment.storage_key) {
    const url = await getSignedDownloadUrl(
      attachment.storage_key,
      attachment.filename,
      expiresInSeconds
    );

    return {
      url,
      filename: attachment.filename,
      content_type: attachment.content_type,
    };
  }

  // IMAP-sourced attachment - needs to be fetched from mail server
  // Return a URL to the IMAP streaming endpoint
  return {
    url: `/api/v1/email/attachments/${id}/stream`,
    filename: attachment.filename,
    content_type: attachment.content_type,
    requires_imap_fetch: true,
    attachment_id: id,
  };
}

// =============================================================================
// Delete Attachment
// =============================================================================

/**
 * Delete an attachment from S3 and database
 */
async function deleteAttachment(id: string, tx?: Prisma.TransactionClient): Promise<void> {
  if (!id) {
    throw new BadRequestError(serviceMessages.validation.idRequired("attachment"));
  }

  const client = tx || (prisma as any);

  // Get the attachment first to retrieve the storage key
  const attachment = await getAttachment(id, tx);

  if (!attachment) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Attachment"));
  }

  // Delete from S3 (only if stored there - IMAP-sourced attachments have null storage_key)
  if (attachment.storage_key) {
    await deleteFromS3(attachment.storage_key);
  }

  // Delete from appropriate database table
  if (attachment.email_id) {
    await client.emailAttachment.delete({ where: { id } });
  } else if (attachment.draft_id) {
    await client.emailDraftAttachment.delete({ where: { id } });
  } else if (attachment.scheduled_email_id) {
    await client.scheduledEmailAttachment.delete({ where: { id } });
  }
}

// =============================================================================
// Get Attachments by Email ID
// =============================================================================

/**
 * Get all attachments for a specific email
 */
async function getAttachmentsByEmailId(
  emailId: string,
  tx?: Prisma.TransactionClient
): Promise<AttachmentRecord[]> {
  if (!emailId) {
    throw new BadRequestError(serviceMessages.validation.idRequired("email"));
  }

  const client = tx || (prisma as any);

  const attachments = await client.emailAttachment.findMany({
    where: { email_id: emailId },
    orderBy: { created_at: "asc" },
  });

  return attachments.map((a: any) => ({
    id: a.id,
    email_id: a.email_id,
    filename: a.filename,
    content_type: a.content_type,
    size: a.size,
    storage_key: a.storage_key,
    created_at: a.created_at,
    // IMAP-specific fields
    imap_part_id: a.imap_part_id,
    content_id: a.content_id,
    is_inline: a.is_inline,
  }));
}

// =============================================================================
// Get Attachments by Draft ID
// =============================================================================

/**
 * Get all attachments for a specific draft
 */
async function getAttachmentsByDraftId(
  draftId: string,
  tx?: Prisma.TransactionClient
): Promise<AttachmentRecord[]> {
  if (!draftId) {
    throw new BadRequestError(serviceMessages.validation.idRequired("draft"));
  }

  const client = tx || (prisma as any);

  const attachments = await client.emailDraftAttachment.findMany({
    where: { draft_id: draftId },
    orderBy: { created_at: "asc" },
  });

  return attachments.map((a: any) => ({
    id: a.id,
    draft_id: a.draft_id,
    filename: a.filename,
    content_type: a.content_type,
    size: a.size,
    storage_key: a.storage_key,
    created_at: a.created_at,
  }));
}

// =============================================================================
// Get Attachments by Scheduled Email ID
// =============================================================================

/**
 * Get all attachments for a specific scheduled email
 */
async function getAttachmentsByScheduledEmailId(
  scheduledEmailId: string,
  tx?: Prisma.TransactionClient
): Promise<AttachmentRecord[]> {
  if (!scheduledEmailId) {
    throw new BadRequestError(serviceMessages.validation.idRequired("scheduled email"));
  }

  const client = tx || (prisma as any);

  const attachments = await client.scheduledEmailAttachment.findMany({
    where: { scheduled_email_id: scheduledEmailId },
  });

  return attachments.map((a: any) => ({
    id: a.id,
    scheduled_email_id: a.scheduled_email_id,
    filename: a.filename,
    content_type: a.content_type,
    size: a.size,
    storage_key: a.storage_key,
    created_at: new Date(),
  }));
}

// =============================================================================
// Bulk Delete Attachments
// =============================================================================

/**
 * Delete multiple attachments by IDs
 */
async function bulkDeleteAttachments(
  ids: string[],
  tx?: Prisma.TransactionClient
): Promise<number> {
  if (!ids || ids.length === 0) {
    throw new BadRequestError(serviceMessages.validation.idsRequired("attachment"));
  }

  let deletedCount = 0;

  for (const id of ids) {
    try {
      await deleteAttachment(id, tx);
      deletedCount++;
    } catch (error) {
      // Continue with other deletions if one fails
      logger.error(`Failed to delete attachment ${id}`, error as Error);
    }
  }

  return deletedCount;
}

// =============================================================================
// Copy Attachments (for sending drafts)
// =============================================================================

/**
 * Copy attachments from a draft to a sent email
 *
 * Used when sending a draft - creates EmailAttachment records from EmailDraftAttachment records
 */
async function copyDraftAttachmentsToEmail(
  draftId: string,
  emailId: string,
  tx?: Prisma.TransactionClient
): Promise<AttachmentRecord[]> {
  const client = tx || (prisma as any);

  // Get all draft attachments
  const draftAttachments = await getAttachmentsByDraftId(draftId, tx);

  // Create email attachments from draft attachments
  const emailAttachments: AttachmentRecord[] = [];

  for (const draftAtt of draftAttachments) {
    const emailAtt = await client.emailAttachment.create({
      data: {
        email_id: emailId,
        filename: draftAtt.filename,
        content_type: draftAtt.content_type,
        size: draftAtt.size,
        storage_key: draftAtt.storage_key, // Reuse the same S3 file
      },
    });

    emailAttachments.push({
      id: emailAtt.id,
      email_id: emailAtt.email_id,
      filename: emailAtt.filename,
      content_type: emailAtt.content_type,
      size: emailAtt.size,
      storage_key: emailAtt.storage_key,
      created_at: emailAtt.created_at,
    });
  }

  return emailAttachments;
}

// =============================================================================
// Exports
// =============================================================================

export {
  uploadAttachment,
  getAttachment,
  getAllAttachments,
  downloadAttachment,
  deleteAttachment,
  getAttachmentsByEmailId,
  getAttachmentsByDraftId,
  getAttachmentsByScheduledEmailId,
  bulkDeleteAttachments,
  copyDraftAttachmentsToEmail,
  MAX_ATTACHMENT_SIZE_BYTES,
};
