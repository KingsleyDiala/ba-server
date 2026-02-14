import express from "express";
import {
  getEmailAccounts,
  getEmailAccountById,
  createNewEmailAccount,
  updateExistingEmailAccount,
  deleteExistingEmailAccount,
  testEmailAccountConnection,
  testConnectionWithCredentials,
  grantEmailAccountAccess,
  revokeEmailAccountAccess,
  getEmailAccountAccessList,
  syncEmailAccount,
  testImapConnection,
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
  sendEmail,
  replyToEmail,
  forwardEmail,
} from "../controllers/email/email-compose-controller.js";
import {
  getDrafts,
  getDraftById,
  createNewDraft,
  updateExistingDraft,
  deleteExistingDraft,
  sendDraft,
} from "../controllers/email/email-draft-controller.js";
import {
  scheduleEmail,
  getScheduledEmails,
  getScheduledEmailById,
  updateScheduledEmailById,
  cancelScheduledEmailById,
} from "../controllers/email/email-scheduled-controller.js";
import {
  uploadAttachmentHandler,
  getAttachmentsHandler,
  getAttachmentByIdHandler,
  downloadAttachmentHandler,
  deleteAttachmentHandler,
  getEmailAttachmentsHandler,
  getDraftAttachmentsHandler,
  streamAttachmentHandler,
} from "../controllers/email/email-attachment-controller.js";
import {
  authenticateAccount,
  authorizeAccountPermissions,
} from "../middleware/account-auth-middleware.js";
import auditLogMiddleware from "../middleware/auditLogMiddleware.js";
import fileUpload from "express-fileupload";

const router = express.Router();

// File upload middleware for compose routes (send, reply, forward)
const emailFileUpload = fileUpload({
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB per file
  abortOnLimit: true,
});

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
  auditLogMiddleware("EmailAccount"),
  createNewEmailAccount
);

/**
 * POST /api/v1/email/accounts/test-connection
 * Test IMAP/SMTP connection with provided credentials (before saving)
 * Used to validate email server settings during account creation
 * Body: { email, username, password, imap_host, imap_port, smtp_host, smtp_port, use_ssl }
 */
router.post(
  "/accounts/test-connection",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_EMAIL_ACCOUNTS"),
  testConnectionWithCredentials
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
  auditLogMiddleware("EmailAccount"),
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
  auditLogMiddleware("EmailAccount"),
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
  auditLogMiddleware("EmailAccount"),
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
  auditLogMiddleware("EmailAccount"),
  revokeEmailAccountAccess
);

// =============================================================================
// Email Sync Routes
// =============================================================================

/**
 * POST /api/v1/email/accounts/:id/sync
 * Manually trigger email sync for an account
 * Query params:
 *   - folder (optional) - Sync specific folder, defaults to INBOX
 *   - full (optional) - If "true", sync all folders
 */
router.post(
  "/accounts/:id/sync",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_EMAIL_ACCOUNTS"),
  syncEmailAccount
);

/**
 * POST /api/v1/email/accounts/:id/test-imap
 * Test IMAP connection for an email account
 */
