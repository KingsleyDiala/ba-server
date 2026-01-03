/**
 * Credit Note Email Template
 * Sent when a credit note is issued to a student.
 */

import { buildEmailTemplate } from "./base-template.js";
import type { EmailCompanyData, CreditNoteEmailData } from "./types.js";

/**
 * German strings for credit note email
 */
const translations = {
  title: "Gutschrift",
  heading: "Gutschrift",
  greeting: (name: string) => `Sehr geehrte(r) ${name},`,
  description: (creditNoteNumber: string) =>
    `anbei erhalten Sie Ihre Gutschrift <strong>${creditNoteNumber}</strong>.`,
  originalInvoiceNote: (invoiceNumber: string) =>
    `Diese Gutschrift bezieht sich auf die Rechnung <strong>${invoiceNumber}</strong>.`,
  amountLabel: "Gutschriftsbetrag:",
  creditInfo: "Die Gutschrift wird automatisch mit Ihrem Guthaben verrechnet.",
  questionsNote: "Bei Fragen stehen wir Ihnen gerne zur Verfügung.",
  closing: "Mit freundlichen Grüßen",
};

/**
 * Generate the credit note email HTML
 */
export function creditNoteEmail(data: CreditNoteEmailData, company: EmailCompanyData): string {
  const { recipientName, creditNoteNumber, creditAmount, originalInvoiceNumber, branchName } = data;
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
        ${t.description(creditNoteNumber)}
      </td>
    </tr>
    ${
      originalInvoiceNumber
        ? `
    <!-- Original Invoice Reference -->
    <tr>
      <td class="text-14 lh-22 a-center pb-20" style="font-size: 14px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 22px; text-align: center; padding-bottom: 20px;">
        ${t.originalInvoiceNote(originalInvoiceNumber)}
      </td>
    </tr>
    `
        : ""
    }
    <!-- Credit Amount Box -->
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #d4edda; border-radius: 10px; border-left: 4px solid #28a745;">
          <tr>
            <td style="padding: 20px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="padding: 8px 0; color: #155724; font-family: 'PT Sans', Arial, sans-serif; font-size: 16px;">${t.amountLabel}</td>
                  <td style="padding: 8px 0; text-align: right; font-weight: bold; color: #28a745; font-family: 'PT Sans', Arial, sans-serif; font-size: 20px;">${creditAmount} €</td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <!-- Credit Info -->
    <tr>
      <td class="text-14 lh-22 a-center pb-20" style="font-size: 14px; color: #155724; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 22px; text-align: center; padding-bottom: 20px; font-weight: bold;">
        ${t.creditInfo}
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
      title: `${t.title} ${creditNoteNumber}`,
      heading: `${t.heading} ${creditNoteNumber}`,
      headerImage: "https://cdn-icons-png.flaticon.com/512/9704/9704211.png",
      headerImageAlt: t.title,
      content,
      language: "de",
    },
    company
  );
}

/**
 * Get plain text version of the credit note email
 */
export function creditNoteEmailPlainText(
  data: CreditNoteEmailData,
  company: EmailCompanyData
): string {
  const { recipientName, creditNoteNumber, creditAmount, originalInvoiceNumber, branchName } = data;
  const t = translations;

  return `
${company.companyName}

${t.title} ${creditNoteNumber}
${"=".repeat(`${t.title} ${creditNoteNumber}`.length)}

${t.greeting(recipientName)}

anbei erhalten Sie Ihre Gutschrift ${creditNoteNumber}.

${originalInvoiceNumber ? `Diese Gutschrift bezieht sich auf die Rechnung ${originalInvoiceNumber}.\n` : ""}
${t.amountLabel} ${creditAmount} €

${t.creditInfo}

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

export default creditNoteEmail;
