/**
 * Email Templates - Public API
 * Export all email template functions and types
 */

// Template functions
export { twoFactorCodeEmail, twoFactorCodeEmailPlainText } from "./two-factor-code.js";
export { buildEmailTemplate } from "./base-template.js";

// Email service
export { sendTwoFactorEmail, getEmailCompanyData } from "./email-service.js";

// Types
export type {
  EmailCompanyData,
  TwoFactorEmailData,
  PasswordResetEmailData,
  BaseEmailOptions,
} from "./types.js";
