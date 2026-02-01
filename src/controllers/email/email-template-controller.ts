import expressAsyncHandler from "express-async-handler";
import { Request, Response } from "express";
import {
  getAllTemplates,
  getTemplate,
  createTemplate,
  updateTemplate,
  deleteTemplate,
  deleteTemplates,
  getTemplateCategories,
  getTemplatesByCategory,
  duplicateTemplate,
  TemplateFilters,
  TemplateListOptions,
} from "../../services/db/email/email-template-service.js";
import {
  getLanguageFromReq,
  createTranslationHelpers,
} from "../../utils/response-translation-helper.js";

// =============================================================================
// Template CRUD Controllers
// =============================================================================

/**
 * Get all templates with pagination and filtering
 * Query params: email_account_id, category, is_active, search, include_deleted, page, limit, sortBy, sortOrder
 */
export const getTemplates = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess } = createTranslationHelpers(language);

  const {
    email_account_id,
    category,
    is_active,
    search,
    include_deleted,
    page,
    limit,
    sortBy,
    sortOrder,
  } = req.query;

  const filters: TemplateFilters = {
    email_account_id: email_account_id as string,
    category: category as string,
    is_active: is_active === "true" ? true : is_active === "false" ? false : undefined,
    search: search as string,
    include_deleted: include_deleted === "true",
  };

  const options: TemplateListOptions = {
    filters,
    page: page ? parseInt(page as string, 10) : 1,
    limit: limit ? Math.min(parseInt(limit as string, 10), 100) : 50,
    sortBy: sortBy as "name" | "category" | "created_at" | "updated_at",
    sortOrder: sortOrder as "asc" | "desc",
  };

  const result = await getAllTemplates(options);

  res.status(200).json({
    success: true,
    message: tSuccess("emailTemplate.templates_retrieved"),
    data: result.data,
    pagination: result.pagination,
  });
});

/**
 * Get a single template by ID
 */
export const getTemplateById = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess } = createTranslationHelpers(language);

  const { id } = req.params;
  const template = await getTemplate(id);

  res.status(200).json({
    success: true,
    message: tSuccess("emailTemplate.template_retrieved"),
    data: template,
  });
});

/**
 * Create a new template
 * Body: { email_account_id?: string, name: string, category: string, subject?: string, body_html: string, is_active?: boolean }
 */
export const createNewTemplate = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess } = createTranslationHelpers(language);

  const template = await createTemplate(req.body);

  res.status(201).json({
    success: true,
    message: tSuccess("emailTemplate.template_created"),
    data: template,
  });
});

/**
 * Update an existing template
 * Body: { name?: string, category?: string, subject?: string, body_html?: string, is_active?: boolean }
 */
export const updateExistingTemplate = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess } = createTranslationHelpers(language);

  const { id } = req.params;
  const template = await updateTemplate(id, req.body);

  res.status(200).json({
    success: true,
    message: tSuccess("emailTemplate.template_updated"),
    data: template,
  });
});

/**
 * Delete (soft delete) a template
 */
export const deleteExistingTemplate = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess } = createTranslationHelpers(language);

  const { id } = req.params;
  await deleteTemplate(id);

  res.status(200).json({
    success: true,
    message: tSuccess("emailTemplate.template_deleted"),
  });
});

/**
 * Bulk delete templates
 * Body: { ids: string[] }
 */
export const bulkDeleteTemplates = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess } = createTranslationHelpers(language);

  const { ids } = req.body;
  const count = await deleteTemplates(ids);

  res.status(200).json({
    success: true,
    message: tSuccess("emailTemplate.templates_deleted", { count }),
    data: { deletedCount: count },
  });
});

// =============================================================================
// Category Controllers
// =============================================================================

/**
 * Get all unique template categories
 * Query params: email_account_id
 */
export const getCategories = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess } = createTranslationHelpers(language);

  const { email_account_id } = req.query;

  const categories = await getTemplateCategories(email_account_id as string);

  res.status(200).json({
    success: true,
    message: tSuccess("emailTemplate.categories_retrieved"),
    data: categories,
  });
});

/**
 * Get templates by category
 * Query params: email_account_id
 */
export const getTemplatesInCategory = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess } = createTranslationHelpers(language);

  const { category } = req.params;
  const { email_account_id } = req.query;

  const templates = await getTemplatesByCategory(category, email_account_id as string);

  res.status(200).json({
    success: true,
    message: tSuccess("emailTemplate.templates_retrieved"),
    data: templates,
  });
});

/**
 * Duplicate a template
 * Body: { new_name?: string }
 */
export const duplicateExistingTemplate = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const language = getLanguageFromReq(req);
    const { tSuccess } = createTranslationHelpers(language);

    const { id } = req.params;
    const { new_name } = req.body;

    const template = await duplicateTemplate(id, new_name);

    res.status(201).json({
      success: true,
      message: tSuccess("emailTemplate.template_duplicated"),
      data: template,
    });
  }
);
