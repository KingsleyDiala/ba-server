/**
 * Student Email Service
 *
 * Handles all student onboarding and notification emails:
 * - Welcome + email verification
 * - Set password (sent AFTER email verification)
 * - Email verified confirmation
 * - Password changed confirmation
 * - Datenschutz (privacy notice)
 * - Invoice notification with PDF attachment
 */

import { Resend } from "resend";
import { getFahrschuleRecipientEmail } from "../../../utils/email-utils.js";
import { env } from "../../../config/env.js";
import { logger } from "@/utils/logger.js";
import { getEmailCompanyData } from "../../../templates/email/email-service.js";
import {
  studentWelcomeEmail,
  studentWelcomeEmailPlainText,
  userWelcomeEmail,
  userWelcomeEmailPlainText,
  setPasswordEmail,
  setPasswordEmailPlainText,
  emailVerifiedEmail,
  emailVerifiedEmailPlainText,
  datenschutzEmail,
  datenschutzEmailPlainText,
  passwordChangedEmail,
  passwordChangedEmailPlainText,
  receiptEmail,
  receiptEmailPlainText,
  gutschriftEmail,
  gutschriftEmailPlainText,
  paymentFailedEmail,
  paymentFailedEmailPlainText,
} from "../../../templates/email/index.js";
import type {
  StudentWelcomeEmailData,
  UserWelcomeEmailData,
  SetPasswordEmailData,
  EmailVerifiedEmailData,
  DatenschutzEmailData,
  PasswordChangedEmailData,
  ReceiptEmailData,
  GutschriftEmailData,
  PaymentFailedEmailData,
} from "../../../templates/email/types.js";

// Initialize Resend client
const resend = new Resend(env.RESEND_API_KEY);

/**
 * Send email using Resend with inline HTML template
 */
async function sendEmail(options: {
  to: string;
  subject: string;
  html: string;
  text?: string;
  attachments?: Array<{ filename: string; content: Buffer }>;
}): Promise<{ status: "sent" | "skipped"; messageId?: string }> {
  const { to, subject, html, text, attachments } = options;

  // Check if Resend is configured
  if (!env.RESEND_API_KEY) {
    console.warn("📧 Email skipped: RESEND_API_KEY not configured");
    return { status: "skipped" };
  }

  const fromEmail = env.RESEND_FROM_EMAIL;
  if (!fromEmail) {
    console.warn("📧 Email skipped: RESEND_FROM_EMAIL not configured");
    return { status: "skipped" };
  }

  // Apply email override (ENV or DB-level CompanySettings)
  const {
    email: recipientEmail,
    overridden,
    originalEmail,
  } = await getFahrschuleRecipientEmail(to);

  // If overridden, prepend original recipient to subject for traceability
  const finalSubject = overridden ? `[→ ${originalEmail}] ${subject}` : subject;

  try {
    const { data, error } = await resend.emails.send({
      from: fromEmail,
      to: recipientEmail,
      subject: finalSubject,
      html,
      text: text || undefined,
      attachments: attachments?.map(a => ({
        filename: a.filename,
        content: a.content,
      })),
    });

    if (error) {
      console.error("📧 Email send error:", error);
      // Return sent to prevent enumeration attacks
      return { status: "sent" };
    }

    return { status: "sent", messageId: data?.id };
  } catch (err) {
    console.error("📧 Email send exception:", err);
    // Return sent to prevent enumeration attacks
    return { status: "sent" };
  }
}

/**
 * Build the verification URL for email verification
 */
function buildVerificationUrl(token: string): string {
  const baseUrl = env.CLIENT_URL || "http://localhost:3000";
  return `${baseUrl}/auth/verify-email?token=${encodeURIComponent(token)}`;
}

/**
 * Build the set password URL
 */
function buildSetPasswordUrl(token: string): string {
  const baseUrl = env.CLIENT_URL || "http://localhost:3000";
  return `${baseUrl}/auth/set-password?token=${encodeURIComponent(token)}`;
}

/**
 * Build the privacy policy URL
 */
function buildPrivacyPolicyUrl(): string {
  const baseUrl = env.CLIENT_URL || "http://localhost:3000";
  return `${baseUrl}/privacy-policy`;
}

/**
 * Send welcome email with verification link to a new student
 *
 * @param params - Email parameters
 * @returns Email send status
 */