router.post(
  "/accounts/:id/test-imap",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_EMAIL_ACCOUNTS"),
  testImapConnection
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
  auditLogMiddleware("Email"),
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
  auditLogMiddleware("Email"),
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
  auditLogMiddleware("Email"),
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
  auditLogMiddleware("Email"),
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

/**
 * POST /api/v1/email/messages/:id/reply
 * Reply to an email
 * Body: { body_html: string, body_text?: string, cc?: string[], bcc?: string[], reply_all?: boolean, attachments?: File[] }
 */
router.post(
  "/messages/:id/reply",
  authenticateAccount,
  authorizeAccountPermissions("SEND_EMAILS"),
  emailFileUpload,
  auditLogMiddleware("Email"),
  replyToEmail
);

/**
 * POST /api/v1/email/messages/:id/forward
 * Forward an email
 * Body: { to: string[], cc?: string[], bcc?: string[], body_html?: string, include_attachments?: boolean, attachments?: File[] }
 */
router.post(
  "/messages/:id/forward",
  authenticateAccount,
  authorizeAccountPermissions("SEND_EMAILS"),
  emailFileUpload,
  auditLogMiddleware("Email"),
  forwardEmail
);

// =============================================================================
// Email Compose Routes
// =============================================================================

/**
 * POST /api/v1/email/send
 * Send a new email
 * Body: { email_account_id: string, to: string[], cc?: string[], bcc?: string[], subject: string, body_html: string, body_text?: string, use_template?: boolean, attachments?: File[] }
 */
router.post(
  "/send",
  authenticateAccount,
  authorizeAccountPermissions("SEND_EMAILS"),
  emailFileUpload,
  auditLogMiddleware("Email"),
  sendEmail
);

// =============================================================================
// Email Draft Routes
// =============================================================================

/**
 * GET /api/v1/email/drafts
 * Get all drafts with pagination and filtering
 * Query params: email_account_id, page, limit, sortBy, sortOrder
 */
router.get("/drafts", authenticateAccount, authorizeAccountPermissions("READ_EMAILS"), getDrafts);

/**
 * POST /api/v1/email/drafts
 * Create a new draft
 * Body: { email_account_id: string, to?: string[], cc?: string[], bcc?: string[], subject?: string, body_html?: string, reply_to_email_id?: string }
 */
router.post(
  "/drafts",
  authenticateAccount,
  authorizeAccountPermissions("SEND_EMAILS"),
  auditLogMiddleware("EmailDraft"),
  createNewDraft
);

/**
 * GET /api/v1/email/drafts/:id
 * Get a single draft by ID
 */
router.get(
  "/drafts/:id",
  authenticateAccount,
  authorizeAccountPermissions("READ_EMAILS"),
  getDraftById
);

/**
 * PATCH /api/v1/email/drafts/:id
 * Update an existing draft
 * Body: { to?: string[], cc?: string[], bcc?: string[], subject?: string, body_html?: string }
 */
router.patch(
  "/drafts/:id",
  authenticateAccount,
  authorizeAccountPermissions("SEND_EMAILS"),
  auditLogMiddleware("EmailDraft"),
  updateExistingDraft
);

/**
 * DELETE /api/v1/email/drafts/:id
 * Delete a draft
 */
router.delete(
  "/drafts/:id",
  authenticateAccount,
  authorizeAccountPermissions("SEND_EMAILS"),
  auditLogMiddleware("EmailDraft"),
  deleteExistingDraft
);

/**
 * POST /api/v1/email/drafts/:id/send
 * Send a draft
 */
router.post(
  "/drafts/:id/send",
  authenticateAccount,
  authorizeAccountPermissions("SEND_EMAILS"),
  auditLogMiddleware("EmailDraft"),
  sendDraft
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
  auditLogMiddleware("EmailLabel"),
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
  auditLogMiddleware("EmailLabel"),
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
  auditLogMiddleware("EmailLabel"),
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
  auditLogMiddleware("EmailLabel"),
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
  auditLogMiddleware("EmailTemplate"),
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
  auditLogMiddleware("EmailTemplate"),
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
  auditLogMiddleware("EmailTemplate"),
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
  auditLogMiddleware("EmailTemplate"),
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
  auditLogMiddleware("EmailTemplate"),
  bulkDeleteTemplates
);

// =============================================================================
// Scheduled Email Routes
// =============================================================================

/**
 * POST /api/v1/email/schedule
 * Schedule a new email to be sent at a specific time
 * Body: { email_account_id: string, to: string[], cc?: string[], bcc?: string[], subject: string, body_html: string, scheduled_for: string, attachments?: File[] }
 */
router.post(
  "/schedule",
  authenticateAccount,
  authorizeAccountPermissions("SEND_EMAILS"),
  emailFileUpload,
  auditLogMiddleware("ScheduledEmail"),
  scheduleEmail
);

/**
 * GET /api/v1/email/scheduled
 * Get all scheduled emails with pagination and filtering
 * Query params: email_account_id, status, page, limit, sortBy, sortOrder
 */
router.get(
  "/scheduled",
  authenticateAccount,
  authorizeAccountPermissions("READ_EMAILS"),
  getScheduledEmails
);

/**
 * GET /api/v1/email/scheduled/:id
 * Get a single scheduled email by ID
 */
router.get(
  "/scheduled/:id",
  authenticateAccount,
  authorizeAccountPermissions("READ_EMAILS"),
  getScheduledEmailById
);

/**
 * PATCH /api/v1/email/scheduled/:id
 * Update a scheduled email (only PENDING emails can be updated)
 * Body: { to?: string[], cc?: string[], bcc?: string[], subject?: string, body_html?: string, scheduled_for?: string, attachments?: File[], keep_attachment_ids?: string[] }
 */
router.patch(
  "/scheduled/:id",
  authenticateAccount,
  authorizeAccountPermissions("SEND_EMAILS"),
  emailFileUpload,
  auditLogMiddleware("ScheduledEmail"),
  updateScheduledEmailById
);

/**
 * DELETE /api/v1/email/scheduled/:id
 * Cancel a scheduled email (only PENDING emails can be cancelled)
 */
router.delete(
  "/scheduled/:id",
  authenticateAccount,
  authorizeAccountPermissions("SEND_EMAILS"),
  auditLogMiddleware("ScheduledEmail"),
  cancelScheduledEmailById
);

// =============================================================================
// Email Attachment Routes
// =============================================================================

/**
 * POST /api/v1/email/attachments/upload
 * Upload a new attachment (multipart/form-data)
 * Body:
 *   - file: File to upload (required)
 *   - email_account_id: string (required)
 *   - email_id?: string (for email attachments)
 *   - draft_id?: string (for draft attachments)
 *   - scheduled_email_id?: string (for scheduled email attachments)
 */
router.post(
  "/attachments/upload",
  authenticateAccount,
  authorizeAccountPermissions("SEND_EMAILS"),
  auditLogMiddleware("EmailAttachment"),
  uploadAttachmentHandler
);

/**
 * GET /api/v1/email/attachments
 * Get all attachments with pagination and filtering
 * Query params: email_account_id, email_id, draft_id, page, limit, sortBy, sortOrder
 */
router.get(
  "/attachments",
  authenticateAccount,
  authorizeAccountPermissions("READ_EMAILS"),
  getAttachmentsHandler
);

/**
 * GET /api/v1/email/attachments/:id
 * Get a single attachment by ID
 */
router.get(
  "/attachments/:id",
  authenticateAccount,
  authorizeAccountPermissions("READ_EMAILS"),
  getAttachmentByIdHandler
);

/**
 * GET /api/v1/email/attachments/:id/download
 * Get a download URL for an attachment
 * Query params: expires (URL expiration in seconds, default 3600)
 */
router.get(
  "/attachments/:id/download",
  authenticateAccount,
  authorizeAccountPermissions("READ_EMAILS"),
  downloadAttachmentHandler
);

/**
 * GET /api/v1/email/attachments/:id/stream
 * Stream attachment content directly from IMAP server
 * Used for IMAP-sourced attachments that aren't stored in S3
 */
router.get(
  "/attachments/:id/stream",
  authenticateAccount,
  authorizeAccountPermissions("READ_EMAILS"),
  streamAttachmentHandler
);

/**
 * DELETE /api/v1/email/attachments/:id
 * Delete an attachment
 */
router.delete(
  "/attachments/:id",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_EMAILS"),
  auditLogMiddleware("EmailAttachment"),
  deleteAttachmentHandler
);

/**
 * GET /api/v1/email/messages/:emailId/attachments
 * Get all attachments for a specific email
 */
router.get(
  "/messages/:emailId/attachments",
  authenticateAccount,
  authorizeAccountPermissions("READ_EMAILS"),
  getEmailAttachmentsHandler
);

/**
 * GET /api/v1/email/drafts/:draftId/attachments
 * Get all attachments for a specific draft
 */
router.get(
  "/drafts/:draftId/attachments",
  authenticateAccount,
  authorizeAccountPermissions("READ_EMAILS"),
  getDraftAttachmentsHandler
);

export default router;
