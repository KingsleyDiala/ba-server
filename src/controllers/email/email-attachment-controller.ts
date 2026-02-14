import expressAsyncHandler from "express-async-handler";
import { Request, Response } from "express";
import { UploadedFile } from "express-fileupload";
import {
  uploadAttachment,
  getAttachment,
  getAllAttachments,
  downloadAttachment,
  deleteAttachment,
  getAttachmentsByEmailId,
  getAttachmentsByDraftId,
  AttachmentListOptions,
  MAX_ATTACHMENT_SIZE_BYTES,
} from "../../services/db/email/email-attachment-service.js";
import { fetchAttachmentFromImap } from "../../services/email/imap-service.js";
import { hasAccess as hasEmailAccountAccess } from "../../services/db/email/email-account-service.js";
import {
  getLanguageFromReq,
  createTranslationHelpers,
} from "../../utils/response-translation-helper.js";
import { BadRequestError, NotFoundError, ForbiddenError } from "../../middleware/appError.js";
import prisma from "../../prismaClient.js";

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Verify user has access to the email account associated with an attachment
 */
async function verifyAttachmentAccess(
  attachmentId: string,
  accountId: string,
  tError: (key: string, options?: Record<string, string>) => string
): Promise<void> {
  const attachment = await getAttachment(attachmentId);

  if (!attachment) {
    throw new NotFoundError(tError("email.attachment_not_found"));
  }

  // Get the email account ID from the parent entity
  let emailAccountId: string | null = null;

  if (attachment.email_id) {
    const email = await (prisma as any).email.findUnique({
      where: { id: attachment.email_id },
      select: { email_account_id: true },
    });
    emailAccountId = email?.email_account_id;
  } else if (attachment.draft_id) {
    const draft = await (prisma as any).emailDraft.findUnique({
      where: { id: attachment.draft_id },
      select: { email_account_id: true },
    });
    emailAccountId = draft?.email_account_id;
  } else if (attachment.scheduled_email_id) {
    const scheduled = await (prisma as any).scheduledEmail.findUnique({
      where: { id: attachment.scheduled_email_id },
      select: { email_account_id: true },
    });
    emailAccountId = scheduled?.email_account_id;
  }

  if (!emailAccountId) {
    throw new NotFoundError(tError("email.attachment_not_found"));
  }

  // Check if user has access to the email account
  const hasAccess = await hasEmailAccountAccess(emailAccountId, accountId);
  if (!hasAccess) {
    throw new ForbiddenError(tError("email.access_denied"));
  }
}

// =============================================================================
// Upload Attachment
// =============================================================================

/**
 * Upload a new attachment
 *
 * POST /api/v1/email/attachments/upload
 *
 * Body (multipart/form-data):
 *   - file: File to upload
 *   - email_account_id: string (required)
 *   - email_id?: string (optional - for email attachments)
 *   - draft_id?: string (optional - for draft attachments)
 *   - scheduled_email_id?: string (optional - for scheduled email attachments)
 */
export const uploadAttachmentHandler = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess, tError } = createTranslationHelpers(language);
  const account = (req as any).account;

  if (!account?.id) {
    throw new BadRequestError(tError("auth.authentication_required"));
  }

  // Get uploaded file
  const file = req.files?.file as UploadedFile | undefined;
  if (!file) {
    throw new BadRequestError(tError("email.attachment_no_file"));
  }

  // Validate file size
  if (file.size > MAX_ATTACHMENT_SIZE_BYTES) {
    throw new BadRequestError(tError("email.attachment_too_large"));
  }

  const { email_account_id, email_id, draft_id, scheduled_email_id } = req.body;

  // Validate email_account_id is provided
  if (!email_account_id) {
    throw new BadRequestError(tError("validation.field_required", { field: "email_account_id" }));
  }

  // Validate at least one parent ID is provided
  if (!email_id && !draft_id && !scheduled_email_id) {
    throw new BadRequestError(
      tError("validation.field_required", { field: "email_id, draft_id, or scheduled_email_id" })
    );
  }

  // Check access to the email account
  const hasAccess = await hasEmailAccountAccess(email_account_id, account.id);
  if (!hasAccess) {
    throw new ForbiddenError(tError("email.access_denied"));
  }

  // Upload the attachment
  const attachment = await uploadAttachment({
    file: {
      name: file.name,
      data: file.data,
      mimetype: file.mimetype,
      size: file.size,
    },
    email_account_id,
    email_id,
    draft_id,
    scheduled_email_id,
  });

  res.status(201).json({
    success: true,
    message: tSuccess("email.attachment_uploaded"),
    data: attachment,
  });
});