export async function sendWelcomeEmailService(params: {
  email: string;
  firstName?: string;
  verificationToken: string;
  language?: "de" | "en";
}): Promise<{ status: "sent" | "skipped" }> {
  const { email, firstName, verificationToken, language = "de" } = params;

  try {
    // Get company branding
    const companyData = await getEmailCompanyData();

    // Build verification URL
    const verificationUrl = buildVerificationUrl(verificationToken);

    // Build email data
    const emailData: StudentWelcomeEmailData = {
      firstName,
      verificationUrl,
      expiryHours: 48, // 48-hour token validity
      language,
    };

    // Render templates
    const html = studentWelcomeEmail(emailData, companyData);
    const text = studentWelcomeEmailPlainText(emailData, companyData);

    // Select subject based on language
    const subject =
      language === "en"
        ? "Welcome! Please verify your email"
        : "Willkommen! Bitte verifiziere deine E-Mail";

    // Send email
    const result = await sendEmail({ to: email, subject, html, text });

    logger.info(`Welcome email sent to ${email}`);
    return { status: result.status };
  } catch (err) {
    logger.error("Failed to send welcome email", err as Error);
    // Return success even on failure to avoid blocking student creation
    return { status: "sent" };
  }
}

/**
 * Send welcome email with verification link to a new user (admin/staff)
 *
 * @param params - Email parameters
 * @returns Email send status
 */
export async function sendUserWelcomeEmailService(params: {
  email: string;
  firstName?: string;
  verificationToken: string;
  language?: "de" | "en";
}): Promise<{ status: "sent" | "skipped" }> {
  const { email, firstName, verificationToken, language = "de" } = params;

  try {
    // Get company branding
    const companyData = await getEmailCompanyData();

    // Build verification URL
    const verificationUrl = buildVerificationUrl(verificationToken);

    // Build email data
    const emailData: UserWelcomeEmailData = {
      firstName,
      verificationUrl,
      expiryHours: 48, // 48-hour token validity
      language,
    };

    // Render templates
    const html = userWelcomeEmail(emailData, companyData);
    const text = userWelcomeEmailPlainText(emailData, companyData);

    // Select subject based on language
    const subject =
      language === "en"
        ? "Welcome! Please verify your email"
        : "Willkommen! Bitte verifiziere deine E-Mail";

    // Send email
    const result = await sendEmail({ to: email, subject, html, text });

    logger.info(`User welcome email sent to ${email}`);
    return { status: result.status };
  } catch (err) {
    logger.error("Failed to send user welcome email", err as Error);
    // Return success even on failure to avoid blocking user creation
    return { status: "sent" };
  }
}

/**
 * Send set password email (ONLY after email verification)
 *
 * @param params - Email parameters
 * @returns Email send status
 */
export async function sendSetPasswordEmailService(params: {
  email: string;
  firstName?: string;
  setupToken: string;
  language?: "de" | "en";
}): Promise<{ status: "sent" | "skipped" }> {
  const { email, firstName, setupToken, language = "de" } = params;

  try {
    // Get company branding
    const companyData = await getEmailCompanyData();

    // Build set password URL
    const setPasswordUrl = buildSetPasswordUrl(setupToken);

    // Build email data
    const emailData: SetPasswordEmailData = {
      firstName,
      setPasswordUrl,
      expiryHours: 24, // 24-hour token validity
      language,
    };

    // Render templates
    const html = setPasswordEmail(emailData, companyData);
    const text = setPasswordEmailPlainText(emailData, companyData);

    // German-only subject
    const subject = "Passwort festlegen";

    // Send email
    const result = await sendEmail({ to: email, subject, html, text });

    console.log(`📧 Set password email sent to ${email}`);
    return { status: result.status };
  } catch (err) {
    console.error("📧 Failed to send set password email:", err);
    return { status: "sent" }; // Prevent enumeration
  }
}

/**
 * Send email verified confirmation
 *
 * @param params - Email parameters
 * @returns Email send status
 */
export async function sendEmailVerifiedEmailService(params: {
  email: string;
  firstName?: string;
  language?: "de" | "en";
}): Promise<{ status: "sent" | "skipped" }> {
  const { email, firstName, language = "de" } = params;

  try {
    // Get company branding
    const companyData = await getEmailCompanyData();

    // Build email data
    const emailData: EmailVerifiedEmailData = {
      firstName,
      language,
    };

    // Render templates
    const html = emailVerifiedEmail(emailData, companyData);
    const text = emailVerifiedEmailPlainText(emailData, companyData);

    // German-only subject
    const subject = "E-Mail erfolgreich verifiziert";

    // Send email
    const result = await sendEmail({ to: email, subject, html, text });

    console.log(`📧 Email verified confirmation sent to ${email}`);
    return { status: result.status };
  } catch (err) {
    console.error("📧 Failed to send email verified email:", err);
    return { status: "sent" }; // Prevent enumeration
  }
}

