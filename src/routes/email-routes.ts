import express from "express";
import {
  getEmailAccounts,
  getEmailAccountById,
  createNewEmailAccount,
  updateExistingEmailAccount,
  deleteExistingEmailAccount,
  testEmailAccountConnection,
  grantEmailAccountAccess,
  revokeEmailAccountAccess,
  getEmailAccountAccessList,
} from "../controllers/email/email-account-controller.js";
import {
  getEmails,
  getEmailById,
  updateExistingEmail,
  deleteExistingEmail,
  bulkUpdateEmailsHandler,
  bulkDeleteEmailsHandler,
  searchEmailsHandler,
  getEmailStatsHandler,
} from "../controllers/email/email-controller.js";
import {
  getLabels,
  getLabelById,
  createNewLabel,
  updateExistingLabel,
  deleteExistingLabel,
  bulkDeleteLabels,
  assignLabels,
  removeLabels,
  setLabels,
  getEmailsWithLabel,
} from "../controllers/email/email-label-controller.js";
import {
  getTemplates,
  getTemplateById,
  createNewTemplate,
  updateExistingTemplate,
  deleteExistingTemplate,
  bulkDeleteTemplates,
  getCategories,
  getTemplatesInCategory,
  duplicateExistingTemplate,
} from "../controllers/email/email-template-controller.js";
import {
  authenticateAccount,
  authorizeAccountPermissions,
} from "../middleware/account-auth-middleware.js";

const router = express.Router();

// =============================================================================
// Email Account CRUD Routes (Admin Only)
// =============================================================================

/**
 * GET /api/v1/email/accounts
 * Get all email accounts with pagination and filtering
 * Query params: search, is_active, page, limit, sortBy, sortOrder
 */
router.get(
  "/accounts",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_EMAIL_ACCOUNTS"),
  getEmailAccounts
);

/**
 * POST /api/v1/email/accounts
 * Create a new email account
 */
router.post(
  "/accounts",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_EMAIL_ACCOUNTS"),
  createNewEmailAccount
);

/**
 * GET /api/v1/email/accounts/:id
 * Get a single email account by ID
 */
router.get(
  "/accounts/:id",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_EMAIL_ACCOUNTS"),
  getEmailAccountById
);

/**
 * PATCH /api/v1/email/accounts/:id
 * Update an email account
 */
router.patch(
  "/accounts/:id",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_EMAIL_ACCOUNTS"),
  updateExistingEmailAccount
);

/**
 * DELETE /api/v1/email/accounts/:id
 * Soft delete an email account
 */
router.delete(
  "/accounts/:id",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_EMAIL_ACCOUNTS"),
  deleteExistingEmailAccount
);

// =============================================================================
// Connection Test Route
// =============================================================================

/**
 * POST /api/v1/email/accounts/:id/test
 * Test IMAP/SMTP connection for an email account
 */
router.post(
  "/accounts/:id/test",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_EMAIL_ACCOUNTS"),
  testEmailAccountConnection
);

// =============================================================================
// Access Control Routes
// =============================================================================

/**
 * GET /api/v1/email/accounts/:id/access
 * Get list of accounts with access to an email account
 */
router.get(
  "/accounts/:id/access",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_EMAIL_ACCOUNTS"),
  getEmailAccountAccessList
);

/**
 * POST /api/v1/email/accounts/:id/access
 * Grant an account access to an email account
 * Body: { account_id: string }
 */
router.post(
  "/accounts/:id/access",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_EMAIL_ACCOUNTS"),
  grantEmailAccountAccess
);

/**
 * DELETE /api/v1/email/accounts/:id/access/:accountId
 * Revoke an account's access to an email account
 */
router.delete(
  "/accounts/:id/access/:accountId",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_EMAIL_ACCOUNTS"),
  revokeEmailAccountAccess
);

// =============================================================================
// Email Message Routes
// =============================================================================

/**
 * GET /api/v1/email/messages
 * Get all emails with pagination and filtering
 * Query params: email_account_id, folder, is_read, is_starred, label_id, search, page, limit, sortBy, sortOrder
 */
router.get("/messages", authenticateAccount, authorizeAccountPermissions("READ_EMAILS"), getEmails);

/**
 * GET /api/v1/email/messages/:id
 * Get a single email by ID
 */
router.get(
  "/messages/:id",
  authenticateAccount,
  authorizeAccountPermissions("READ_EMAILS"),
  getEmailById
);

/**
 * PATCH /api/v1/email/messages/:id
 * Update an email (mark read/unread, starred, move folder)
 * Body: { is_read?: boolean, is_starred?: boolean, is_flagged?: boolean, folder?: EmailFolder }
 */
router.patch(
  "/messages/:id",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_EMAILS"),
  updateExistingEmail
);

/**
 * DELETE /api/v1/email/messages/:id
 * Soft delete an email
 */
router.delete(
  "/messages/:id",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_EMAILS"),
  deleteExistingEmail
);

/**
 * POST /api/v1/email/messages/bulk-update
 * Bulk update emails (mark read/unread, starred, move folder)
 * Body: { ids: string[], is_read?: boolean, is_starred?: boolean, folder?: EmailFolder }
 */
router.post(
  "/messages/bulk-update",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_EMAILS"),
  bulkUpdateEmailsHandler
);

/**
 * POST /api/v1/email/messages/bulk-delete
 * Bulk soft delete emails
 * Body: { ids: string[] }
 */
router.post(
  "/messages/bulk-delete",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_EMAILS"),
  bulkDeleteEmailsHandler
);

