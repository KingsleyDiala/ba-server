import expressAsyncHandler from "express-async-handler";
import { Request, Response } from "express";
import prisma from "../../prismaClient.js";
import {
  createDraft,
  getDraft,
  getAllDrafts,
  updateDraft,
  deleteDraft,
  DraftFilters,
  DraftListOptions,
} from "../../services/db/email/email-draft-service.js";
import { sendEmail as sendEmailViaSMTP } from "../../services/email/smtp-service.js";
import { getEmailAccount, hasAccess } from "../../services/db/email/email-account-service.js";
import { buildEmailTemplate } from "../../templates/email/base-template.js";
import { getEmailCompanyData } from "../../templates/email/email-service.js";
import {
  getLanguageFromReq,
  createTranslationHelpers,
} from "../../utils/response-translation-helper.js";
import { generateMessageId, extractDomain } from "../../utils/email-helpers.js";
import { BadRequestError, NotFoundError, ForbiddenError } from "../../middleware/appError.js";

// =============================================================================
// Email Draft CRUD Controllers
// =============================================================================

/**
 * Get all email drafts with pagination and filtering
 * Query params: email_account_id, page, limit, sortBy, sortOrder
 */
export const getDrafts = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess } = createTranslationHelpers(language);

  const { email_account_id, page, limit, sortBy, sortOrder } = req.query;

  const filters: DraftFilters = {};

  if (email_account_id) {
    filters.email_account_id = email_account_id as string;
  }

  const options: DraftListOptions = {
    filters,
    page: page ? parseInt(page as string, 10) : 1,
    limit: limit ? Math.min(parseInt(limit as string, 10), 100) : 50,
    sortBy: sortBy as "created_at" | "updated_at" | "subject",
    sortOrder: sortOrder as "asc" | "desc",
  };

  const result = await getAllDrafts(options);

  res.status(200).json({
    success: true,
    message: tSuccess("email.drafts_retrieved"),
    data: result.data,
    pagination: result.pagination,
  });
});

/**
 * Get a single email draft by ID with attachments
 */
export const getDraftById = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess } = createTranslationHelpers(language);

  const { id } = req.params;

  if (!id) {
    throw new BadRequestError("Draft ID is required");
  }

  const draft = await getDraft(id);

  res.status(200).json({
    success: true,
    message: tSuccess("email.draft_retrieved"),
    data: draft,
  });
});

/**
 * Create a new email draft
 * Body: { email_account_id, to?, cc?, bcc?, subject?, body_html?, reply_to_email_id? }
 */
export const createNewDraft = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess, tError } = createTranslationHelpers(language);

  const { email_account_id, to, cc, bcc, subject, body_html, reply_to_email_id } = req.body;

  // Validate email_account_id
  if (!email_account_id) {
    throw new BadRequestError(tError("validation.field_required", { field: "email_account_id" }));
  }

  // Get the account ID from the authenticated user
  const account = (req as any).account;
  if (!account?.id) {
    throw new BadRequestError(tError("auth.authentication_required"));
  }

  const draft = await createDraft({
    email_account_id,
    created_by_account_id: account.id,
    to_addresses: to,
    cc_addresses: cc,
    bcc_addresses: bcc,
    subject,
    body_html,
    reply_to_email_id,
  });

  res.status(201).json({
    success: true,
    message: tSuccess("email.draft_created"),
    data: draft,
  });
});

/**
 * Update an existing email draft
 * Body: { to?, cc?, bcc?, subject?, body_html? }
 */
export const updateExistingDraft = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess } = createTranslationHelpers(language);

  const { id } = req.params;
  const { to, cc, bcc, subject, body_html } = req.body;

  if (!id) {
    throw new BadRequestError("Draft ID is required");
  }

  const draft = await updateDraft(id, {
    to_addresses: to,
    cc_addresses: cc,
    bcc_addresses: bcc,
    subject,
    body_html,
  });

  res.status(200).json({
    success: true,
    message: tSuccess("email.draft_updated"),
    data: draft,
  });
});

/**
 * Delete an email draft (hard delete)
 */
export const deleteExistingDraft = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess } = createTranslationHelpers(language);

  const { id } = req.params;

  if (!id) {
    throw new BadRequestError("Draft ID is required");
  }

  await deleteDraft(id);

  res.status(200).json({
    success: true,
    message: tSuccess("email.draft_deleted"),
  });
});

