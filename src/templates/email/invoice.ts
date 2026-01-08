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
  greeting: (name: string) => `Hallo ${name},`,
  description: (invoiceNumber: string) =>
    `anbei erhältst du deine Rechnung <strong>${invoiceNumber}</strong> über folgenden Betrag:`,
  amountLabel: "Rechnungsbetrag:",
  dueDateLabel: "Fälligkeitsdatum:",
  paymentInstruction: (invoiceNumber: string) =>
    `Bitte überweise den Betrag unter Angabe der Rechnungsnummer <strong>${invoiceNumber}</strong> auf das in der Rechnung angegebene Konto.`,
  attachmentNote: "Die Rechnung findest du im Anhang dieser E-Mail als PDF-Dokument.",
  questionsNote: "Bei Fragen zu dieser Rechnung erreichst du uns jederzeit.",
  closing: "Viele Grüße",
  footerNote: "Diese E-Mail wurde automatisch generiert.",
};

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

anbei erhältst du deine Rechnung ${invoiceNumber} über folgenden Betrag:

${t.amountLabel} ${totalAmount} €
${t.dueDateLabel} ${dueDate}

Bitte überweise den Betrag unter Angabe der Rechnungsnummer ${invoiceNumber} auf das in der Rechnung angegebene Konto.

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
