import { Resend } from "resend";
import { env } from "../../config/env.js";
import prisma from "../../prismaClient.js";
import { getStandaloneRecipientEmail } from "../../utils/email-utils.js";
import { logger } from "../../utils/logger.js";
import {
  standaloneInvoiceEmail,
  standaloneInvoiceEmailPlainText,
  type StandaloneInvoiceEmailData,
  standalonePaymentConfirmationEmail,
  standalonePaymentConfirmationEmailPlainText,
  type StandalonePaymentConfirmationEmailData,
} from "../../templates/email/standalone/index.js";
import { getEmailCompanyData } from "../../templates/email/index.js";
import { getStandaloneInvoicePDFService } from "../db/standalone/standaloneInvoicePDFService.js";

/**
 * Standalone Invoice Email Service
 * Handles sending standalone invoices via Resend
 */

// Initialize Resend client
const resend = new Resend(env.RESEND_API_KEY);

interface SendStandaloneInvoiceEmailOptions {
  invoiceId: string;
  recipientEmail: string;
  businessId: string;
  language?: "de" | "en";
  paymentUrl?: string;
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
 * Send standalone invoice email to customer
 */
export async function sendStandaloneInvoiceEmail(
  options: SendStandaloneInvoiceEmailOptions
): Promise<EmailResult> {
  const { invoiceId, recipientEmail, businessId, language = "de", paymentUrl } = options;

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
    const invoice = await prisma.standaloneInvoice.findFirst({
      where: {
        id: invoiceId,
        business_id: businessId,
        deleted_at: null,
      },
      include: {
        customer: true,
        business: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            website: true,
            address: true,
            city: true,
            postcode: true,
            country: true,
          },
        },
      },
    });

    if (!invoice) {
      return { success: false, error: "Invoice not found" };
    }

    // CRITICAL: Use the sender name from the invoice, NOT the business table
    // The invoice stores the actual sender information at time of creation
    const businessName = invoice.sender_name || invoice.business?.name || "Firma";
    const invoiceNumber =
      invoice.invoice_number_formatted ||
      `${invoice.invoice_prefix}-${invoice.invoice_year}-${String(invoice.invoice_sequence).padStart(5, "0")}`;

    // Build invoice type label
    const invoiceTypeLabels: Record<string, string> = {
      INVOICE: "Rechnung",
      CREDIT_NOTE: "Gutschrift",
      QUOTE: "Angebot",
      RECEIPT: "Quittung",
    };
    const invoiceTypeLabel = invoiceTypeLabels[invoice.invoice_type] || "Rechnung";

    // Build email data
    const emailData: StandaloneInvoiceEmailData = {
      recipientName: invoice.customer?.name || "Kunde",
      invoiceNumber,
      totalAmount: invoice.total_amount.toFixed(2).replace(".", ","),
      dueDate: invoice.due_date ? new Date(invoice.due_date).toLocaleDateString("de-DE") : "",
      businessName,
      invoiceTypeLabel,
      language,
      paymentUrl,
    };

    // Get full company data for email footer (includes social media, app links, etc.)
    const companyData = await getEmailCompanyData();

    // CRITICAL: Override company name with the business name from the invoice
    // The invoice's business is what the user selected when creating the invoice
    // This must always be used in the email, not the global company settings
    const company = {
      ...companyData,
      companyName: businessName,
    };

    // Build email subject
    const subject = `${invoiceTypeLabel} ${invoiceNumber} - ${businessName}`;

    // Build email content
    const html = standaloneInvoiceEmail(emailData, company);
    const text = standaloneInvoiceEmailPlainText(emailData, company);

    // Generate PDF
    const pdfBuffer = await getStandaloneInvoicePDFService(invoiceId);

    // Apply development email override if configured
    const {
      email: finalRecipient,
      overridden,
      originalEmail,
    } = await getStandaloneRecipientEmail(recipientEmail, businessId);
    const finalSubject = overridden ? `[→ ${originalEmail}] ${subject}` : subject;

    logger.info("Sending standalone invoice email", { recipient: finalRecipient });

    // Send email via Resend
    const { data, error } = await resend.emails.send({
      from: env.RESEND_FROM_EMAIL,
      to: finalRecipient,
      subject: finalSubject,
      html,
      text,
      attachments: [
        {
          content: pdfBuffer,
          filename: `${invoiceNumber}.pdf`,
        },
      ],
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

    logger.info("Standalone invoice email sent successfully", { messageId: data?.id });

    return { success: true, messageId: data?.id };
  } catch (error: any) {
    logger.error("Failed to send standalone invoice email", { error: error.message });

    return {
      success: false,
      error: error.message || "Failed to send email",
    };
  }
}