/**
 * Send an email draft
 * Gets the draft, sends via SMTP, deletes the draft, saves to SENT folder
 *
 * POST /api/v1/email/drafts/:id/send
 *
 * Query params:
 *   use_template?: boolean - Whether to wrap content in the email template
 */
export const sendDraft = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess, tError } = createTranslationHelpers(language);

  const { id } = req.params;
  const { use_template } = req.query;
  const account = (req as any).account;

  if (!account?.id) {
    throw new BadRequestError(tError("auth.authentication_required"));
  }

  if (!id) {
    throw new BadRequestError(tError("validation.field_required", { field: "Draft ID" }));
  }

  // Get the draft with attachments
  const draft = await getDraft(id);

  if (!draft) {
    throw new NotFoundError(tError("email.draft_not_found"));
  }

  // Validate access to the email account
  const accountHasAccess = await hasAccess(draft.email_account_id, account.id);
  if (!accountHasAccess) {
    throw new ForbiddenError(tError("email.access_denied"));
  }

  // Validate that draft has recipients
  const hasRecipients =
    (draft.to_addresses && draft.to_addresses.length > 0) ||
    (draft.cc_addresses && draft.cc_addresses.length > 0) ||
    (draft.bcc_addresses && draft.bcc_addresses.length > 0);

  if (!hasRecipients) {
    throw new BadRequestError(tError("email.draft_no_recipients"));
  }

  // Validate that draft has subject
  if (!draft.subject) {
    throw new BadRequestError(tError("email.subject_required"));
  }

  // Get email account details
  const emailAccount = await getEmailAccount(draft.email_account_id);

  // Prepare the email HTML content
  let finalHtml = draft.body_html || "";

  // Optionally wrap with template
  if (use_template === "true" || use_template === "1") {
    const companyData = await getEmailCompanyData();
    finalHtml = buildEmailTemplate(
      {
        title: draft.subject,
        heading: draft.subject,
        content: `<tr><td class="text-16 lh-26 a-center pb-25" style="font-size: 16px; line-height: 26px; font-family: 'PT Sans', Arial, sans-serif; color: #6e6e6e; text-align: center; padding-bottom: 25px;">${draft.body_html || ""}</td></tr>`,
      },
      companyData
    );
  }

  // Generate message ID
  const domain = extractDomain(emailAccount.email_address);
  const messageId = generateMessageId(domain);
  const now = new Date();

  // Send via SMTP
  const sendResult = await sendEmailViaSMTP({
    emailAccountId: draft.email_account_id,
    to: draft.to_addresses || [],
    cc: draft.cc_addresses && draft.cc_addresses.length > 0 ? draft.cc_addresses : undefined,
    bcc: draft.bcc_addresses && draft.bcc_addresses.length > 0 ? draft.bcc_addresses : undefined,
    subject: draft.subject,
    html: finalHtml,
    messageId,
  });

  if (!sendResult.success) {
    throw new BadRequestError(
      tError("email.send_failed", { error: sendResult.error || "Unknown error" })
    );
  }

  // Save a copy to SENT folder
  const sentEmail = await prisma.email.create({
    data: {
      email_account_id: draft.email_account_id,
      message_id: messageId,
      from_address: emailAccount.email_address,
      from_name: emailAccount.name,
      to_addresses: draft.to_addresses || [],
      cc_addresses: draft.cc_addresses || [],
      bcc_addresses: draft.bcc_addresses || [],
      subject: draft.subject,
      body_html: finalHtml,
      folder: "SENT",
      is_read: true,
      sent_at: now,
      received_at: now,
      // Copy attachments from draft to sent email if any
      ...(draft.attachments && draft.attachments.length > 0
        ? {
            attachments: {
              create: draft.attachments.map((att: any) => ({
                filename: att.filename,
                content_type: att.content_type,
                size: att.size,
                storage_key: att.storage_key,
              })),
            },
          }
        : {}),
    },
    include: {
      attachments: true,
      email_account: {
        select: {
          id: true,
          name: true,
          email_address: true,
        },
      },
    },
  });

  // Delete the draft after successful sending
  await deleteDraft(id);

  res.status(200).json({
    success: true,
    message: tSuccess("email.draft_sent"),
    data: sentEmail,
  });
});
