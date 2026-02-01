import expressAsyncHandler from "express-async-handler";
import { Request, Response } from "express";
import {
  getAllLabels,
  getLabel,
  createLabel,
  updateLabel,
  deleteLabel,
  deleteLabels,
  assignLabelsToEmail,
  removeLabelsFromEmail,
  setEmailLabels,
  getEmailsByLabel,
  LabelFilters,
} from "../../services/db/email/email-label-service.js";
import {
  getLanguageFromReq,
  createTranslationHelpers,
} from "../../utils/response-translation-helper.js";

// =============================================================================
// Label CRUD Controllers
// =============================================================================

/**
 * Get all labels with optional filtering
 * Query params: email_account_id, search, include_deleted
 */
export const getLabels = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess } = createTranslationHelpers(language);

  const { email_account_id, search, include_deleted } = req.query;

  const filters: LabelFilters = {
    email_account_id: email_account_id as string,
    search: search as string,
    include_deleted: include_deleted === "true",
  };

  const labels = await getAllLabels(filters);

  res.status(200).json({
    success: true,
    message: tSuccess("emailLabel.labels_retrieved"),
    data: labels,
  });
});

/**
 * Get a single label by ID
 */
export const getLabelById = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess } = createTranslationHelpers(language);

  const { id } = req.params;
  const label = await getLabel(id);

  res.status(200).json({
    success: true,
    message: tSuccess("emailLabel.label_retrieved"),
    data: label,
  });
});

/**
 * Create a new label
 * Body: { email_account_id: string, name: string, color: string }
 */
export const createNewLabel = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess } = createTranslationHelpers(language);

  const label = await createLabel(req.body);

  res.status(201).json({
    success: true,
    message: tSuccess("emailLabel.label_created"),
    data: label,
  });
});

/**
 * Update an existing label
 * Body: { name?: string, color?: string }
 */
export const updateExistingLabel = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess } = createTranslationHelpers(language);

  const { id } = req.params;
  const label = await updateLabel(id, req.body);

  res.status(200).json({
    success: true,
    message: tSuccess("emailLabel.label_updated"),
    data: label,
  });
});

/**
 * Delete (soft delete) a label
 */
export const deleteExistingLabel = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess } = createTranslationHelpers(language);

  const { id } = req.params;
  await deleteLabel(id);

  res.status(200).json({
    success: true,
    message: tSuccess("emailLabel.label_deleted"),
  });
});

/**
 * Bulk delete labels
 * Body: { ids: string[] }
 */
export const bulkDeleteLabels = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess } = createTranslationHelpers(language);

  const { ids } = req.body;
  const count = await deleteLabels(ids);

  res.status(200).json({
    success: true,
    message: tSuccess("emailLabel.labels_deleted", { count }),
    data: { deletedCount: count },
  });
});

// =============================================================================
// Label Assignment Controllers
// =============================================================================

/**
 * Assign labels to an email
 * Body: { label_ids: string[] }
 */
export const assignLabels = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess } = createTranslationHelpers(language);

  const { id } = req.params; // email id
  const { label_ids } = req.body;

  await assignLabelsToEmail(id, label_ids);

  res.status(200).json({
    success: true,
    message: tSuccess("emailLabel.labels_assigned"),
  });
});

/**
 * Remove labels from an email
 * Body: { label_ids: string[] }
 */
export const removeLabels = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess } = createTranslationHelpers(language);

  const { id } = req.params; // email id
  const { label_ids } = req.body;

  await removeLabelsFromEmail(id, label_ids);

  res.status(200).json({
    success: true,
    message: tSuccess("emailLabel.labels_removed"),
  });
});

/**
 * Set labels for an email (replaces all existing)
 * Body: { label_ids: string[] }
 */
export const setLabels = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess } = createTranslationHelpers(language);

  const { id } = req.params; // email id
  const { label_ids } = req.body;

  await setEmailLabels(id, label_ids || []);

  res.status(200).json({
    success: true,
    message: tSuccess("emailLabel.labels_updated"),
  });
});

/**
 * Get emails by label
 * Query params: page, limit
 */
export const getEmailsWithLabel = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess } = createTranslationHelpers(language);

  const { id } = req.params; // label id
  const { page, limit } = req.query;

  const result = await getEmailsByLabel(
    id,
    page ? parseInt(page as string, 10) : 1,
    limit ? Math.min(parseInt(limit as string, 10), 100) : 50
  );

  res.status(200).json({
    success: true,
    message: tSuccess("emailLabel.emails_retrieved"),
    data: result.data,
    pagination: result.pagination,
  });
});