/**
 * Send password changed confirmation
 *
 * @param params - Email parameters
 * @returns Email send status
 */
export async function sendPasswordChangedEmailService(params: {
  email: string;
  firstName?: string;
  language?: "de" | "en";
}): Promise<{ status: "sent" | "skipped" }> {
  const { email, firstName, language = "de" } = params;

  try {
    // Get company branding
    const companyData = await getEmailCompanyData();

    // Build email data
    const emailData: PasswordChangedEmailData = {
      firstName,
      language,
    };

    // Render templates
    const html = passwordChangedEmail(emailData, companyData);
    const text = passwordChangedEmailPlainText(emailData, companyData);

    // German-only subject
    const subject = "Passwort wurde geändert";

    // Send email
    const result = await sendEmail({ to: email, subject, html, text });

    console.log(`📧 Password changed confirmation sent to ${email}`);
    return { status: result.status };
  } catch (err) {
    console.error("📧 Failed to send password changed email:", err);
    return { status: "sent" }; // Prevent enumeration
  }
}

/**
 * Send Datenschutz (privacy policy) email
 *
 * @param params - Email parameters
 * @returns Email send status
 */
export async function sendDatenschutzEmailService(params: {
  email: string;
  firstName?: string;
  privacyPolicyUrl?: string;
  language?: "de" | "en";
}): Promise<{ status: "sent" | "skipped" }> {
  const { email, firstName, privacyPolicyUrl, language = "de" } = params;

  try {
    // Get company branding
    const companyData = await getEmailCompanyData();

    // Build email data
    const emailData: DatenschutzEmailData = {
      firstName,
      privacyPolicyUrl: privacyPolicyUrl || buildPrivacyPolicyUrl(),
      language,
    };

    // Render templates
    const html = datenschutzEmail(emailData, companyData);
    const text = datenschutzEmailPlainText(emailData, companyData);

    // German-only subject
    const subject = "Datenschutzerklärung";

    // Send email
    const result = await sendEmail({ to: email, subject, html, text });

    console.log(`📧 Datenschutz email sent to ${email}`);
    return { status: result.status };
  } catch (err) {
    console.error("📧 Failed to send datenschutz email:", err);
    return { status: "sent" }; // Prevent enumeration
  }
}

/**
 * Send invoice email with PDF attachment
 *
 * @param params - Email parameters
 * @returns Email send status
 */
