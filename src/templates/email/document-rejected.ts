/**
 * Document Rejected Email Template
 * Sent when a student's compliance document is rejected.
 */

import { buildEmailTemplate } from "./base-template.js";
import type { EmailCompanyData, DocumentRejectedEmailData } from "./types.js";

/**
 * German strings for document rejected email
 */
const translations = {
  title: "Dokument abgelehnt",
  heading: "Dokument abgelehnt",
  greeting: (name: string) => `Hallo ${name},`,
  description:
    "leider konnte dein eingereichtes Dokument nicht genehmigt werden. Bitte überprüfe die Details unten.",
  documentLabel: "Dokument:",
  reasonLabel: "Ablehnungsgrund:",
  resubmitTitle: "So geht es weiter",
  defaultResubmitInstructions:
    "Bitte lade ein neues, korrektes Dokument über die App hoch. Achte darauf, dass das Dokument gut lesbar und vollständig ist.",
  urgentNote:
    "Wichtig: Ohne gültiges Dokument kann deine Ausbildung möglicherweise nicht fortgesetzt werden.",
  questionsNote: "Bei Fragen wende dich gerne an uns. Wir helfen dir weiter!",
};

/**
 * Generate the document rejected email HTML
 */
export function documentRejectedEmail(
  data: DocumentRejectedEmailData,
  company: EmailCompanyData
): string {
  const { studentName, documentType, rejectionReason, resubmitInstructions } = data;
  const t = translations;
  const instructions = resubmitInstructions || t.defaultResubmitInstructions;

  const content = `
    <!-- Greeting -->
    <tr>
      <td class="text-16 lh-26 a-center pb-15" style="font-size: 16px; color: #282828; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; padding-bottom: 15px;">
        ${t.greeting(studentName)}
      </td>
    </tr>
    <!-- Description -->
    <tr>
      <td class="text-16 lh-26 a-center pb-25" style="font-size: 16px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; padding-bottom: 25px;">
        ${t.description}
      </td>
    </tr>
    <!-- Rejection Details Box -->
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f8d7da; border-radius: 10px; border-left: 4px solid #dc3545;">
          <tr>
            <td style="padding: 20px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="padding: 8px 0; color: #721c24; font-family: 'PT Sans', Arial, sans-serif; font-size: 14px;">${t.documentLabel}</td>
                  <td style="padding: 8px 0; text-align: right; color: #721c24; font-family: 'PT Sans', Arial, sans-serif; font-size: 16px; font-weight: bold;">${documentType}</td>
                </tr>
                <tr>
                  <td colspan="2" style="padding-top: 15px; border-top: 1px solid #f5c6cb;">
                    <table width="100%" border="0" cellspacing="0" cellpadding="0">
                      <tr>
                        <td style="padding: 8px 0 5px 0; color: #721c24; font-family: 'PT Sans', Arial, sans-serif; font-size: 14px; font-weight: bold;">${t.reasonLabel}</td>
                      </tr>
                      <tr>
                        <td style="padding: 0; color: #721c24; font-family: 'PT Sans', Arial, sans-serif; font-size: 14px; line-height: 22px;">${rejectionReason}</td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <!-- Resubmit Instructions Section -->
    <tr>
      <td class="pb-20" style="padding-bottom: 20px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #e3f2fd; border-radius: 10px;">
          <tr>
            <td style="padding: 20px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="font-size: 16px; font-weight: bold; color: #0a3172; font-family: 'PT Sans', Arial, sans-serif; padding-bottom: 10px;">
                    ${t.resubmitTitle}
                  </td>
                </tr>
                <tr>
                  <td style="font-size: 14px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; line-height: 22px;">
                    ${instructions}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <!-- Urgent Note -->
    <tr>
      <td class="text-12 lh-20 a-center pb-20" style="font-size: 12px; color: #dc3545; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 20px; text-align: center; padding-bottom: 20px; font-weight: bold;">
        ${t.urgentNote}
      </td>
    </tr>
    <!-- Questions Note -->
    <tr>
      <td class="text-14 lh-22 a-center" style="font-size: 14px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 22px; text-align: center;">
        ${t.questionsNote}
      </td>
    </tr>
  `;

  return buildEmailTemplate(
    {
      title: t.title,
      heading: t.heading,
      headerImage: "https://cdn-icons-png.flaticon.com/512/11259/11259257.png",
      headerImageAlt: t.title,
      content,
      language: "de",
    },
    company
  );
}

/**
 * Get plain text version of the document rejected email
 */
export function documentRejectedEmailPlainText(
  data: DocumentRejectedEmailData,
  company: EmailCompanyData
): string {
  const { studentName, documentType, rejectionReason, resubmitInstructions } = data;
  const t = translations;
  const instructions = resubmitInstructions || t.defaultResubmitInstructions;

  return `
${company.companyName}

${t.heading}
${"=".repeat(t.heading.length)}

${t.greeting(studentName)}

${t.description}

${t.documentLabel} ${documentType}

${t.reasonLabel}
${rejectionReason}

${t.resubmitTitle}:
${instructions}

${t.urgentNote}

${t.questionsNote}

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

export default documentRejectedEmail;
