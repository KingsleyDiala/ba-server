/**
 * Invoice Email Template
 * Sent when an invoice is generated for a student.
 */

import { buildEmailTemplate } from "./base-template.js";
import type { EmailCompanyData, InvoiceEmailData } from "./types.js";

/**
 * German strings for invoice email
 */
const translations = {
  title: "Rechnung",
  heading: "Rechnung",
  greeting: (name: string) => `Sehr geehrte(r) ${name},`,
  description: (invoiceNumber: string) =>
    `anbei erhalten Sie Ihre Rechnung <strong>${invoiceNumber}</strong> über folgenden Betrag:`,
  amountLabel: "Rechnungsbetrag:",
  dueDateLabel: "Fälligkeitsdatum:",
  paymentInstruction: (invoiceNumber: string) =>
    `Bitte überweisen Sie den Betrag unter Angabe der Rechnungsnummer <strong>${invoiceNumber}</strong> auf das in der Rechnung angegebene Konto.`,
  attachmentNote: "Die Rechnung finden Sie im Anhang dieser E-Mail als PDF-Dokument.",
  questionsNote: "Bei Fragen zu dieser Rechnung stehen wir Ihnen gerne zur Verfügung.",
  closing: "Mit freundlichen Grüßen",
  footerNote: "Diese E-Mail wurde automatisch generiert.",
};

/**
 * Build an info row for the invoice details table
 */
function buildInfoRow(label: string, value: string, isBold = false): string {
  const valueStyle = isBold ? "font-weight: bold;" : "";
  return `
    <tr>
      <td style="padding: 8px 0; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif;">${label}</td>
      <td style="padding: 8px 0; text-align: right; ${valueStyle} font-family: 'PT Sans', Arial, sans-serif;">${value}</td>
    </tr>
  `;
}

/**
 * Generate the invoice email HTML
 */
export function invoiceEmail(data: InvoiceEmailData, company: EmailCompanyData): string {
  const { recipientName, invoiceNumber, totalAmount, dueDate, branchName } = data;
  const t = translations;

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
    <!-- Invoice Details Box -->
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f0f7ff; border-radius: 10px; padding: 20px;">
          <tr>
            <td style="padding: 20px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                ${buildInfoRow(t.amountLabel, `${totalAmount} €`, true)}
                ${buildInfoRow(t.dueDateLabel, dueDate)}
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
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
        ${t.closing}<br /><strong>${branchName}</strong>
      </td>
    </tr>
  `;

  return buildEmailTemplate(
    {
      title: `${t.title} ${invoiceNumber}`,
      heading: `${t.heading} ${invoiceNumber}`,
      headerImage: "https://cdn-icons-png.flaticon.com/512/4341/4341922.png",
      headerImageAlt: t.title,
      content,
      footerNote: t.footerNote,
      language: "de",
    },
    company
  );
}

/**
 * Get plain text version of the invoice email
 */
export function invoiceEmailPlainText(data: InvoiceEmailData, company: EmailCompanyData): string {
  const { recipientName, invoiceNumber, totalAmount, dueDate, branchName } = data;
  const t = translations;

  return `
${company.companyName}

${t.title} ${invoiceNumber}
${"=".repeat(`${t.title} ${invoiceNumber}`.length)}

${t.greeting(recipientName)}

anbei erhalten Sie Ihre Rechnung ${invoiceNumber} über folgenden Betrag:

${t.amountLabel} ${totalAmount} €
${t.dueDateLabel} ${dueDate}

Bitte überweisen Sie den Betrag unter Angabe der Rechnungsnummer ${invoiceNumber} auf das in der Rechnung angegebene Konto.

${t.attachmentNote}

${t.questionsNote}

${t.closing}
${branchName}

---

App herunterladen:
- App Store: ${company.appStoreUrl || "#"}
- Google Play: ${company.googlePlayUrl || "#"}

---
${company.companyAddress || ""}
${company.companyEmail || ""}
${company.companyWebsite || ""}
  `.trim();
}

export default invoiceEmail;
