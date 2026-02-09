import expressAsyncHandler from "express-async-handler";
import { Request, Response } from "express";
import {
  createScheduledEmail,
  getScheduledEmail,
  getAllScheduledEmails,
  updateScheduledEmail,
  cancelScheduledEmail,
  ScheduledEmailFilters,
  ScheduledEmailListOptions,
} from "../../services/db/email/email-scheduled-service.js";
import { hasAccess } from "../../services/db/email/email-account-service.js";
import {
  getLanguageFromReq,
  createTranslationHelpers,
} from "../../utils/response-translation-helper.js";
import { BadRequestError, ForbiddenError } from "../../middleware/appError.js";

// =============================================================================
// Helpers
// =============================================================================

/**
 * Safely parse JSON string, returning the original value if parsing fails.
 * Handles FormData stringified arrays safely without throwing exceptions.
 */
function safeJsonParse<T>(value: string | T, fallbackToArray = true): T | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== "string") {
    return value;
  }
  try {
    return JSON.parse(value) as T;
  } catch {
    // If parsing fails and fallback is enabled, wrap in array if it looks like an email
    if (fallbackToArray) {
      if (typeof value === "string" && value.includes("@")) {
        return [value] as unknown as T;
      }
      return [] as unknown as T;
    }
    return undefined;
  }
}

// =============================================================================
// Scheduled Email CRUD Controllers
// =============================================================================

/**
 * Schedule a new email
 * POST /api/v1/email/schedule
 * Body: { email_account_id, to, cc?, bcc?, subject, body_html, scheduled_for }
 */
export const scheduleEmail = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess, tError } = createTranslationHelpers(language);

  const { email_account_id, subject, body_html, scheduled_for } = req.body;

  // Parse arrays if they were stringified (happens with FormData uploads)
  // Using safeJsonParse to prevent exceptions from malformed JSON
  const to = safeJsonParse<string[]>(req.body.to);
  const cc = safeJsonParse<string[]>(req.body.cc);
  const bcc = safeJsonParse<string[]>(req.body.bcc);

  // Validate email_account_id
  if (!email_account_id) {
    throw new BadRequestError(tError("validation.field_required", { field: "email_account_id" }));
  }

  // Get the account ID from the authenticated user
  const account = (req as any).account;
  if (!account?.id) {
    throw new BadRequestError(tError("auth.authentication_required"));
  }

  // Validate access to the email account
  const accountHasAccess = await hasAccess(email_account_id, account.id);
  if (!accountHasAccess) {
    throw new ForbiddenError(tError("email.access_denied"));
  }

  // Validate required fields
  if (!to || !Array.isArray(to) || to.length === 0) {
    throw new BadRequestError(tError("email.recipients_required"));
  }

  if (!subject) {
    throw new BadRequestError(tError("email.subject_required"));
  }

  if (!body_html) {
    throw new BadRequestError(tError("email.body_required"));
  }

  if (!scheduled_for) {
    throw new BadRequestError(tError("validation.field_required", { field: "scheduled_for" }));
  }

  // Handle file attachments
  const files = req.files?.attachments;
  const attachments = files ? (Array.isArray(files) ? files : [files]) : [];

  const scheduledEmail = await createScheduledEmail({
    email_account_id,
    created_by_account_id: account.id,
    to_addresses: to,
    cc_addresses: cc,
    bcc_addresses: bcc,
    subject,
    body_html,
    scheduled_for: new Date(scheduled_for),
    attachments,
  });

  res.status(201).json({
    success: true,
    message: tSuccess("email.scheduled_created"),
    data: scheduledEmail,
  });
});

/**
 * Get all scheduled emails with pagination and filtering
 * GET /api/v1/email/scheduled
 * Query params: email_account_id, status, page, limit, sortBy, sortOrder
 */
export const getScheduledEmails = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess } = createTranslationHelpers(language);

  const { email_account_id, status, page, limit, sortBy, sortOrder } = req.query;

  const filters: ScheduledEmailFilters = {};

  if (email_account_id) {
    filters.email_account_id = email_account_id as string;
  }

  if (status) {
    filters.status = status as "PENDING" | "SENT" | "FAILED" | "CANCELLED";
  }

  const options: ScheduledEmailListOptions = {
    filters,
    page: page ? parseInt(page as string, 10) : 1,
    limit: limit ? Math.min(parseInt(limit as string, 10), 100) : 50,
    sortBy: sortBy as "created_at" | "updated_at" | "scheduled_for" | "subject",
    sortOrder: sortOrder as "asc" | "desc",
  };

  const result = await getAllScheduledEmails(options);

  res.status(200).json({
    success: true,
    message: tSuccess("email.scheduled_retrieved"),
    data: result.data,
    pagination: result.pagination,
  });
});