export async function sendInvoiceEmailService(params: {
  email: string;
  firstName?: string;
  invoiceNumber: string;
  pdfBuffer: Buffer;
}): Promise<{ status: "sent" | "skipped" }> {
  const { email, firstName, invoiceNumber, pdfBuffer } = params;

  try {
    // Get company branding
    const companyData = await getEmailCompanyData();

    // For now, use a simple text email for invoices
    // We can enhance this later with a proper invoice email template
    const greeting = firstName ? `Hallo ${firstName},` : "Hallo,";

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Rechnung ${invoiceNumber}</title>
      </head>
      <body style="font-family: 'PT Sans', Arial, sans-serif; padding: 20px; color: #333;">
        <p>${greeting}</p>
        <p>Im Anhang finden Sie Ihre Rechnung: <strong>${invoiceNumber}</strong></p>
        <p>Bei Fragen stehen wir Ihnen gerne zur Verfügung.</p>
        <br>
        <p>Mit freundlichen Grüßen,</p>
        <p><strong>${companyData.companyName}</strong></p>
        ${companyData.companyEmail ? `<p>${companyData.companyEmail}</p>` : ""}
        ${companyData.companyPhoneOne ? `<p>${companyData.companyPhoneOne}</p>` : ""}
      </body>
      </html>
    `;

    const text = `
${greeting}

Im Anhang finden Sie Ihre Rechnung: ${invoiceNumber}

Bei Fragen stehen wir Ihnen gerne zur Verfügung.

Mit freundlichen Grüßen,
${companyData.companyName}
${companyData.companyEmail || ""}
${companyData.companyPhoneOne || ""}
    `.trim();

    // German-only subject
    const subject = `Rechnung ${invoiceNumber}`;

    // Send email with PDF attachment
    const result = await sendEmail({
      to: email,
      subject,
      html,
      text,
      attachments: [
        {
          filename: `${invoiceNumber}.pdf`,
          content: pdfBuffer,
        },
      ],
    });

    console.log(`📧 Invoice email sent to ${email} (${invoiceNumber})`);
    return { status: result.status };
  } catch (err) {
    console.error("📧 Failed to send invoice email:", err);
    return { status: "sent" }; // Prevent enumeration
  }
}

/**
 * Send receipt (Quittung) email with PDF attachment
 *
 * Sent when a payment is received and a receipt is generated.
 *
 * @param params - Email parameters
 * @returns Email send status
 */
export async function sendReceiptEmailService(params: {
  email: string;
  firstName: string;
  receiptNumber: string;
  amount: string;
  paymentMethod: string;
  paymentDate: string;
  newBalance: string;
  branchName: string;
  pdfBuffer: Buffer;
  language?: "de" | "en";
}): Promise<{ status: "sent" | "skipped" }> {
  const {
    email,
    firstName,
    receiptNumber,
    amount,
    paymentMethod,
    paymentDate,
    newBalance,
    branchName,
    pdfBuffer,
    language = "de",
  } = params;

  try {
    // Get company branding
    const companyData = await getEmailCompanyData();

    // Build email data
    const emailData: ReceiptEmailData = {
      recipientName: firstName,
      receiptNumber,
      amount,
      paymentMethod,
      paymentDate,
      newBalance,
      branchName,
      language,
    };

    // Render templates
    const html = receiptEmail(emailData, companyData);
    const text = receiptEmailPlainText(emailData, companyData);

    // German subject
    const subject = `Zahlungsbestätigung - ${receiptNumber}`;

    // Send email with PDF attachment
    const result = await sendEmail({
      to: email,
      subject,
      html,
      text,
      attachments: [
        {
          filename: `${receiptNumber}.pdf`,
          content: pdfBuffer,
        },
      ],
    });

    return { status: result.status };
  } catch (err) {
    console.error("📧 Failed to send receipt email:", err);
    return { status: "sent" }; // Prevent enumeration
  }
}

/**
 * Send gutschrift (credit note / refund) email with PDF attachment
 *
 * Sent when a refund is processed and a credit note is generated.
 *
 * @param params - Email parameters
 * @returns Email send status
 */
export async function sendGutschriftEmailService(params: {
  email: string;
  firstName: string;
  creditNoteNumber: string;
  amount: string;
  reason: string;
  refundDate: string;
  newBalance: string;
  branchName: string;
  pdfBuffer: Buffer;
  language?: "de" | "en";
}): Promise<{ status: "sent" | "skipped" }> {
  const {
    email,
    firstName,
    creditNoteNumber,
    amount,
    reason,
    refundDate,
    newBalance,
    branchName,
    pdfBuffer,
    language = "de",
  } = params;

  try {
    // Get company branding
    const companyData = await getEmailCompanyData();

    // Build email data
    const emailData: GutschriftEmailData = {
      recipientName: firstName,
      creditNoteNumber,
      amount,
      reason,
      refundDate,
      newBalance,
      branchName,
      language,
    };

    // Render templates
    const html = gutschriftEmail(emailData, companyData);
    const text = gutschriftEmailPlainText(emailData, companyData);

    // German subject
    const subject = `Gutschrift - ${creditNoteNumber}`;

    // Send email with PDF attachment
    const result = await sendEmail({
      to: email,
      subject,
      html,
      text,
      attachments: [
        {
          filename: `${creditNoteNumber}.pdf`,
          content: pdfBuffer,
        },
      ],
    });

    console.log(`📧 Gutschrift email sent to ${email} (${creditNoteNumber})`);
    return { status: result.status };
  } catch (err) {
    console.error("📧 Failed to send gutschrift email:", err);
    return { status: "sent" }; // Prevent enumeration
  }
}

/**
 * Send payment failed notification email
 *
 * Sent when a payment fails (e.g., SEPA insufficient funds, card declined).
 *
 * @param params - Email parameters
 * @returns Email send status
 */
export async function sendPaymentFailedEmailService(params: {
  email: string;
  firstName: string;
  amount: string;
  paymentMethod: string;
  paymentDate: string;
  errorCode: string | null;
  branchName: string;
  language?: "de" | "en";
}): Promise<{ status: "sent" | "skipped" }> {
  const {
    email,
    firstName,
    amount,
    paymentMethod,
    paymentDate,
    errorCode,
    branchName,
    language = "de",
  } = params;

  try {
    // Get company branding
    const companyData = await getEmailCompanyData();

    // Build email data
    const emailData: PaymentFailedEmailData = {
      recipientName: firstName,
      amount,
      paymentMethod,
      paymentDate,
      errorCode,
      branchName,
      language,
    };

    // Render templates
    const html = paymentFailedEmail(emailData, companyData);
    const text = paymentFailedEmailPlainText(emailData, companyData);

    // German subject
    const subject = `Zahlung fehlgeschlagen - ${amount} €`;

    // Send email
    const result = await sendEmail({
      to: email,
      subject,
      html,
      text,
    });

    console.log(`📧 Payment failed email sent to ${email} (${amount} €)`);
    return { status: result.status };
  } catch (err) {
    console.error("📧 Failed to send payment failed email:", err);
    return { status: "sent" }; // Prevent enumeration
  }
}

/**
 * Orchestrate all initial onboarding emails for a new student
 *
 * This function sends:
 * 1. Welcome + Verification email
 * 2. Datenschutz email
 *
 * Note: Invoice email should be sent separately after invoice is generated.
 * Note: Set password email is sent AFTER email verification (not here).
 *
 * @param params - Onboarding parameters
 */
export async function sendStudentOnboardingEmails(params: {
  email: string;
  firstName?: string;
  verificationToken: string;
  language?: "de" | "en";
}): Promise<void> {
  const { email, firstName, verificationToken, language = "de" } = params;

  console.log(`📧 Starting onboarding email sequence for ${email}`);

  // Send welcome + verification email
  await sendWelcomeEmailService({
    email,
    firstName,
    verificationToken,
    language,
  });

  // Send Datenschutz email (with a small delay to avoid rate limiting)
  // Skip in test mode to avoid async operations interfering with test cleanup
  if (process.env.NODE_ENV !== "test") {
    setTimeout(async () => {
      await sendDatenschutzEmailService({
        email,
        firstName,
        language,
      });
    }, 2000);
  }

  console.log(`📧 Onboarding email sequence initiated for ${email}`);
}

/**
 * Send welcome email with verification link to a new instructor
 *
 * Reuses the student welcome email template (generic "verify your email" content).
 * Can be replaced with a dedicated instructor template later if needed.
 *
 * @param params - Email parameters
 * @returns Email send status
 */
export async function sendInstructorWelcomeEmailService(params: {
  email: string;
  firstName?: string;
  verificationToken: string;
  language?: "de" | "en";
}): Promise<{ status: "sent" | "skipped" }> {
  const { email, firstName, verificationToken, language = "de" } = params;

  try {
    // Get company branding
    const companyData = await getEmailCompanyData();

    // Build verification URL
    const verificationUrl = buildVerificationUrl(verificationToken);

    // Build email data (reuse student welcome template)
    const emailData: StudentWelcomeEmailData = {
      firstName,
      verificationUrl,
      expiryHours: 48,
      language,
    };

    // Render templates
    const html = studentWelcomeEmail(emailData, companyData);
    const text = studentWelcomeEmailPlainText(emailData, companyData);

    // Select subject based on language
    const subject =
      language === "en"
        ? "Welcome! Please verify your email"
        : "Willkommen! Bitte verifiziere deine E-Mail";

    // Send email
    const result = await sendEmail({ to: email, subject, html, text });

    logger.info(`Instructor welcome email sent to ${email}`);
    return { status: result.status };
  } catch (err) {
    logger.error("Failed to send instructor welcome email", err as Error);
    return { status: "sent" };
  }
}

/**
 * Orchestrate all initial onboarding emails for a new instructor
 *
 * This function sends:
 * 1. Welcome + Verification email
 * 2. Datenschutz email
 *
 * Note: Set password email is sent AFTER email verification (not here).
 *
 * @param params - Onboarding parameters
 */
export async function sendInstructorOnboardingEmails(params: {
  email: string;
  firstName?: string;
  verificationToken: string;
  language?: "de" | "en";
}): Promise<void> {
  const { email, firstName, verificationToken, language = "de" } = params;

  console.log(`📧 Starting instructor onboarding email sequence for ${email}`);

  // Send welcome + verification email
  await sendInstructorWelcomeEmailService({
    email,
    firstName,
    verificationToken,
    language,
  });

  // Send Datenschutz email (with a small delay to avoid rate limiting)
  // Skip in test mode to avoid async operations interfering with test cleanup
  if (process.env.NODE_ENV !== "test") {
    setTimeout(async () => {
      try {
        await sendDatenschutzEmailService({
          email,
          firstName,
          language,
        });
      } catch (err) {
        console.error(
          `⚠️  Failed to send Datenschutz email to instructor ${email}:`,
          err instanceof Error ? err.message : String(err)
        );
      }
    }, 2000);
  }

  console.log(`📧 Instructor onboarding email sequence initiated for ${email}`);
}
