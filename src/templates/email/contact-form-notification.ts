/**
 * Contact Form Notification Email Template
 * Sent to the driving school admin when someone submits the contact form on the website.
 */

import { buildEmailTemplate } from "./base-template.js";
import { escapeHtml } from "./helpers.js";
import type { EmailCompanyData, ContactFormNotificationEmailData } from "./types.js";

/**
 * German strings for contact form notification
 */
const translations = {
  title: "Neue Kontaktanfrage",
  heading: "Neue Kontaktanfrage",
  description: "Eine neue Nachricht wurde über das Kontaktformular eingereicht.",
  name: "Name",
  email: "E-Mail",
  phone: "Telefon",
  subject: "Betreff",
  message: "Nachricht",
  branch: "Filiale",
  footerNote: "Diese Nachricht wurde über das Kontaktformular auf ba-fahrschule.de gesendet.",
};

/**
 * Generate the contact form notification email HTML (German-only)
 */
export function contactFormNotificationEmail(
  data: ContactFormNotificationEmailData,
  company: EmailCompanyData
): string {
  const t = translations;

  // Build optional detail rows
  const phoneRow = data.phone ? `<strong>${t.phone}:</strong> ${escapeHtml(data.phone)}<br/>` : "";
  const subjectRow = data.subject
    ? `<strong>${t.subject}:</strong> ${escapeHtml(data.subject)}<br/>`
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

    <!-- Contact Details Box -->
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f7fafc; border-radius: 10px; border-left: 4px solid #3182ce;">
          <tr>
            <td style="padding: 20px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="font-size: 14px; color: #4a5568; font-family: 'PT Sans', Arial, sans-serif; line-height: 24px;">
                    <strong>${t.name}:</strong> ${escapeHtml(data.name)}<br/>
                    <strong>${t.email}:</strong> ${escapeHtml(data.email)}<br/>
                    ${phoneRow}
                    ${subjectRow}
                    ${branchRow}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- Message Box -->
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
  `;

  return buildEmailTemplate(
    {
      title: t.title,
      heading: t.heading,
      headerImage: "https://cdn-icons-png.flaticon.com/512/3059/3059502.png",
      headerImageAlt: t.title,
      content,
      footerNote: t.footerNote,
      language: "de",
    },
    company
  );
}

/**
 * Get plain text version of the contact form notification email (German-only)
 */
export function contactFormNotificationEmailPlainText(
  data: ContactFormNotificationEmailData,
  company: EmailCompanyData
): string {
  const t = translations;

  const phoneLine = data.phone ? `${t.phone}: ${data.phone}\n` : "";
  const subjectLine = data.subject ? `${t.subject}: ${data.subject}\n` : "";
  const branchLine = data.branchName ? `${t.branch}: ${data.branchName}\n` : "";

  return `
${company.companyName}

${t.heading}
${"=".repeat(t.heading.length)}

${t.description}

${t.name}: ${data.name}
${t.email}: ${data.email}
${phoneLine}${subjectLine}${branchLine}
${t.message}
-----------------
${data.message}

---
${t.footerNote}

---
${company.companyAddress || ""}
${company.companyEmail || ""}
${company.companyWebsite || ""}
  `.trim();
}

export default contactFormNotificationEmail;
