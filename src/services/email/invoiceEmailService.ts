import { Resend } from "resend";
import { env } from "../../config/env.js";
import prisma from "../../prismaClient.js";
import { getFahrschuleRecipientEmail } from "../../utils/email-utils.js";
import { logger } from "../../utils/logger.js";
import {
  invoiceEmail,
  invoiceEmailPlainText,
  paymentReminderEmail,
  paymentReminderEmailPlainText,
  consolidatedPaymentReminderEmail,
  consolidatedPaymentReminderEmailPlainText,
  creditNoteEmail,
  creditNoteEmailPlainText,
  invoiceVoidEmail,
  invoiceVoidEmailPlainText,
  getEmailCompanyData,
  type ConsolidatedReminderEmailData,
} from "../../templates/email/index.js";

/**
 * Invoice Email Service
 * Handles sending invoices, reminders, and notifications via Resend
 */

// Initialize Resend client
const resend = new Resend(env.RESEND_API_KEY);

interface InvoiceEmailOptions {
  invoiceId: string;
  recipientEmail?: string;
  attachPdf?: boolean;
  pdfBuffer?: Buffer;
  subject?: string;
  templateType?: "invoice" | "reminder" | "credit_note" | "void_notification";
  reminderLevel?: 1 | 2 | 3 | 4;
}

interface EmailResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

/**
 * Check if Resend is properly configured
 */
function isConfigured(): boolean {
  return !!(env.RESEND_API_KEY && env.RESEND_FROM_EMAIL);
}

/**
 * Send invoice email to customer
 */
async function sendInvoiceEmail(options: InvoiceEmailOptions): Promise<EmailResult> {
  const {
    invoiceId,
    recipientEmail,
    attachPdf = true,
    pdfBuffer,
    templateType = "invoice",
    reminderLevel = 1,
  } = options;

  // Check configuration
  if (!isConfigured()) {
    logger.warn("Resend not configured. Invoice email not sent.");
    if (process.env.NODE_ENV === "development") {
      logger.debug("Development Mode - Invoice email would be sent", { invoiceId });
    }
    return { success: false, error: "Resend not configured" };
  }

  try {
    // Fetch invoice with all related data
    const invoice = await prisma.trainingInvoice.findUnique({
      where: { id: invoiceId },
      include: {
        student: {
          include: {
            branch: true,
          },
        },
        benefactor: true,
        invoice_line_items: true,
      },
    });

    if (!invoice) {
      return { success: false, error: "Invoice not found" };
    }

    // Determine recipient
    const toEmail =
      recipientEmail ||
      (invoice.benefactor_id ? invoice.benefactor?.email : invoice.student?.email);

    if (!toEmail) {
      return { success: false, error: "No recipient email found" };
    }

    const branchName = invoice.student?.branch?.name || "Fahrschule";
    const invoiceNumber = invoice.invoice_number_formatted || `RE-${invoice.invoice_number}`;

    // Build email subject based on template type
    const subjects: Record<string, string> = {
      invoice: `Rechnung ${invoiceNumber} - ${branchName}`,
      reminder: `Zahlungserinnerung: Rechnung ${invoiceNumber} - ${branchName}`,
      credit_note: `Gutschrift ${invoiceNumber} - ${branchName}`,
      void_notification: `Stornierung: Rechnung ${invoiceNumber} - ${branchName}`,
    };

    const subject = options.subject || subjects[templateType];

    // Build email content based on type (now async)
    const content = await buildEmailContent({
      invoice,
      templateType,
      branchName,
      invoiceNumber,
      reminderLevel,
    });

    // Apply email override (ENV or DB-level CompanySettings)
    const {
      email: finalRecipient,
      overridden,
      originalEmail,
    } = await getFahrschuleRecipientEmail(toEmail);
    const finalSubject = overridden ? `[→ ${originalEmail}] ${subject}` : subject;

    logger.info(`Sending ${templateType} email`, { recipient: finalRecipient });

    // Prepare attachments if PDF provided
    const attachments =
      attachPdf && pdfBuffer
        ? [
            {
              content: pdfBuffer,
              filename: `${invoiceNumber}.pdf`,
            },
          ]
        : undefined;

    // Send email via Resend
    const { data, error } = await resend.emails.send({
      from: env.RESEND_FROM_EMAIL,
      to: finalRecipient,
      subject: finalSubject,
      html: content.html,
      text: content.text,
      attachments,
    });

    if (error) {
      logger.error("Resend error", {
        name: error.name,
        message: error.message,
      });
      return {
        success: false,
        error: error.message || "Failed to send email",
      };
    }

    // Update invoice sent_at timestamp if this is the first send
    if (templateType === "invoice" && !invoice.sent_at) {
      await prisma.trainingInvoice.update({
        where: { id: invoiceId },
        data: { sent_at: new Date() },
      });
    }

    return { success: true, messageId: data?.id };
  } catch (error: any) {
    logger.error("Failed to send invoice email", { error: error.message });

    return {
      success: false,
      error: error.message || "Failed to send email",
    };
  }
}

