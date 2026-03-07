/**
 * Standalone Email Templates - Public API
 * Email templates for standalone invoicing system
 */

// Invoice templates
export {
  standaloneInvoiceEmail,
  standaloneInvoiceEmailPlainText,
  type StandaloneInvoiceEmailData,
} from "./invoice.js";

// Payment reminder templates
export {
  standalonePaymentReminderEmail,
  standalonePaymentReminderEmailPlainText,
  type StandalonePaymentReminderEmailData,
} from "./payment-reminder.js";

// Payment confirmation templates
export {
  standalonePaymentConfirmationEmail,
  standalonePaymentConfirmationEmailPlainText,
  type StandalonePaymentConfirmationEmailData,
} from "./payment-confirmation.js";
