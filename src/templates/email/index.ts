/**
 * Email Templates - Public API
 * Export all email template functions and types
 */

// Template functions
export { twoFactorCodeEmail, twoFactorCodeEmailPlainText } from "./two-factor-code.js";
export { buildEmailTemplate } from "./base-template.js";
export { studentWelcomeEmail, studentWelcomeEmailPlainText } from "./student-welcome.js";
export { setPasswordEmail, setPasswordEmailPlainText } from "./set-password.js";
export { emailVerifiedEmail, emailVerifiedEmailPlainText } from "./email-verified.js";
export { datenschutzEmail, datenschutzEmailPlainText } from "./datenschutz.js";
export { passwordChangedEmail, passwordChangedEmailPlainText } from "./password-changed.js";

// Email service
export { sendTwoFactorEmail, getEmailCompanyData } from "./email-service.js";

// Types
export type {
  EmailCompanyData,
  TwoFactorEmailData,
  PasswordResetEmailData,
  BaseEmailOptions,
  StudentWelcomeEmailData,
  SetPasswordEmailData,
  EmailVerifiedEmailData,
  DatenschutzEmailData,
  PasswordChangedEmailData,
} from "./types.js";
