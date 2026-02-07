import expressAsyncHandler from "express-async-handler";
import { Request, Response } from "express";
import {
  getAllEmails,
  getEmail,
  updateEmail,
  deleteEmail,
  bulkUpdateEmails,
  bulkDeleteEmails,
  searchEmails,
  getEmailStats,
  EmailFilters,
  EmailListOptions,
  EmailFolder,
} from "../../services/db/email/email-service.js";
import {
  getLanguageFromReq,
  createTranslationHelpers,
} from "../../utils/response-translation-helper.js";

// =============================================================================
// Email CRUD Controllers
// =============================================================================

/**
 * Get all emails with pagination and filtering
 * Query params: email_account_id, folder, is_read, is_starred, label_id, search, page, limit, sortBy, sortOrder
 */
export const getEmails = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess } = createTranslationHelpers(language);

  const {
    email_account_id,
    folder,
    is_read,
    is_starred,
    label_id,
    label_ids,
    search,
    page,
    limit,
    sortBy,
    sortOrder,
  } = req.query;

  const filters: EmailFilters = {
    email_account_id: email_account_id as string,
    folder: folder as EmailFolder,
    is_read: is_read === "true" ? true : is_read === "false" ? false : undefined,
    is_starred: is_starred === "true" ? true : is_starred === "false" ? false : undefined,
    label_id: label_id as string,
    label_ids: label_ids
      ? Array.isArray(label_ids)
        ? (label_ids as string[])
        : [label_ids as string]
      : undefined,
    search: search as string,
  };

  const options: EmailListOptions = {
    filters,
    page: page ? parseInt(page as string, 10) : 1,
    limit: limit ? Math.min(parseInt(limit as string, 10), 100) : 50,
    sortBy: sortBy as "sent_at" | "received_at" | "subject" | "from_address",
    sortOrder: sortOrder as "asc" | "desc",
  };

  const result = await getAllEmails(options);

  res.status(200).json({
    success: true,
    message: tSuccess("email.emails_retrieved"),
    data: result.data,
    pagination: result.pagination,
  });
});

/**
 * Get a single email by ID
 */
export const getEmailById = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess } = createTranslationHelpers(language);

  const { id } = req.params;
  const email = await getEmail(id);

  res.status(200).json({
    success: true,
    message: tSuccess("email.email_retrieved"),
    data: email,
  });
});

/**
 * Update an email (mark read/unread, starred, move folder)
 */
export const updateExistingEmail = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess } = createTranslationHelpers(language);

  const { id } = req.params;
  const email = await updateEmail(id, req.body);

  res.status(200).json({
    success: true,
    message: tSuccess("email.email_updated"),
    data: email,
  });
});

/**
 * Delete (soft delete) an email
 */
export const deleteExistingEmail = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess } = createTranslationHelpers(language);

  const { id } = req.params;
  await deleteEmail(id);

  res.status(200).json({
    success: true,
    message: tSuccess("email.email_deleted"),
  });
});

/**
 * Bulk update emails (mark read/unread, starred, move folder)
 * Body: { ids: string[], is_read?: boolean, is_starred?: boolean, folder?: EmailFolder }
 */
export const bulkUpdateEmailsHandler = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess } = createTranslationHelpers(language);

  const { ids, ...updateData } = req.body;
  const count = await bulkUpdateEmails(ids, updateData);

  res.status(200).json({
    success: true,
    message: tSuccess("email.emails_updated", { count }),
    data: { updatedCount: count },
  });
});

/**
 * Bulk delete (soft delete) emails
 * Body: { ids: string[] }
 */
export const bulkDeleteEmailsHandler = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess } = createTranslationHelpers(language);

  const { ids } = req.body;
  const count = await bulkDeleteEmails(ids);

  res.status(200).json({
    success: true,
    message: tSuccess("email.emails_deleted", { count }),
    data: { deletedCount: count },
  });
});

// =============================================================================
// Search Controller
// =============================================================================

/**
 * Search emails with full-text search
 * Query params: email_account_id, q (query), page, limit
 */
export const searchEmailsHandler = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess } = createTranslationHelpers(language);

  const { email_account_id, q, page, limit } = req.query;

  const result = await searchEmails({
    email_account_id: email_account_id as string,
    query: q as string,
    page: page ? parseInt(page as string, 10) : 1,
    limit: limit ? Math.min(parseInt(limit as string, 10), 100) : 50,
  });

  res.status(200).json({
    success: true,
    message: tSuccess("email.search_completed"),
    data: result.data,
    pagination: result.pagination,
  });
});

// =============================================================================
// Statistics Controller
// =============================================================================

/**
 * Get email statistics for an email account
 */
export const getEmailStatsHandler = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess } = createTranslationHelpers(language);

  const { email_account_id } = req.query;

  if (!email_account_id) {
    res.status(400).json({
      success: false,
      message: "email_account_id is required",
    });
    return;
  }

  const stats = await getEmailStats(email_account_id as string);

  res.status(200).json({
    success: true,
    message: tSuccess("email.stats_retrieved"),
    data: stats,
  });
});
