/**
 * Invoice Void Notification Email Template
 * Sent when an invoice is voided/cancelled.
 */

import { buildEmailTemplate } from "./base-template.js";
import type { EmailCompanyData, InvoiceVoidEmailData } from "./types.js";

/**
 * German strings for invoice void email
 */
const translations = {
  title: "Stornierung",
  heading: "Rechnung storniert",
  greeting: (name: string) => `Sehr geehrte(r) ${name},`,
  description: (invoiceNumber: string) =>
    `hiermit teilen wir Ihnen mit, dass die Rechnung <strong>${invoiceNumber}</strong> storniert wurde.`,
  reasonLabel: "Grund der Stornierung:",
  defaultReason: "Auf Kundenwunsch",
  refundNote:
    "Falls Sie bereits eine Zahlung für diese Rechnung geleistet haben, wird der Betrag Ihrem Konto gutgeschrieben.",
  questionsNote: "Bei Fragen stehen wir Ihnen gerne zur Verfügung.",
  closing: "Mit freundlichen Grüßen",
};

/**
 * Generate the invoice void email HTML
 */
export function invoiceVoidEmail(data: InvoiceVoidEmailData, company: EmailCompanyData): string {
  const { recipientName, invoiceNumber, voidReason, branchName } = data;
  const t = translations;
  const reason = voidReason || t.defaultReason;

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
    <!-- Void Reason Box -->
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #e9ecef; border-radius: 10px;">
          <tr>
            <td style="padding: 20px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="color: #6c757d; font-family: 'PT Sans', Arial, sans-serif; font-size: 14px; padding-bottom: 5px;">${t.reasonLabel}</td>
                </tr>
                <tr>
                  <td style="color: #282828; font-family: 'PT Sans', Arial, sans-serif; font-size: 16px; font-weight: bold;">${reason}</td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <!-- Refund Note -->
    <tr>
      <td class="text-14 lh-22 a-center pb-20" style="font-size: 14px; color: #0a3172; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 22px; text-align: center; padding-bottom: 20px; font-weight: bold;">
        ${t.refundNote}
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
      title: `${t.title} - ${invoiceNumber}`,
      heading: t.heading,
      headerImage: "https://cdn-icons-png.flaticon.com/512/11502/11502937.png",
      headerImageAlt: t.title,
      content,
      language: "de",
    },
    company
  );
}

/**
 * Get plain text version of the invoice void email
 */
export function invoiceVoidEmailPlainText(
  data: InvoiceVoidEmailData,
  company: EmailCompanyData
): string {
  const { recipientName, invoiceNumber, voidReason, branchName } = data;
  const t = translations;
  const reason = voidReason || t.defaultReason;

  return `
${company.companyName}

${t.heading}
${"=".repeat(t.heading.length)}

${t.greeting(recipientName)}

hiermit teilen wir Ihnen mit, dass die Rechnung ${invoiceNumber} storniert wurde.

${t.reasonLabel} ${reason}

${t.refundNote}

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

export default invoiceVoidEmail;