/**
 * Send payment reminder email
 */
async function sendPaymentReminderEmail(
  invoiceId: string,
  reminderType: "FIRST_REMINDER" | "SECOND_REMINDER" | "THIRD_REMINDER" | "FINAL_NOTICE"
): Promise<EmailResult> {
  const reminderSubjects: Record<string, string> = {
    FIRST_REMINDER: "Freundliche Zahlungserinnerung",
    SECOND_REMINDER: "2. Zahlungserinnerung - Rechnung überfällig",
    THIRD_REMINDER: "3. Zahlungserinnerung - Dringend",
    FINAL_NOTICE: "Letzte Mahnung - Rechnung stark überfällig",
  };

  // Map reminder type to level (1-4)
  const reminderLevels: Record<string, 1 | 2 | 3 | 4> = {
    FIRST_REMINDER: 1,
    SECOND_REMINDER: 2,
    THIRD_REMINDER: 3,
    FINAL_NOTICE: 4,
  };

  return sendInvoiceEmail({
    invoiceId,
    templateType: "reminder",
    subject: reminderSubjects[reminderType],
    reminderLevel: reminderLevels[reminderType],
  });
}

/**
 * Send consolidated payment reminder email
 * Groups all overdue invoices for a recipient into ONE email
 */
async function sendConsolidatedReminderEmail(
  data: ConsolidatedReminderEmailData,
  recipientEmail: string
): Promise<EmailResult> {
  // Check configuration
  if (!isConfigured()) {
    logger.warn("Resend not configured. Consolidated reminder email not sent.");
    if (process.env.NODE_ENV === "development") {
      logger.debug("Development Mode - Consolidated reminder would be sent", { recipientEmail });
    }
    return { success: false, error: "Resend not configured" };
  }

  try {
    // Get company data for email template
    const company = await getEmailCompanyData();

    // Build subject based on reminder level and invoice count
    const reminderSubjects: Record<number, string> = {
      1: "Zahlungserinnerung",
      2: "2. Zahlungserinnerung - Rechnungen überfällig",
      3: "3. Zahlungserinnerung - Dringend",
      4: "Letzte Mahnung - Rechnungen stark überfällig",
    };

    const subject = `${reminderSubjects[data.reminderLevel]} - ${data.invoiceCount} ${data.invoiceCount === 1 ? "Rechnung" : "Rechnungen"} offen`;

    // Build email content
    const html = consolidatedPaymentReminderEmail(data, company);
    const text = consolidatedPaymentReminderEmailPlainText(data, company);

    // Apply email override (ENV or DB-level CompanySettings)
    const {
      email: finalRecipient,
      overridden,
      originalEmail: origEmail,
    } = await getFahrschuleRecipientEmail(recipientEmail);
    const finalSubject = overridden ? `[→ ${origEmail}] ${subject}` : subject;

    logger.info("Sending consolidated reminder email", {
      reminderLevel: data.reminderLevel,
      invoiceCount: data.invoiceCount,
      recipient: finalRecipient,
    });

    // Send email via Resend
    const { data: responseData, error } = await resend.emails.send({
      from: env.RESEND_FROM_EMAIL,
      to: finalRecipient,
      subject: finalSubject,
      html,
      text,
    });

    if (error) {
      logger.error("Resend error", {
        name: error.name,
        message: error.message,
      });
      return {
        success: false,
        error: error.message || "Failed to send email",
      };
    }

    logger.info("Consolidated reminder email sent successfully", {
      messageId: responseData?.id,
    });

    return { success: true, messageId: responseData?.id };
  } catch (error: any) {
    logger.error("Failed to send consolidated reminder email", { error: error.message });

    return {
      success: false,
      error: error.message || "Failed to send email",
    };
  }
}