// =============================================================================
// Get Attachments
// =============================================================================

/**
 * Get all attachments with pagination and filtering
 *
 * GET /api/v1/email/attachments
 *
 * Query params:
 *   - email_account_id?: string (filter by email account)
 *   - email_id?: string (filter by email)
 *   - draft_id?: string (filter by draft)
 *   - page?: number
 *   - limit?: number
 *   - sortBy?: 'created_at' | 'filename' | 'size'
 *   - sortOrder?: 'asc' | 'desc'
 */
export const getAttachmentsHandler = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess, tError } = createTranslationHelpers(language);
  const account = (req as any).account;

  if (!account?.id) {
    throw new BadRequestError(tError("auth.authentication_required"));
  }

  const {
    email_account_id,
    email_id,
    draft_id,
    scheduled_email_id,
    page,
    limit,
    sortBy,
    sortOrder,
  } = req.query;

  // If filtering by email_account_id, verify access
  if (email_account_id) {
    const hasAccess = await hasEmailAccountAccess(email_account_id as string, account.id);
    if (!hasAccess) {
      throw new ForbiddenError(tError("email.access_denied"));
    }
  }

  // If filtering by email_id, verify access through the email
  if (email_id) {
    const email = await (prisma as any).email.findUnique({
      where: { id: email_id as string },
      select: { email_account_id: true },
    });
    if (!email) {
      throw new NotFoundError(tError("email.email_not_found"));
    }
    const hasAccess = await hasEmailAccountAccess(email.email_account_id, account.id);
    if (!hasAccess) {
      throw new ForbiddenError(tError("email.access_denied"));
    }
  }

  // If filtering by draft_id, verify access through the draft
  if (draft_id) {
    const draft = await (prisma as any).emailDraft.findUnique({
      where: { id: draft_id as string },
      select: { email_account_id: true },
    });
    if (!draft) {
      throw new NotFoundError(tError("email.draft_not_found"));
    }
    const hasAccess = await hasEmailAccountAccess(draft.email_account_id, account.id);
    if (!hasAccess) {
      throw new ForbiddenError(tError("email.access_denied"));
    }
  }

  const options: AttachmentListOptions = {
    filters: {
      email_account_id: email_account_id as string,
      email_id: email_id as string,
      draft_id: draft_id as string,
      scheduled_email_id: scheduled_email_id as string,
    },
    page: page ? parseInt(page as string, 10) : 1,
    limit: limit ? Math.min(parseInt(limit as string, 10), 100) : 50,
    sortBy: sortBy as "created_at" | "filename" | "size",
    sortOrder: sortOrder as "asc" | "desc",
  };

  const result = await getAllAttachments(options);

  res.status(200).json({
    success: true,
    message: tSuccess("email.attachments_retrieved"),
    data: result.data,
    pagination: result.pagination,
  });
});

// =============================================================================
// Get Attachment by ID
// =============================================================================

/**
 * Get a single attachment by ID
 *
 * GET /api/v1/email/attachments/:id
 */
export const getAttachmentByIdHandler = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess, tError } = createTranslationHelpers(language);
  const account = (req as any).account;

  if (!account?.id) {
    throw new BadRequestError(tError("auth.authentication_required"));
  }

  const { id } = req.params;

  if (!id) {
    throw new BadRequestError(tError("validation.field_required", { field: "attachment ID" }));
  }

  // Verify access
  await verifyAttachmentAccess(id, account.id, tError);

  const attachment = await getAttachment(id);

  res.status(200).json({
    success: true,
    message: tSuccess("email.attachment_retrieved"),
    data: attachment,
  });
});

// =============================================================================
// Download Attachment
// =============================================================================

/**
 * Get a download URL for an attachment
 *
 * GET /api/v1/email/attachments/:id/download
 *
 * Query params:
 *   - expires?: number (URL expiration in seconds, default 3600)
 */
export const downloadAttachmentHandler = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const language = getLanguageFromReq(req);
    const { tSuccess, tError } = createTranslationHelpers(language);
    const account = (req as any).account;

    if (!account?.id) {
      throw new BadRequestError(tError("auth.authentication_required"));
    }

    const { id } = req.params;
    const { expires } = req.query;

    if (!id) {
      throw new BadRequestError(tError("validation.field_required", { field: "attachment ID" }));
    }

    // Verify access
    await verifyAttachmentAccess(id, account.id, tError);

    // Get download URL (default 1 hour expiration)
    const expiresInSeconds = expires ? parseInt(expires as string, 10) : 3600;
    const downloadInfo = await downloadAttachment(id, expiresInSeconds);

    res.status(200).json({
      success: true,
      message: tSuccess("email.attachment_download_ready"),
      data: downloadInfo,
    });
  }
);