/**
 * POST /api/v1/email/messages/:id/labels
 * Set labels for an email (replaces all existing)
 * Body: { label_ids: string[] }
 */
router.post(
  "/messages/:id/labels",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_EMAILS"),
  setLabels
);

/**
 * PUT /api/v1/email/messages/:id/labels
 * Assign additional labels to an email
 * Body: { label_ids: string[] }
 */
router.put(
  "/messages/:id/labels",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_EMAILS"),
  assignLabels
);

/**
 * DELETE /api/v1/email/messages/:id/labels
 * Remove labels from an email
 * Body: { label_ids: string[] }
 */
router.delete(
  "/messages/:id/labels",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_EMAILS"),
  removeLabels
);

// =============================================================================
// Email Search Route
// =============================================================================

/**
 * GET /api/v1/email/search
 * Search emails with full-text search
 * Query params: email_account_id, q (query), page, limit
 */
router.get(
  "/search",
  authenticateAccount,
  authorizeAccountPermissions("READ_EMAILS"),
  searchEmailsHandler
);

/**
 * GET /api/v1/email/stats
 * Get email statistics for an email account
 * Query params: email_account_id
 */
router.get(
  "/stats",
  authenticateAccount,
  authorizeAccountPermissions("READ_EMAILS"),
  getEmailStatsHandler
);

// =============================================================================
// Email Label Routes
// =============================================================================

/**
 * GET /api/v1/email/labels
 * Get all labels with optional filtering
 * Query params: email_account_id, search, include_deleted
 */
router.get("/labels", authenticateAccount, authorizeAccountPermissions("READ_EMAILS"), getLabels);

/**
 * POST /api/v1/email/labels
 * Create a new label
 * Body: { email_account_id: string, name: string, color: string }
 */
router.post(
  "/labels",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_EMAIL_LABELS"),
  createNewLabel
);

/**
 * GET /api/v1/email/labels/:id
 * Get a single label by ID
 */
router.get(
  "/labels/:id",
  authenticateAccount,
  authorizeAccountPermissions("READ_EMAILS"),
  getLabelById
);

/**
 * PATCH /api/v1/email/labels/:id
 * Update an existing label
 * Body: { name?: string, color?: string }
 */
router.patch(
  "/labels/:id",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_EMAIL_LABELS"),
  updateExistingLabel
);

/**
 * DELETE /api/v1/email/labels/:id
 * Soft delete a label
 */
router.delete(
  "/labels/:id",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_EMAIL_LABELS"),
  deleteExistingLabel
);

/**
 * POST /api/v1/email/labels/bulk-delete
 * Bulk delete labels
 * Body: { ids: string[] }
 */
router.post(
  "/labels/bulk-delete",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_EMAIL_LABELS"),
  bulkDeleteLabels
);

/**
 * GET /api/v1/email/labels/:id/emails
 * Get emails with a specific label
 * Query params: page, limit
 */
router.get(
  "/labels/:id/emails",
  authenticateAccount,
  authorizeAccountPermissions("READ_EMAILS"),
  getEmailsWithLabel
);

// =============================================================================
// Email Template Routes
// =============================================================================

/**
 * GET /api/v1/email/templates
 * Get all templates with pagination and filtering
 * Query params: email_account_id, category, is_active, search, include_deleted, page, limit, sortBy, sortOrder
 */
router.get(
  "/templates",
  authenticateAccount,
  authorizeAccountPermissions("READ_EMAIL_TEMPLATES"),
  getTemplates
);

/**
 * POST /api/v1/email/templates
 * Create a new template
 * Body: { email_account_id?: string, name: string, category: string, subject?: string, body_html: string, is_active?: boolean }
 */
router.post(
  "/templates",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_EMAIL_TEMPLATES"),
  createNewTemplate
);

/**
 * GET /api/v1/email/templates/categories
 * Get all unique template categories
 * Query params: email_account_id
 */
router.get(
  "/templates/categories",
  authenticateAccount,
  authorizeAccountPermissions("READ_EMAIL_TEMPLATES"),
  getCategories
);

/**
 * GET /api/v1/email/templates/category/:category
 * Get templates by category
 * Query params: email_account_id
 */
router.get(
  "/templates/category/:category",
  authenticateAccount,
  authorizeAccountPermissions("READ_EMAIL_TEMPLATES"),
  getTemplatesInCategory
);

/**
 * GET /api/v1/email/templates/:id
 * Get a single template by ID
 */
router.get(
  "/templates/:id",
  authenticateAccount,
  authorizeAccountPermissions("READ_EMAIL_TEMPLATES"),
  getTemplateById
);

/**
 * PATCH /api/v1/email/templates/:id
 * Update an existing template
 * Body: { name?: string, category?: string, subject?: string, body_html?: string, is_active?: boolean }
 */
router.patch(
  "/templates/:id",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_EMAIL_TEMPLATES"),
  updateExistingTemplate
);

/**
 * DELETE /api/v1/email/templates/:id
 * Soft delete a template
 */
router.delete(
  "/templates/:id",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_EMAIL_TEMPLATES"),
  deleteExistingTemplate
);

/**
 * POST /api/v1/email/templates/:id/duplicate
 * Duplicate a template
 * Body: { new_name?: string }
 */
router.post(
  "/templates/:id/duplicate",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_EMAIL_TEMPLATES"),
  duplicateExistingTemplate
);

/**
 * POST /api/v1/email/templates/bulk-delete
 * Bulk delete templates
 * Body: { ids: string[] }
 */
router.post(
  "/templates/bulk-delete",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_EMAIL_TEMPLATES"),
  bulkDeleteTemplates
);

export default router;
