/**
 * Registration Lead Admin Notification Email Template
 * Sent to the admin when a new registration comes in from the website.
 */

import { buildEmailTemplate } from "./base-template.js";
import { escapeHtml } from "./helpers.js";
import type { EmailCompanyData, RegistrationLeadAdminNotificationEmailData } from "./types.js";

/**
 * German strings for admin registration notification
 */
const translations = {
  title: "Neue Online-Anmeldung",
  heading: "Neue Registrierungsanfrage",
  description: "Eine neue Anmeldung wurde über das Online-Formular auf der Website eingereicht.",
  applicantDetails: "Bewerberdaten",
  name: "Name",
  email: "E-Mail",
  phone: "Telefon",
  birthday: "Geburtsdatum",
  address: "Adresse",
  class: "Führerscheinklasse",
  branch: "Filiale",
  message: "Nachricht",
  noMessage: "Keine Nachricht angegeben",
  reviewButton: "Anfrage prüfen",
  footerNote: "Diese Anmeldung wurde über ba-fahrschule.de eingereicht.",
};

/**
 * Build CTA button for admin panel
 */
function buildCtaButton(url: string, text: string): string {
  return `
    <tr>
      <td align="center" class="pb-25" style="padding-bottom: 25px;">
        <table border="0" cellspacing="0" cellpadding="0" style="min-width: 200px;">
          <tr>
            <td class="btn-16 c-white l-white" bgcolor="#25a0d5" style="font-size: 16px; line-height: 20px; font-family: 'PT Sans', Arial, sans-serif; text-align: center; font-weight: bold; text-transform: uppercase; border-radius: 25px; min-width: auto !important; color: #ffffff;">
              <a href="${url}" target="_blank" class="link c-white" style="display: block; padding: 15px 35px; text-decoration: none; color: #ffffff;">
                <span class="link c-white" style="text-decoration: none; color: #ffffff;">${text}</span>
              </a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  `;
}

/**
 * Generate the admin registration notification email HTML (German-only)
 */
export function registrationLeadAdminNotificationEmail(
  data: RegistrationLeadAdminNotificationEmailData,
  company: EmailCompanyData
): string {
  const t = translations;

  // Build optional detail rows
  const birthdayRow = data.birthday
    ? `<strong>${t.birthday}:</strong> ${escapeHtml(data.birthday)}<br/>`
    : "";
  const addressRow = data.address
    ? `<strong>${t.address}:</strong> ${escapeHtml(data.address)}<br/>`
    : "";
  const classRow = data.className
    ? `<strong>${t.class}:</strong> ${escapeHtml(data.className)}<br/>`
    : "";
  const branchRow = data.branchName
    ? `<strong>${t.branch}:</strong> ${escapeHtml(data.branchName)}<br/>`
    : "";

  const content = `
    <!-- Description -->
    <tr>
      <td class="text-16 lh-26 a-center pb-25" style="font-size: 16px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; padding-bottom: 25px;">
        ${t.description}
      </td>
    </tr>

    <!-- Applicant Details Box -->
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f7fafc; border-radius: 10px; border-left: 4px solid #3182ce;">
          <tr>
            <td style="padding: 20px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="font-size: 14px; font-weight: bold; color: #2d3748; font-family: 'PT Sans', Arial, sans-serif; padding-bottom: 12px;">
                    ${t.applicantDetails}
                  </td>
                </tr>
                <tr>
                  <td style="font-size: 14px; color: #4a5568; font-family: 'PT Sans', Arial, sans-serif; line-height: 24px;">
                    <strong>${t.name}:</strong> ${escapeHtml(data.firstName)} ${escapeHtml(data.lastName)}<br/>
                    <strong>${t.email}:</strong> ${escapeHtml(data.email)}<br/>
                    <strong>${t.phone}:</strong> ${escapeHtml(data.phone)}<br/>
                    ${birthdayRow}
                    ${addressRow}
                    ${classRow}
                    ${branchRow}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- Message Box (if provided) -->
    ${
      data.message
        ? `
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #fffbeb; border-radius: 10px; border-left: 4px solid #d69e2e;">
          <tr>
            <td style="padding: 20px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="font-size: 14px; font-weight: bold; color: #744210; font-family: 'PT Sans', Arial, sans-serif; padding-bottom: 8px;">
                    ${t.message}
                  </td>
                </tr>
                <tr>
                  <td style="font-size: 14px; color: #744210; font-family: 'PT Sans', Arial, sans-serif; line-height: 22px;">
                    ${escapeHtml(data.message)}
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

    <!-- CTA Button -->
    ${data.adminDashboardUrl ? buildCtaButton(data.adminDashboardUrl, t.reviewButton) : ""}
  `;

  return buildEmailTemplate(
    {
      title: t.title,
      heading: t.heading,
      headerImage: "https://cdn-icons-png.flaticon.com/512/4521/4521585.png",
      headerImageAlt: t.title,
      content,
      footerNote: t.footerNote,
      language: "de",
    },
    company
  );
}

/**
 * Get plain text version of the admin registration notification email (German-only)
 */
export function registrationLeadAdminNotificationEmailPlainText(
  data: RegistrationLeadAdminNotificationEmailData,
  company: EmailCompanyData
): string {
  const t = translations;

  const birthdayLine = data.birthday ? `${t.birthday}: ${data.birthday}\n` : "";
  const addressLine = data.address ? `${t.address}: ${data.address}\n` : "";
  const classLine = data.className ? `${t.class}: ${data.className}\n` : "";
  const branchLine = data.branchName ? `${t.branch}: ${data.branchName}\n` : "";
  const messageLine = data.message ? `\n${t.message}\n-----------------\n${data.message}\n` : "";

  return `
${company.companyName}

${t.heading}
${"=".repeat(t.heading.length)}

${t.description}

${t.applicantDetails}
-----------------
${t.name}: ${data.firstName} ${data.lastName}
${t.email}: ${data.email}
${t.phone}: ${data.phone}
${birthdayLine}${addressLine}${classLine}${branchLine}${messageLine}
${data.adminDashboardUrl ? `${t.reviewButton}: ${data.adminDashboardUrl}` : ""}

---
${t.footerNote}

---
${company.companyAddress || ""}
${company.companyEmail || ""}
${company.companyWebsite || ""}
  `.trim();
}

export default registrationLeadAdminNotificationEmail;
