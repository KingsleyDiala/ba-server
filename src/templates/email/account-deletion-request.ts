/**
 * Account Deletion Request Email Template
 * Sent to admins when a user requests account deletion.
 */

import { buildEmailTemplate } from "./base-template.js";
import type { EmailCompanyData } from "./types.js";

/**
 * Account deletion request email data
 */
export interface AccountDeletionRequestEmailData {
  /** User's full name */
  userName: string;
  /** User's email address */
  userEmail: string;
  /** User type (student/instructor) */
  userType: "student" | "instructor";
  /** Request timestamp (formatted) */
  requestDate: string;
  /** Optional reason provided by user */
  reason?: string;
  /** Admin panel URL to manage the account */
  adminPanelUrl?: string;
  /** Language for localized content */
  language?: "de" | "en";
}

/**
 * German strings for account deletion request notification
 */
const translations = {
  title: "Konto-Löschungsanfrage",
  heading: "Neue Konto-Löschungsanfrage",
  description:
    "Ein Benutzer hat die Löschung seines Kontos beantragt. Bitte prüfen Sie die Anfrage und handeln Sie entsprechend.",
  userInfo: "Benutzerinformationen",
  userName: "Name",
  userEmail: "E-Mail",
  userType: "Benutzertyp",
  requestDate: "Antragsdatum",
  reason: "Begründung",
  noReason: "Keine Begründung angegeben",
  userTypes: {
    student: "Fahrschüler",
    instructor: "Fahrlehrer",
  },
  actionRequired: "Erforderliche Maßnahme",
  actionDescription:
    "Bitte überprüfen Sie diese Anfrage im Admin-Panel. Nach der Prüfung können Sie das Konto löschen oder den Benutzer kontaktieren.",
  viewInPanel: "Im Admin-Panel anzeigen",
  gdprNote: "Gemäß DSGVO muss diese Anfrage innerhalb von 30 Tagen bearbeitet werden.",
};

/**
 * Generate the account deletion request notification email HTML (German-only)
 */
export function accountDeletionRequestEmail(
  data: AccountDeletionRequestEmailData,
  company: EmailCompanyData
): string {
  const t = translations;

  // Build the content section
  const content = `
    <!-- Description -->
    <tr>
      <td class="text-16 lh-26 a-center pb-25" style="font-size: 16px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; padding-bottom: 25px;">
        ${t.description}
      </td>
    </tr>

    <!-- User Info Box -->
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f7fafc; border-radius: 10px; border-left: 4px solid #3182ce;">
          <tr>
            <td style="padding: 20px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="font-size: 14px; font-weight: bold; color: #2d3748; font-family: 'PT Sans', Arial, sans-serif; padding-bottom: 12px;">
                    ${t.userInfo}
                  </td>
                </tr>
                <tr>
                  <td style="font-size: 14px; color: #4a5568; font-family: 'PT Sans', Arial, sans-serif; line-height: 24px;">
                    <strong>${t.userName}:</strong> ${data.userName}<br/>
                    <strong>${t.userEmail}:</strong> ${data.userEmail}<br/>
                    <strong>${t.userType}:</strong> ${t.userTypes[data.userType]}<br/>
                    <strong>${t.requestDate}:</strong> ${data.requestDate}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- Reason Box (if provided) -->
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #fffbeb; border-radius: 10px; border-left: 4px solid #d69e2e;">
          <tr>
            <td style="padding: 20px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="font-size: 14px; font-weight: bold; color: #744210; font-family: 'PT Sans', Arial, sans-serif; padding-bottom: 8px;">
                    ${t.reason}
                  </td>
                </tr>
                <tr>
                  <td style="font-size: 14px; color: #744210; font-family: 'PT Sans', Arial, sans-serif; line-height: 22px; font-style: ${data.reason ? "normal" : "italic"};">
                    ${data.reason || t.noReason}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- Action Required Box -->
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #fff5f5; border-radius: 10px; border-left: 4px solid #e53e3e;">
          <tr>
            <td style="padding: 20px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="font-size: 14px; font-weight: bold; color: #742a2a; font-family: 'PT Sans', Arial, sans-serif; padding-bottom: 8px;">
                    ${t.actionRequired}
                  </td>
                </tr>
                <tr>
                  <td style="font-size: 14px; color: #742a2a; font-family: 'PT Sans', Arial, sans-serif; line-height: 22px;">
                    ${t.actionDescription}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- Action Button -->
    ${
      data.adminPanelUrl
        ? `
    <tr>
      <td class="pb-25" style="padding-bottom: 25px; text-align: center;">
        <table border="0" cellspacing="0" cellpadding="0" role="presentation" style="margin: 0 auto;">
          <tr>
            <td class="btn-16" style="border-radius: 10px; background-color: #3182ce; padding: 15px 35px;">
              <a href="${data.adminPanelUrl}" target="_blank" style="font-size: 16px; font-weight: bold; color: #ffffff; font-family: 'PT Sans', Arial, sans-serif; text-decoration: none; display: block;">
                ${t.viewInPanel}
              </a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    `
        : ""
    }

    <!-- GDPR Note -->
    <tr>
      <td style="padding: 15px; background-color: #edf2f7; border-radius: 10px; font-size: 12px; color: #718096; font-family: 'PT Sans', Arial, sans-serif; line-height: 18px; text-align: center;">
        <strong>DSGVO-Hinweis:</strong> ${t.gdprNote}
      </td>
    </tr>
  `;

  return buildEmailTemplate(
    {
      title: t.title,
      heading: t.heading,
      headerImage: "https://cdn-icons-png.flaticon.com/512/3050/3050159.png",
      headerImageAlt: t.title,
      content,
      language: "de",
    },
    company
  );
}

/**
 * Get plain text version of the account deletion request email (German-only)
 */
export function accountDeletionRequestEmailPlainText(
  data: AccountDeletionRequestEmailData,
  company: EmailCompanyData
): string {
  const t = translations;

  return `
${company.companyName}

${t.heading}
${"=".repeat(t.heading.length)}

${t.description}

${t.userInfo}
-----------------
${t.userName}: ${data.userName}
${t.userEmail}: ${data.userEmail}
${t.userType}: ${t.userTypes[data.userType]}
${t.requestDate}: ${data.requestDate}

${t.reason}
-----------------
${data.reason || t.noReason}

${t.actionRequired}
-----------------
${t.actionDescription}

${data.adminPanelUrl ? `${t.viewInPanel}: ${data.adminPanelUrl}` : ""}

DSGVO-Hinweis: ${t.gdprNote}

---
${company.companyAddress || ""}
${company.companyEmail || ""}
${company.companyWebsite || ""}
  `.trim();
}

export default accountDeletionRequestEmail;
