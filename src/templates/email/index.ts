/**
 * Email Templates - Public API
 * Export all email template functions and types
 */

// Template functions - Authentication & Security
export { twoFactorCodeEmail, twoFactorCodeEmailPlainText } from "./two-factor-code.js";
export { buildEmailTemplate } from "./base-template.js";
export { studentWelcomeEmail, studentWelcomeEmailPlainText } from "./student-welcome.js";
export { userWelcomeEmail, userWelcomeEmailPlainText } from "./user-welcome.js";
export { setPasswordEmail, setPasswordEmailPlainText } from "./set-password.js";
export { emailVerifiedEmail, emailVerifiedEmailPlainText } from "./email-verified.js";
export { datenschutzEmail, datenschutzEmailPlainText } from "./datenschutz.js";
export { passwordChangedEmail, passwordChangedEmailPlainText } from "./password-changed.js";
export { resetPasswordEmail, resetPasswordEmailPlainText } from "./resetPassword.js";

// Template functions - Cost Estimates
export { costEstimateEmail, costEstimateEmailPlainText } from "./cost-estimate.js";

// Template functions - Invoices & Payments
export { invoiceEmail, invoiceEmailPlainText } from "./invoice.js";
export { paymentReminderEmail, paymentReminderEmailPlainText } from "./payment-reminder.js";
export {
  consolidatedPaymentReminderEmail,
  consolidatedPaymentReminderEmailPlainText,
} from "./consolidated-payment-reminder.js";
export { creditNoteEmail, creditNoteEmailPlainText } from "./credit-note.js";
export { invoiceVoidEmail, invoiceVoidEmailPlainText } from "./invoice-void.js";
export { receiptEmail, receiptEmailPlainText } from "./receipt.js";
export { gutschriftEmail, gutschriftEmailPlainText } from "./gutschrift.js";
export { paymentFailedEmail, paymentFailedEmailPlainText } from "./payment-failed.js";

// Template functions - Lessons
export { lessonBookedEmail, lessonBookedEmailPlainText } from "./lesson-booked.js";
export { lessonReminderEmail, lessonReminderEmailPlainText } from "./lesson-reminder.js";
export { lessonCancelledEmail, lessonCancelledEmailPlainText } from "./lesson-cancelled.js";

// Template functions - Exams
export { examBookedEmail, examBookedEmailPlainText } from "./exam-booked.js";
export { examResultEmail, examResultEmailPlainText } from "./exam-result.js";

// Template functions - Documents
export { documentApprovedEmail, documentApprovedEmailPlainText } from "./document-approved.js";
export { documentRejectedEmail, documentRejectedEmailPlainText } from "./document-rejected.js";

// Template functions - Admin
export { adminRatingDigestEmail, adminRatingDigestEmailPlainText } from "./admin-rating-digest.js";
export {
  accountDeletionRequestEmail,
  accountDeletionRequestEmailPlainText,
} from "./account-deletion-request.js";
export {
  accountDeletionResolvedEmail,
  accountDeletionResolvedEmailPlainText,
} from "./account-deletion-resolved.js";

// Template functions - Website Contact & Registration
export {
  contactFormNotificationEmail,
  contactFormNotificationEmailPlainText,
} from "./contact-form-notification.js";
export {
  registrationLeadConfirmationEmail,
  registrationLeadConfirmationEmailPlainText,
} from "./registration-lead-confirmation.js";
export {
  registrationLeadAdminNotificationEmail,
  registrationLeadAdminNotificationEmailPlainText,
} from "./registration-lead-admin-notification.js";
export {
  registrationPaymentLinkEmail,
  registrationPaymentLinkEmailPlainText,
} from "./registration-payment-link.js";
export {
  registrationLeadRejectionEmail,
  registrationLeadRejectionEmailPlainText,
} from "./registration-lead-rejection.js";

// Template functions - Standalone Invoicing
export {
  standaloneInvoiceEmail,
  standaloneInvoiceEmailPlainText,
  standalonePaymentReminderEmail,
  standalonePaymentReminderEmailPlainText,
  type StandaloneInvoiceEmailData,
  type StandalonePaymentReminderEmailData,
} from "./standalone/index.js";

// Email service
export { sendTwoFactorEmail, getEmailCompanyData } from "./email-service.js";

// Types
export type {
  EmailCompanyData,
  TwoFactorEmailData,
  PasswordResetEmailData,
  BaseEmailOptions,
  StudentWelcomeEmailData,
  UserWelcomeEmailData,
  SetPasswordEmailData,
  EmailVerifiedEmailData,
  DatenschutzEmailData,
  PasswordChangedEmailData,
  // Invoice & Payment types
  InvoiceEmailData,
  PaymentReminderEmailData,
  ConsolidatedReminderEmailData,
  InvoiceSummaryData,
  StudentInvoiceGroup,
  CreditNoteEmailData,
  InvoiceVoidEmailData,
  ReceiptEmailData,
  GutschriftEmailData,
  PaymentFailedEmailData,
  // Lesson types
  LessonBookedEmailData,
  LessonReminderEmailData,
  LessonCancelledEmailData,
  // Exam types
  ExamBookedEmailData,
  ExamResultEmailData,
  // Document types
  DocumentApprovedEmailData,
  DocumentRejectedEmailData,
  // Admin types
  AdminRatingDigestEmailData,
  InstructorDigestEntry,
  LowRatingEntry,
  // Cost Estimate types
  CostEstimateEmailData,
  // Account Deletion types
  AccountDeletionRequestEmailData,
  AccountDeletionResolvedEmailData,
  // Website Contact & Registration types
  ContactFormNotificationEmailData,
  RegistrationLeadConfirmationEmailData,
  RegistrationLeadAdminNotificationEmailData,
  RegistrationPaymentLinkEmailData,
  RegistrationLeadRejectionEmailData,
} from "./types.js";