/**
 * Get a single scheduled email by ID
 * GET /api/v1/email/scheduled/:id
 */
export const getScheduledEmailById = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess, tError } = createTranslationHelpers(language);

  const { id } = req.params;

  if (!id) {
    throw new BadRequestError(tError("validation.field_required", { field: "Scheduled email ID" }));
  }

  // Get the account ID from the authenticated user
  const account = (req as any).account;
  if (!account?.id) {
    throw new BadRequestError(tError("auth.authentication_required"));
  }

  const scheduledEmail = await getScheduledEmail(id);

  // Validate access to the email account
  const accountHasAccess = await hasAccess(scheduledEmail.email_account_id, account.id);
  if (!accountHasAccess) {
    throw new ForbiddenError(tError("email.access_denied"));
  }

  res.status(200).json({
    success: true,
    message: tSuccess("email.scheduled_retrieved"),
    data: scheduledEmail,
  });
});

/**
 * Update a scheduled email
 * PATCH /api/v1/email/scheduled/:id
 * Body: { to?, cc?, bcc?, subject?, body_html?, scheduled_for? }
 */
export const updateScheduledEmailById = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess, tError } = createTranslationHelpers(language);

  const { id } = req.params;
  const { subject, body_html, scheduled_for, keep_attachment_ids } = req.body;

  // Parse arrays if they were stringified (happens with FormData uploads)
  // Using safeJsonParse to prevent exceptions from malformed JSON
  const to = safeJsonParse<string[]>(req.body.to);
  const cc = safeJsonParse<string[]>(req.body.cc);
  const bcc = safeJsonParse<string[]>(req.body.bcc);

  if (!id) {
    throw new BadRequestError(tError("validation.field_required", { field: "Scheduled email ID" }));
  }

  // Get the account ID from the authenticated user
  const account = (req as any).account;
  if (!account?.id) {
    throw new BadRequestError(tError("auth.authentication_required"));
  }

  // Get the scheduled email first to check access
  const existing = await getScheduledEmail(id);

  // Validate access to the email account
  const accountHasAccess = await hasAccess(existing.email_account_id, account.id);
  if (!accountHasAccess) {
    throw new ForbiddenError(tError("email.access_denied"));
  }

  // Handle file attachments
  const files = req.files?.attachments;
  const attachments = files ? (Array.isArray(files) ? files : [files]) : [];

  const scheduledEmail = await updateScheduledEmail(id, {
    to_addresses: to,
    cc_addresses: cc,
    bcc_addresses: bcc,
    subject,
    body_html,
    scheduled_for: scheduled_for ? new Date(scheduled_for) : undefined,
    attachments,
    keep_attachment_ids: safeJsonParse<string[]>(keep_attachment_ids, false),
  });

  res.status(200).json({
    success: true,
    message: tSuccess("email.scheduled_updated"),
    data: scheduledEmail,
  });
});

/**
 * Cancel a scheduled email
 * DELETE /api/v1/email/scheduled/:id
 */
export const cancelScheduledEmailById = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess, tError } = createTranslationHelpers(language);

  const { id } = req.params;

  if (!id) {
    throw new BadRequestError(tError("validation.field_required", { field: "Scheduled email ID" }));
  }

  // Get the account ID from the authenticated user
  const account = (req as any).account;
  if (!account?.id) {
    throw new BadRequestError(tError("auth.authentication_required"));
  }

  // Get the scheduled email first to check access
  const existing = await getScheduledEmail(id);

  // Validate access to the email account
  const accountHasAccess = await hasAccess(existing.email_account_id, account.id);
  if (!accountHasAccess) {
    throw new ForbiddenError(tError("email.access_denied"));
  }

  const scheduledEmail = await cancelScheduledEmail(id);

  res.status(200).json({
    success: true,
    message: tSuccess("email.scheduled_cancelled"),
    data: scheduledEmail,
  });
});
