/**
 * Account Deletion Request Resolved Email Template
 * Sent to the user when their account deletion request has been approved or rejected.
 */

import { buildEmailTemplate } from "./base-template.js";
import type { EmailCompanyData, AccountDeletionResolvedEmailData } from "./types.js";

/**
 * German strings for account deletion resolved notification
 */
const translations = {
  approved: {
    title: "Konto-Löschungsanfrage genehmigt",
    heading: "Ihre Löschungsanfrage wurde genehmigt",
    description:
      "Ihre Anfrage zur Löschung Ihres Kontos wurde geprüft und genehmigt. Ihr Konto und die zugehörigen Daten werden gemäß den gesetzlichen Aufbewahrungsfristen gelöscht.",
    nextStepsTitle: "Nächste Schritte",
    nextStepsDescription:
      "Ihr Konto wurde deaktiviert und Sie können sich nicht mehr anmelden. Personenbezogene Daten werden gemäß den gesetzlichen Vorgaben innerhalb der vorgeschriebenen Fristen endgültig gelöscht.",
    gdprNote:
      "Gemäß DSGVO und handelsrechtlicher Aufbewahrungspflichten können bestimmte Daten (z.B. Rechnungen) noch für die gesetzlich vorgeschriebene Dauer aufbewahrt werden.",
  },
  rejected: {
    title: "Konto-Löschungsanfrage abgelehnt",
    heading: "Ihre Löschungsanfrage wurde abgelehnt",
    description:
      "Ihre Anfrage zur Löschung Ihres Kontos wurde geprüft und abgelehnt. Ihr Konto bleibt aktiv und alle Daten bleiben unverändert.",
    nextStepsTitle: "Was bedeutet das?",
    nextStepsDescription:
      "Ihr Konto ist weiterhin aktiv und Sie können alle Funktionen wie gewohnt nutzen. Falls Sie Fragen haben oder erneut eine Löschung beantragen möchten, kontaktieren Sie uns bitte.",
    gdprNote:
      "Sie haben jederzeit das Recht, eine erneute Löschungsanfrage zu stellen. Gemäß DSGVO Art. 17 muss diese innerhalb von 30 Tagen bearbeitet werden.",
  },
  common: {
    requestInfo: "Anfrage-Details",
    userName: "Name",
    userEmail: "E-Mail",
    requestDate: "Antragsdatum",
    rejectionReason: "Begründung der Ablehnung",
  },
};

/**
 * Generate the account deletion resolved email HTML (German-only)
 */
export function accountDeletionResolvedEmail(
  data: AccountDeletionResolvedEmailData,
  company: EmailCompanyData
): string {
  const t = data.action === "approved" ? translations.approved : translations.rejected;
  const isApproved = data.action === "approved";

  const statusColor = isApproved ? "#e53e3e" : "#d69e2e";
  const statusBgColor = isApproved ? "#fff5f5" : "#fffbeb";
  const statusTextColor = isApproved ? "#742a2a" : "#744210";
  const iconUrl = isApproved
    ? "https://cdn-icons-png.flaticon.com/512/3050/3050159.png"
    : "https://cdn-icons-png.flaticon.com/512/1828/1828843.png";

  const content = `
    <!-- Description -->
    <tr>
      <td class="text-16 lh-26 a-center pb-25" style="font-size: 16px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; padding-bottom: 25px;">
        ${t.description}
      </td>
    </tr>

    <!-- Request Info Box -->
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f7fafc; border-radius: 10px; border-left: 4px solid #3182ce;">
          <tr>
            <td style="padding: 20px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="font-size: 14px; font-weight: bold; color: #2d3748; font-family: 'PT Sans', Arial, sans-serif; padding-bottom: 12px;">
                    ${translations.common.requestInfo}
                  </td>
                </tr>
                <tr>
                  <td style="font-size: 14px; color: #4a5568; font-family: 'PT Sans', Arial, sans-serif; line-height: 24px;">
                    <strong>${translations.common.userName}:</strong> ${data.userName}<br/>
                    <strong>${translations.common.userEmail}:</strong> ${data.userEmail}<br/>
                    <strong>${translations.common.requestDate}:</strong> ${data.requestDate}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>

    ${
      data.rejectionReason
        ? `
    <!-- Rejection Reason Box -->
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #fffbeb; border-radius: 10px; border-left: 4px solid #d69e2e;">
          <tr>
            <td style="padding: 20px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="font-size: 14px; font-weight: bold; color: #744210; font-family: 'PT Sans', Arial, sans-serif; padding-bottom: 8px;">
                    ${translations.common.rejectionReason}
                  </td>
                </tr>
                <tr>
                  <td style="font-size: 14px; color: #744210; font-family: 'PT Sans', Arial, sans-serif; line-height: 22px;">
                    ${data.rejectionReason}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    `
        : ""
    }

    <!-- Next Steps Box -->
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: ${statusBgColor}; border-radius: 10px; border-left: 4px solid ${statusColor};">
          <tr>
            <td style="padding: 20px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="font-size: 14px; font-weight: bold; color: ${statusTextColor}; font-family: 'PT Sans', Arial, sans-serif; padding-bottom: 8px;">
                    ${t.nextStepsTitle}
                  </td>
                </tr>
                <tr>
                  <td style="font-size: 14px; color: ${statusTextColor}; font-family: 'PT Sans', Arial, sans-serif; line-height: 22px;">
                    ${t.nextStepsDescription}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>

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
      headerImage: iconUrl,
      headerImageAlt: t.title,
      content,
      language: "de",
    },
    company
  );
}

/**
 * Get plain text version of the account deletion resolved email (German-only)
 */
export function accountDeletionResolvedEmailPlainText(
  data: AccountDeletionResolvedEmailData,
  company: EmailCompanyData
): string {
  const t = data.action === "approved" ? translations.approved : translations.rejected;

  return `
${company.companyName}

${t.heading}
${"=".repeat(t.heading.length)}

${t.description}

${translations.common.requestInfo}
-----------------
${translations.common.userName}: ${data.userName}
${translations.common.userEmail}: ${data.userEmail}
${translations.common.requestDate}: ${data.requestDate}
${data.rejectionReason ? `\n${translations.common.rejectionReason}\n-----------------\n${data.rejectionReason}\n` : ""}
${t.nextStepsTitle}
-----------------
${t.nextStepsDescription}

DSGVO-Hinweis: ${t.gdprNote}

---
${company.companyAddress || ""}
${company.companyEmail || ""}
${company.companyWebsite || ""}
  `.trim();
}

export default accountDeletionResolvedEmail;
