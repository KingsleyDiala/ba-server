/**
 * Standalone Invoice Email Template
 * Sent when a standalone invoice is sent to a customer.
 */

import { buildEmailTemplate } from "../base-template.js";
import type { EmailCompanyData } from "../types.js";

/**
 * Standalone invoice email data
 */
export interface StandaloneInvoiceEmailData {
  /** Recipient's name (customer name) */
  recipientName: string;
  /** Invoice number (formatted) */
  invoiceNumber: string;
  /** Total amount in euros (formatted, e.g., "1.250,00") */
  totalAmount: string;
  /** Due date (formatted, e.g., "15.02.2026") */
  dueDate: string;
  /** Business name */
  businessName: string;
  /** Invoice type label (Rechnung, Proforma-Rechnung, Gutschrift) */
  invoiceTypeLabel?: string;
  /** Optional payment link URL */
  paymentUrl?: string;
  /** Language for localized content */
  language?: "de" | "en";
}

/**
 * German strings for standalone invoice email
 */
const translations = {
  de: {
    title: "Rechnung",
    heading: "Rechnung",
    greeting: (name: string) => `Guten Tag ${name},`,
    description: (invoiceNumber: string) =>
      `anbei erhalten Sie Ihre Rechnung <strong>${invoiceNumber}</strong> über folgenden Betrag:`,
    amountLabel: "Rechnungsbetrag:",
    dueDateLabel: "Fälligkeitsdatum:",
    paymentInstruction: (invoiceNumber: string) =>
      `Bitte überweisen Sie den Betrag unter Angabe der Rechnungsnummer <strong>${invoiceNumber}</strong> auf das in der Rechnung angegebene Konto.`,
    payNowButton: "Jetzt bezahlen",
    attachmentNote: "Die Rechnung finden Sie im Anhang dieser E-Mail als PDF-Dokument.",
    questionsNote: "Bei Fragen zu dieser Rechnung stehen wir Ihnen gerne zur Verfügung.",
    closing: "Mit freundlichen Grüßen",
    footerNote: "Diese E-Mail wurde automatisch generiert.",
  },
  en: {
    title: "Invoice",
    heading: "Invoice",
    greeting: (name: string) => `Dear ${name},`,
    description: (invoiceNumber: string) =>
      `please find attached your invoice <strong>${invoiceNumber}</strong> for the following amount:`,
    amountLabel: "Invoice Amount:",
    dueDateLabel: "Due Date:",
    paymentInstruction: (invoiceNumber: string) =>
      `Please transfer the amount to the bank account specified in the invoice, referencing invoice number <strong>${invoiceNumber}</strong>.`,
    payNowButton: "Pay Now",
    attachmentNote: "The invoice is attached to this email as a PDF document.",
    questionsNote:
      "If you have any questions about this invoice, please don't hesitate to contact us.",
    closing: "Best regards",
    footerNote: "This email was automatically generated.",
  },
};

/**
 * Generate the standalone invoice email HTML
 */