/**
 * Send credit note notification
 */
async function sendCreditNoteEmail(invoiceId: string): Promise<EmailResult> {
  return sendInvoiceEmail({
    invoiceId,
    templateType: "credit_note",
  });
}

/**
 * Send void notification email
 */
async function sendVoidNotificationEmail(invoiceId: string): Promise<EmailResult> {
  return sendInvoiceEmail({
    invoiceId,
    templateType: "void_notification",
    attachPdf: false,
  });
}

/**
 * Build email content based on template type using proper email templates
 */
async function buildEmailContent(params: {
  invoice: any;
  templateType: string;
  branchName: string;
  invoiceNumber: string;
  reminderLevel?: 1 | 2 | 3 | 4;
}): Promise<{ html: string; text: string }> {
  const { invoice, templateType, branchName, invoiceNumber, reminderLevel = 1 } = params;

  // Get company data for email template
  const company = await getEmailCompanyData();

  const studentName =
    `${invoice.student?.first_name || ""} ${invoice.student?.last_name || ""}`.trim() || "Kunde";
  const totalAmount = `${invoice.total_amount?.toFixed(2) || "0.00"} €`;
  const balanceDue = `${invoice.balance_due?.toFixed(2) || "0.00"} €`;
  const dueDate = invoice.due_date ? new Date(invoice.due_date).toLocaleDateString("de-DE") : "";

  switch (templateType) {
    case "invoice":
      return {
        html: invoiceEmail(
          {
            recipientName: studentName,
            invoiceNumber,
            totalAmount,
            dueDate,
            branchName,
          },
          company
        ),
        text: invoiceEmailPlainText(
          {
            recipientName: studentName,
            invoiceNumber,
            totalAmount,
            dueDate,
            branchName,
          },
          company
        ),
      };

    case "reminder":
      return {
        html: paymentReminderEmail(
          {
            recipientName: studentName,
            invoiceNumber,
            balanceDue,
            dueDate,
            reminderLevel,
            branchName,
          },
          company
        ),
        text: paymentReminderEmailPlainText(
          {
            recipientName: studentName,
            invoiceNumber,
            balanceDue,
            dueDate,
            reminderLevel,
            branchName,
          },
          company
        ),
      };

    case "credit_note":
      return {
        html: creditNoteEmail(
          {
            recipientName: studentName,
            creditNoteNumber: invoiceNumber,
            creditAmount: totalAmount,
            branchName,
          },
          company
        ),
        text: creditNoteEmailPlainText(
          {
            recipientName: studentName,
            creditNoteNumber: invoiceNumber,
            creditAmount: totalAmount,
            branchName,
          },
          company
        ),
      };

    case "void_notification":
      return {
        html: invoiceVoidEmail(
          {
            recipientName: studentName,
            invoiceNumber,
            voidReason: invoice.void_reason,
            branchName,
          },
          company
        ),
        text: invoiceVoidEmailPlainText(
          {
            recipientName: studentName,
            invoiceNumber,
            voidReason: invoice.void_reason,
            branchName,
          },
          company
        ),
      };

    default:
      // Fallback to invoice template
      return {
        html: invoiceEmail(
          {
            recipientName: studentName,
            invoiceNumber,
            totalAmount,
            dueDate,
            branchName,
          },
          company
        ),
        text: invoiceEmailPlainText(
          {
            recipientName: studentName,
            invoiceNumber,
            totalAmount,
            dueDate,
            branchName,
          },
          company
        ),
      };
  }
}

export {
  sendInvoiceEmail,
  sendPaymentReminderEmail,
  sendConsolidatedReminderEmail,
  sendCreditNoteEmail,
  sendVoidNotificationEmail,
  isConfigured,
  type InvoiceEmailOptions,
  type EmailResult,
};