// =============================================================================
// Delete Attachment
// =============================================================================

/**
 * Delete an attachment
 *
 * DELETE /api/v1/email/attachments/:id
 */
export const deleteAttachmentHandler = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess, tError } = createTranslationHelpers(language);
  const account = (req as any).account;

  if (!account?.id) {
    throw new BadRequestError(tError("auth.authentication_required"));
  }

  const { id } = req.params;

  if (!id) {
    throw new BadRequestError(tError("validation.field_required", { field: "attachment ID" }));
  }

  // Verify access
  await verifyAttachmentAccess(id, account.id, tError);

  await deleteAttachment(id);

  res.status(200).json({
    success: true,
    message: tSuccess("email.attachment_deleted"),
  });
});

// =============================================================================
// Get Attachments by Email
// =============================================================================

/**
 * Get all attachments for a specific email
 *
 * GET /api/v1/email/messages/:emailId/attachments
 */
export const getEmailAttachmentsHandler = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const language = getLanguageFromReq(req);
    const { tSuccess, tError } = createTranslationHelpers(language);
    const account = (req as any).account;

    if (!account?.id) {
      throw new BadRequestError(tError("auth.authentication_required"));
    }

    const { emailId } = req.params;

    if (!emailId) {
      throw new BadRequestError(tError("validation.field_required", { field: "email ID" }));
    }

    // Verify access through the email
    const email = await (prisma as any).email.findUnique({
      where: { id: emailId },
      select: { email_account_id: true },
    });

    if (!email) {
      throw new NotFoundError(tError("email.email_not_found"));
    }

    const hasAccess = await hasEmailAccountAccess(email.email_account_id, account.id);
    if (!hasAccess) {
      throw new ForbiddenError(tError("email.access_denied"));
    }

    const attachments = await getAttachmentsByEmailId(emailId);

    res.status(200).json({
      success: true,
      message: tSuccess("email.attachments_retrieved"),
      data: attachments,
    });
  }
);

// =============================================================================
// Get Attachments by Draft
// =============================================================================

/**
 * Get all attachments for a specific draft
 *
 * GET /api/v1/email/drafts/:draftId/attachments
 */
export const getDraftAttachmentsHandler = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const language = getLanguageFromReq(req);
    const { tSuccess, tError } = createTranslationHelpers(language);
    const account = (req as any).account;

    if (!account?.id) {
      throw new BadRequestError(tError("auth.authentication_required"));
    }

    const { draftId } = req.params;

    if (!draftId) {
      throw new BadRequestError(tError("validation.field_required", { field: "draft ID" }));
    }

    // Verify access through the draft
    const draft = await (prisma as any).emailDraft.findUnique({
      where: { id: draftId },
      select: { email_account_id: true },
    });

    if (!draft) {
      throw new NotFoundError(tError("email.draft_not_found"));
    }

    const hasAccess = await hasEmailAccountAccess(draft.email_account_id, account.id);
    if (!hasAccess) {
      throw new ForbiddenError(tError("email.access_denied"));
    }

    const attachments = await getAttachmentsByDraftId(draftId);

    res.status(200).json({
      success: true,
      message: tSuccess("email.attachments_retrieved"),
      data: attachments,
    });
  }
);

// =============================================================================
// Stream IMAP Attachment
// =============================================================================

/**
 * Stream an attachment directly from the IMAP server
 *
 * GET /api/v1/email/attachments/:id/stream
 *
 * This endpoint fetches the attachment content from the mail server on-demand
 * (Apple Mail approach - attachments stay on server until needed)
 */
export const streamAttachmentHandler = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tError } = createTranslationHelpers(language);
  const account = (req as any).account;

  if (!account?.id) {
    throw new BadRequestError(tError("auth.authentication_required"));
  }

  const { id } = req.params;

  if (!id) {
    throw new BadRequestError(tError("validation.field_required", { field: "attachment ID" }));
  }

  // Verify access
  await verifyAttachmentAccess(id, account.id, tError);

  // Fetch from IMAP
  const result = await fetchAttachmentFromImap(id);

  if (!result.success || !result.content) {
    throw new NotFoundError(result.error || tError("email.attachment_fetch_failed"));
  }

  // Set headers for file download
  res.setHeader("Content-Type", result.contentType || "application/octet-stream");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${encodeURIComponent(result.filename || "attachment")}"`
  );
  res.setHeader("Content-Length", result.content.length);

  // Stream the content
  res.send(result.content);
});
