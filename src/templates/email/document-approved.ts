/**
 * Document Approved Email Template
 * Sent when a student's compliance document is approved.
 */

import { buildEmailTemplate } from "./base-template.js";
import type { EmailCompanyData, DocumentApprovedEmailData } from "./types.js";

/**
 * German strings for document approved email
 */
const translations = {
  title: "Dokument genehmigt",
  heading: "Dokument genehmigt",
  greeting: (name: string) => `Hallo ${name},`,
  description: "gute Nachrichten! Dein eingereichten Dokument wurde geprüft und genehmigt.",
  documentLabel: "Dokument:",
  approvalDateLabel: "Genehmigt am:",
  nextStepsTitle: "Nächste Schritte",
  defaultNextSteps:
    "Du kannst nun mit deiner Ausbildung fortfahren. Überprüfe in der App, ob weitere Dokumente benötigt werden.",
  questionsNote: "Bei Fragen stehen wir dir gerne zur Verfügung.",
  closing: "Weiter so!",
};

/**
 * Generate the document approved email HTML
 */
export function documentApprovedEmail(
  data: DocumentApprovedEmailData,
  company: EmailCompanyData
): string {
  const { studentName, documentType, approvalDate, nextSteps } = data;
  const t = translations;
  const nextStepsText = nextSteps || t.defaultNextSteps;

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
    <!-- Approval Details Box -->
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #d4edda; border-radius: 10px; border-left: 4px solid #28a745;">
          <tr>
            <td style="padding: 20px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="padding: 6px; color: #155724; font-family: 'PT Sans', Arial, sans-serif; font-size: 14px; line-height: 20px;">${t.documentLabel}</td>
                  <td style="padding: 6px; text-align: right; color: #155724; font-family: 'PT Sans', Arial, sans-serif; font-size: 16px; line-height: 20px; font-weight: bold;">${documentType}</td>
                </tr>
                <tr>
                  <td style="padding: 6px; color: #155724; font-family: 'PT Sans', Arial, sans-serif; font-size: 14px; line-height: 20px;">${t.approvalDateLabel}</td>
                  <td style="padding: 6px; text-align: right; color: #155724; font-family: 'PT Sans', Arial, sans-serif; font-size: 14px; line-height: 20px;">${approvalDate}</td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <!-- Next Steps Section -->
    <tr>
      <td class="pb-20" style="padding-bottom: 20px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f8f9fa; border-radius: 10px;">
          <tr>
            <td style="padding: 20px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="font-size: 16px; font-weight: bold; color: #282828; font-family: 'PT Sans', Arial, sans-serif; padding-bottom: 10px;">
                    ${t.nextStepsTitle}
                  </td>
                </tr>
                <tr>
                  <td style="font-size: 14px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; line-height: 22px;">
                    ${nextStepsText}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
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
      <td class="text-16 lh-26 a-center" style="font-size: 16px; color: #28a745; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; font-weight: bold;">
        ${t.closing}
      </td>
    </tr>
  `;

  return buildEmailTemplate(
    {
      title: t.title,
      heading: t.heading,
      headerImage: "https://cdn-icons-png.flaticon.com/512/12251/12251683.png",
      headerImageAlt: t.title,
      content,
      language: "de",
    },
    company
  );
}

/**
 * Get plain text version of the document approved email
 */
export function documentApprovedEmailPlainText(
  data: DocumentApprovedEmailData,
  company: EmailCompanyData
): string {
  const { studentName, documentType, approvalDate, nextSteps } = data;
  const t = translations;
  const nextStepsText = nextSteps || t.defaultNextSteps;

  return `
${company.companyName}

${t.heading}
${"=".repeat(t.heading.length)}

${t.greeting(studentName)}

${t.description}

${t.documentLabel} ${documentType}
${t.approvalDateLabel} ${approvalDate}

${t.nextStepsTitle}:
${nextStepsText}

${t.questionsNote}

${t.closing}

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

export default documentApprovedEmail;
