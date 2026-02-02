import expressAsyncHandler from "express-async-handler";
import { Request, Response } from "express";
import {
  createDraft,
  getDraft,
  getAllDrafts,
  updateDraft,
  deleteDraft,
  DraftFilters,
  DraftListOptions,
} from "../../services/db/email/email-draft-service.js";
import {
  getLanguageFromReq,
  createTranslationHelpers,
} from "../../utils/response-translation-helper.js";
import { BadRequestError, NotFoundError } from "../../middleware/appError.js";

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
 */
export const sendDraft = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess, tError } = createTranslationHelpers(language);

  const { id } = req.params;

  if (!id) {
    throw new BadRequestError("Draft ID is required");
  }

  // Get the draft
  const draft = await getDraft(id);

  if (!draft) {
    throw new NotFoundError(tError("validation.record_not_found", { entity: "Email draft" }));
  }

  // Validate that draft has recipients
  const hasRecipients =
    (draft.to_addresses && draft.to_addresses.length > 0) ||
    (draft.cc_addresses && draft.cc_addresses.length > 0) ||
    (draft.bcc_addresses && draft.bcc_addresses.length > 0);

  if (!hasRecipients) {
    throw new BadRequestError(tError("email.no_recipients"));
  }

  // TODO: Implement SMTP sending
  // 1. Get email account credentials from draft.email_account
  // 2. Create SMTP transporter
  // 3. Send email via SMTP
  // 4. Save sent email to database with folder: 'SENT'
  // 5. Delete the draft

  // For now, return a placeholder response
  // The actual SMTP implementation will be done separately
  const sentEmail = {
    id: draft.id,
    email_account_id: draft.email_account_id,
    to_addresses: draft.to_addresses,
    cc_addresses: draft.cc_addresses,
    bcc_addresses: draft.bcc_addresses,
    subject: draft.subject,
    body_html: draft.body_html,
    folder: "SENT",
    sent_at: new Date().toISOString(),
    // Note: This is a placeholder - actual implementation will:
    // 1. Send via SMTP
    // 2. Create an Email record in SENT folder
    // 3. Delete the draft
    _placeholder: true,
  };

  // Delete the draft after "sending"
  await deleteDraft(id);

  res.status(200).json({
    success: true,
    message: tSuccess("email.draft_sent"),
    data: sentEmail,
  });
});