export function standaloneInvoiceEmail(
  data: StandaloneInvoiceEmailData,
  company: EmailCompanyData
): string {
  const {
    recipientName,
    invoiceNumber,
    totalAmount,
    dueDate,
    businessName,
    invoiceTypeLabel,
    paymentUrl,
    language = "de",
  } = data;
  const t = translations[language];
  const title = invoiceTypeLabel || t.title;

  const securePaymentNote =
    language === "de" ? "Sichere Zahlung \u00fcber Stripe" : "Secure payment via Stripe";

  const paymentButton = paymentUrl
    ? `
    <!-- Pay Now Button -->
    <tr>
      <td style="padding-bottom: 30px; padding-top: 5px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0">
          <tr>
            <td align="center" style="border-radius: 12px; padding: 18px 30px;" bgcolor="#25a0d5">
              <a href="${paymentUrl}" target="_blank" style="display: block; text-decoration: none; color: #ffffff; font-family: 'PT Sans', Arial, sans-serif; font-size: 18px; font-weight: bold; letter-spacing: 0.3px;">
                ${t.payNowButton}
              </a>
            </td>
          </tr>
        </table>
        <table width="100%" border="0" cellspacing="0" cellpadding="0">
          <tr>
            <td align="center" style="padding-top: 10px;">
              <span style="font-size: 12px; color: #999999; font-family: 'PT Sans', Arial, sans-serif;">${securePaymentNote}</span>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  `
    : "";

  const content = `
    <!-- Greeting -->
    <tr>
      <td class="text-16 lh-26 a-center pb-15" style="font-size: 16px; color: #282828; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; padding-bottom: 15px;">
        ${t.greeting(recipientName)}
      </td>
    </tr>
    <!-- Description -->
    <tr>
      <td class="text-16 lh-26 a-center pb-25" style="font-size: 16px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; padding-bottom: 25px;">
        ${t.description(invoiceNumber)}
      </td>
    </tr>
    <!-- Invoice Amount Box -->
    <tr>
      <td class="pb-15" style="padding-bottom: 15px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0">
          <tr>
            <td class="py-20 px-50 mpx-15" style="border-radius: 10px; border: 1px dashed #b4b4d4; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; text-align: center; padding-top: 20px; padding-bottom: 20px; padding-left: 50px; padding-right: 50px;" bgcolor="#f0f7ff">
              <span style="font-size: 14px; color: #6e6e6e;">${t.amountLabel}</span>
              <strong style="color: #0a3172; font-size: 24px; margin-left: 10px;">${totalAmount} €</strong>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <!-- Due Date Box -->
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0">
          <tr>
            <td class="py-15 px-50 mpx-15" style="border-radius: 10px; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; text-align: center; padding-top: 15px; padding-bottom: 15px; padding-left: 50px; padding-right: 50px;" bgcolor="#f5f5f5">
              <span style="font-size: 14px; color: #6e6e6e;">${t.dueDateLabel}</span>
              <strong style="color: #282828; font-size: 16px; margin-left: 10px;">${dueDate}</strong>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    ${paymentButton}
    <!-- Payment Instruction -->
    <tr>
      <td class="text-14 lh-22 a-center pb-20" style="font-size: 14px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 22px; text-align: center; padding-bottom: 20px;">
        ${t.paymentInstruction(invoiceNumber)}
      </td>
    </tr>
    <!-- Attachment Note -->
    <tr>
      <td class="text-14 lh-22 a-center pb-20" style="font-size: 14px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 22px; text-align: center; padding-bottom: 20px;">
        ${t.attachmentNote}
      </td>
    </tr>
    <!-- Questions Note -->
    <tr>
      <td class="text-14 lh-22 a-center pb-20" style="font-size: 14px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 22px; text-align: center; padding-bottom: 20px;">
        ${t.questionsNote}
      </td>
    </tr>
    <!-- Closing -->
    <tr>
      <td class="text-16 lh-26 a-center" style="font-size: 16px; color: #282828; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center;">
        ${t.closing}<br /><strong>${businessName}</strong>
      </td>
    </tr>
  `;

  return buildEmailTemplate(
    {
      title: `${title} ${invoiceNumber}`,
      heading: `${title} ${invoiceNumber}`,
      headerImage: "https://cdn-icons-png.flaticon.com/512/4341/4341922.png",
      headerImageAlt: title,
      content,
      footerNote: t.footerNote,
      language,
    },
    company
  );
}

/**
 * Get plain text version of the standalone invoice email
 */
export function standaloneInvoiceEmailPlainText(
  data: StandaloneInvoiceEmailData,
  company: EmailCompanyData
): string {
  const {
    recipientName,
    invoiceNumber,
    totalAmount,
    dueDate,
    businessName,
    invoiceTypeLabel,
    paymentUrl,
    language = "de",
  } = data;
  const t = translations[language];
  const title = invoiceTypeLabel || t.title;

  return `
${company.companyName}

${title} ${invoiceNumber}
${"=".repeat(`${title} ${invoiceNumber}`.length)}

${t.greeting(recipientName)}

${language === "de" ? `anbei erhalten Sie Ihre Rechnung ${invoiceNumber} über folgenden Betrag:` : `please find attached your invoice ${invoiceNumber} for the following amount:`}

${t.amountLabel} ${totalAmount} €
${t.dueDateLabel} ${dueDate}

${paymentUrl ? `${t.payNowButton}: ${paymentUrl}\n` : ""}${language === "de" ? `Bitte überweisen Sie den Betrag unter Angabe der Rechnungsnummer ${invoiceNumber} auf das in der Rechnung angegebene Konto.` : `Please transfer the amount to the bank account specified in the invoice, referencing invoice number ${invoiceNumber}.`}

${t.attachmentNote}

${t.questionsNote}

${t.closing}
${businessName}

---
${company.companyAddress || ""}
${company.companyEmail || ""}
${company.companyWebsite || ""}
  `.trim();
}

export default standaloneInvoiceEmail;