/**
 * Send payment confirmation email to customer after successful payment
 */
export async function sendPaymentConfirmationEmail(options: {
  invoiceId: string;
  businessId: string;
  amountPaid: number;
  paymentMethod: string;
  language?: "de" | "en";
}): Promise<EmailResult> {
  const { invoiceId, businessId, amountPaid, paymentMethod, language = "de" } = options;

  if (!isConfigured()) {
    logger.warn("Resend not configured. Payment confirmation email not sent.");
    return { success: false, error: "Resend not configured" };
  }

  try {
    const invoice = await prisma.standaloneInvoice.findFirst({
      where: { id: invoiceId, business_id: businessId, deleted_at: null },
      include: {
        customer: true,
        business: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            address: true,
            city: true,
            postcode: true,
            country: true,
          },
        },
      },
    });

    if (!invoice) {
      return { success: false, error: "Invoice not found" };
    }

    const recipientEmail = invoice.customer?.email;
    if (!recipientEmail) {
      return { success: false, error: "Customer has no email address" };
    }

    const businessName = invoice.sender_name || invoice.business?.name || "Firma";
    const invoiceNumber =
      invoice.invoice_number_formatted ||
      `${invoice.invoice_prefix}-${invoice.invoice_year}-${String(invoice.invoice_sequence).padStart(5, "0")}`;

    const paymentMethodLabels: Record<string, Record<string, string>> = {
      de: {
        stripe: "Kreditkarte (Stripe)",
        bank_transfer: "Banküberweisung",
        cash: "Barzahlung",
        paypal: "PayPal",
      },
      en: {
        stripe: "Credit Card (Stripe)",
        bank_transfer: "Bank Transfer",
        cash: "Cash",
        paypal: "PayPal",
      },
    };
    const methodLabel = paymentMethodLabels[language]?.[paymentMethod] || paymentMethod;

    const emailData: StandalonePaymentConfirmationEmailData = {
      recipientName: invoice.customer?.name || "Kunde",
      invoiceNumber,
      amountPaid: amountPaid.toFixed(2).replace(".", ","),
      paymentDate: new Date().toLocaleDateString("de-DE"),
      paymentMethod: methodLabel,
      businessName,
      language,
    };

    const companyData = await getEmailCompanyData();
    const company = { ...companyData, companyName: businessName };

    const subject =
      language === "de"
        ? `Zahlungsbestätigung - ${invoiceNumber}`
        : `Payment Confirmation - ${invoiceNumber}`;

    const html = standalonePaymentConfirmationEmail(emailData, company);
    const text = standalonePaymentConfirmationEmailPlainText(emailData, company);

    // Re-generate the PDF so it shows the updated PAID status
    const pdfBuffer = await getStandaloneInvoicePDFService(invoiceId);

    const {
      email: finalRecipient,
      overridden,
      originalEmail,
    } = await getStandaloneRecipientEmail(recipientEmail, businessId);
    const finalSubject = overridden ? `[→ ${originalEmail}] ${subject}` : subject;

    logger.info("Sending payment confirmation email", { recipient: finalRecipient, invoiceId });

    const { data, error } = await resend.emails.send({
      from: env.RESEND_FROM_EMAIL,
      to: finalRecipient,
      subject: finalSubject,
      html,
      text,
      attachments: [
        {
          content: pdfBuffer,
          filename: `${invoiceNumber}.pdf`,
        },
      ],
    });

    if (error) {
      logger.error("Resend error (payment confirmation)", {
        name: error.name,
        message: error.message,
      });
      return { success: false, error: error.message || "Failed to send email" };
    }

    logger.info("Payment confirmation email sent successfully", { messageId: data?.id });
    return { success: true, messageId: data?.id };
  } catch (error: any) {
    logger.error("Failed to send payment confirmation email", { error: error.message });
    return { success: false, error: error.message || "Failed to send email" };
  }
}

export { isConfigured, type EmailResult };
