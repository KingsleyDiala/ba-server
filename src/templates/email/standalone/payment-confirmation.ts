/**
 * Standalone Payment Confirmation Email Template
 * Sent to the customer after a successful payment for a standalone invoice.
 */

import { buildEmailTemplate } from "../base-template.js";
import type { EmailCompanyData } from "../types.js";

/**
 * Payment confirmation email data
 */
export interface StandalonePaymentConfirmationEmailData {
  /** Recipient's name (customer name) */
  recipientName: string;
  /** Invoice number (formatted) */
  invoiceNumber: string;
  /** Amount paid (formatted, e.g., "1.250,00") */
  amountPaid: string;
  /** Payment date (formatted, e.g., "07.03.2026") */
  paymentDate: string;
  /** Payment method (e.g., "Stripe", "Bank Transfer") */
  paymentMethod: string;
  /** Business name */
  businessName: string;
  /** Language for localized content */
  language?: "de" | "en";
}

const translations = {
  de: {
    title: "Zahlungsbestätigung",
    heading: "Zahlung erhalten",
    greeting: (name: string) => `Guten Tag ${name},`,
    description: (invoiceNumber: string) =>
      `vielen Dank f\u00fcr Ihre Zahlung! Wir best\u00e4tigen hiermit den Eingang Ihrer Zahlung f\u00fcr die Rechnung <strong>${invoiceNumber}</strong>.`,
    amountLabel: "Bezahlter Betrag:",
    paymentDateLabel: "Zahlungsdatum:",
    paymentMethodLabel: "Zahlungsart:",
    invoiceLabel: "Rechnungsnummer:",
    statusLabel: "Status:",
    statusPaid: "Bezahlt",
    attachmentNote: "Im Anhang finden Sie Ihre aktualisierte Rechnung als PDF-Dokument.",
    questionsNote: "Bei Fragen zu dieser Zahlung stehen wir Ihnen gerne zur Verf\u00fcgung.",
    closing: "Mit freundlichen Gr\u00fc\u00dfen",
    footerNote: "Dies ist eine automatische Zahlungsbest\u00e4tigung.",
  },
  en: {
    title: "Payment Confirmation",
    heading: "Payment Received",
    greeting: (name: string) => `Dear ${name},`,
    description: (invoiceNumber: string) =>
      `thank you for your payment! We hereby confirm receipt of your payment for invoice <strong>${invoiceNumber}</strong>.`,
    amountLabel: "Amount Paid:",
    paymentDateLabel: "Payment Date:",
    paymentMethodLabel: "Payment Method:",
    invoiceLabel: "Invoice Number:",
    statusLabel: "Status:",
    statusPaid: "Paid",
    attachmentNote: "Please find your updated invoice attached as a PDF document.",
    questionsNote:
      "If you have any questions about this payment, please don't hesitate to contact us.",
    closing: "Kind regards",
    footerNote: "This is an automated payment confirmation.",
  },
};

/**
 * Build HTML payment confirmation email
 */
export function standalonePaymentConfirmationEmail(
  data: StandalonePaymentConfirmationEmailData,
  company: EmailCompanyData
): string {
  const {
    recipientName,
    invoiceNumber,
    amountPaid,
    paymentDate,
    paymentMethod,
    businessName,
    language = "de",
  } = data;
  const t = translations[language];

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
    <!-- Payment Details Box -->
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0">
          <tr>
            <td style="border-radius: 12px; font-family: 'PT Sans', Arial, sans-serif; padding: 24px 30px;" bgcolor="#f0fdf4">
              <!-- Status Badge -->
              <table width="100%" border="0" cellspacing="0" cellpadding="0" style="padding-bottom: 16px;">
                <tr>
                  <td align="center">
                    <span style="display: inline-block; background-color: #16a34a; color: #ffffff; font-size: 13px; font-weight: bold; padding: 6px 20px; border-radius: 20px; letter-spacing: 0.5px;">
                      ${t.statusPaid}
                    </span>
                  </td>
                </tr>
              </table>
              <!-- Amount -->
              <table width="100%" border="0" cellspacing="0" cellpadding="0" style="padding-bottom: 12px;">
                <tr>
                  <td style="font-size: 14px; color: #6e6e6e; padding-bottom: 4px;">${t.amountLabel}</td>
                </tr>
                <tr>
                  <td style="font-size: 28px; font-weight: bold; color: #16a34a;">${amountPaid} \u20ac</td>
                </tr>
              </table>
              <!-- Details Grid -->
              <table width="100%" border="0" cellspacing="0" cellpadding="0" style="border-top: 1px solid #dcfce7; padding-top: 12px;">
                <tr>
                  <td style="font-size: 13px; color: #6e6e6e; padding: 6px 0;">${t.invoiceLabel}</td>
                  <td align="right" style="font-size: 14px; color: #282828; font-weight: 600; padding: 6px 0;">${invoiceNumber}</td>
                </tr>
                <tr>
                  <td style="font-size: 13px; color: #6e6e6e; padding: 6px 0;">${t.paymentDateLabel}</td>
                  <td align="right" style="font-size: 14px; color: #282828; font-weight: 600; padding: 6px 0;">${paymentDate}</td>
                </tr>
                <tr>
                  <td style="font-size: 13px; color: #6e6e6e; padding: 6px 0;">${t.paymentMethodLabel}</td>
                  <td align="right" style="font-size: 14px; color: #282828; font-weight: 600; padding: 6px 0;">${paymentMethod}</td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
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
      title: `${t.title} - ${invoiceNumber}`,
      heading: t.heading,
      headerImage: "https://cdn-icons-png.flaticon.com/512/4436/4436481.png",
      headerImageAlt: t.heading,
      content,
      footerNote: t.footerNote,
      language,
    },
    company
  );
}

/**
 * Get plain text version of the payment confirmation email
 */
export function standalonePaymentConfirmationEmailPlainText(
  data: StandalonePaymentConfirmationEmailData,
  company: EmailCompanyData
): string {
  const {
    recipientName,
    invoiceNumber,
    amountPaid,
    paymentDate,
    paymentMethod,
    businessName,
    language = "de",
  } = data;
  const t = translations[language];

  return `
${company.companyName}

${t.title} - ${invoiceNumber}
${"=".repeat(`${t.title} - ${invoiceNumber}`.length)}

${t.greeting(recipientName)}

${language === "de" ? `vielen Dank f\u00fcr Ihre Zahlung! Wir best\u00e4tigen hiermit den Eingang Ihrer Zahlung f\u00fcr die Rechnung ${invoiceNumber}.` : `thank you for your payment! We hereby confirm receipt of your payment for invoice ${invoiceNumber}.`}

${t.amountLabel} ${amountPaid} \u20ac
${t.invoiceLabel} ${invoiceNumber}
${t.paymentDateLabel} ${paymentDate}
${t.paymentMethodLabel} ${paymentMethod}
${t.statusLabel} ${t.statusPaid}

${t.attachmentNote}

${t.questionsNote}

${t.closing}
${businessName}

---
${company.companyAddress || ""}
`.trim();
}
