/**
 * Registration Lead Rejection Email Template
 * Sent to the applicant when admin rejects the registration.
 */

import { buildEmailTemplate } from "./base-template.js";
import { escapeHtml } from "./helpers.js";
import type { EmailCompanyData, RegistrationLeadRejectionEmailData } from "./types.js";

/**
 * German strings for registration rejection email
 */
const translations = {
  title: "Ihre Anmeldung bei BA Fahrschule",
  heading: "Bezüglich Ihrer Anmeldung",
  greeting: (firstName: string) => `Hallo ${firstName},`,
  rejectionMessage:
    "vielen Dank für Ihr Interesse an unserer Fahrschule. Leider können wir Ihre Anmeldung zum jetzigen Zeitpunkt nicht bearbeiten.",
  reasonHeading: "Begründung",
  contactUs:
    "Sollten Sie Fragen haben oder weitere Informationen benötigen, zögern Sie nicht, uns zu kontaktieren. Wir helfen Ihnen gerne weiter.",
  contactInfo: "Kontakt",
  phone: "Telefon",
  email: "E-Mail",
  reapplyNote:
    "Sie sind jederzeit willkommen, sich erneut bei uns anzumelden, wenn sich Ihre Situation ändert.",
  footerNote: (companyEmail: string | null | undefined) =>
    companyEmail
      ? `Bei Fragen erreichen Sie uns unter ${companyEmail}.`
      : "Bei Fragen stehen wir Ihnen gerne zur Verfügung.",
};

/**
 * Generate the registration rejection email HTML (German-only)
 */
export function registrationLeadRejectionEmail(
  data: RegistrationLeadRejectionEmailData,
  company: EmailCompanyData
): string {
  const t = translations;
  const firstName = escapeHtml(data.firstName);

  const content = `
    <!-- Greeting -->
    <tr>
      <td class="text-16 lh-26 a-center pb-15" style="font-size: 16px; color: #282828; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; padding-bottom: 15px;">
        <strong>${t.greeting(firstName)}</strong>
      </td>
    </tr>
    <!-- Rejection Message -->
    <tr>
      <td class="text-16 lh-26 a-center pb-25" style="font-size: 16px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; padding-bottom: 25px;">
        ${t.rejectionMessage}
      </td>
    </tr>

    <!-- Rejection Reason Box (if provided) -->
    ${
      data.rejectionReason
        ? `
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #fffbeb; border-radius: 10px; border-left: 4px solid #d69e2e;">
          <tr>
            <td style="padding: 20px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="font-size: 14px; font-weight: bold; color: #744210; font-family: 'PT Sans', Arial, sans-serif; padding-bottom: 8px;">
                    ${t.reasonHeading}
                  </td>
                </tr>
                <tr>
                  <td style="font-size: 14px; color: #744210; font-family: 'PT Sans', Arial, sans-serif; line-height: 22px;">
                    ${escapeHtml(data.rejectionReason)}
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

    <!-- Contact Us Message -->
    <tr>
      <td class="text-16 lh-26 a-center pb-25" style="font-size: 16px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; padding-bottom: 25px;">
        ${t.contactUs}
      </td>
    </tr>

    <!-- Contact Info Box -->
    ${
      company.companyEmail || company.companyPhoneOne
        ? `
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f0f7ff; border-radius: 10px; border-left: 4px solid #25a0d5;">
          <tr>
            <td style="padding: 20px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="font-size: 14px; font-weight: bold; color: #0a3172; font-family: 'PT Sans', Arial, sans-serif; padding-bottom: 12px;">
                    ${t.contactInfo}
                  </td>
                </tr>
                <tr>
                  <td style="font-size: 14px; color: #4a5568; font-family: 'PT Sans', Arial, sans-serif; line-height: 24px;">
                    ${company.companyEmail ? `<strong>${t.email}:</strong> ${company.companyEmail}<br/>` : ""}
                    ${company.companyPhoneOne ? `<strong>${t.phone}:</strong> ${company.companyPhoneOne}` : ""}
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

    <!-- Reapply Note -->
    <tr>
      <td class="text-14 lh-22 a-center" style="font-size: 14px; color: #999999; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 22px; text-align: center;">
        ${t.reapplyNote}
      </td>
    </tr>
  `;

  return buildEmailTemplate(
    {
      title: t.title,
      heading: t.heading,
      headerImage: "https://cdn-icons-png.flaticon.com/512/6659/6659895.png",
      headerImageAlt: t.title,
      content,
      footerNote: t.footerNote(company.companyEmail),
      language: "de",
    },
    company
  );
}

/**
 * Get plain text version of the registration rejection email (German-only)
 */
export function registrationLeadRejectionEmailPlainText(
  data: RegistrationLeadRejectionEmailData,
  company: EmailCompanyData
): string {
  const t = translations;

  const reasonBlock = data.rejectionReason
    ? `\n${t.reasonHeading}\n-----------------\n${data.rejectionReason}\n`
    : "";

  return `
${company.companyName}

${t.heading}
${"=".repeat(t.heading.length)}

${t.greeting(data.firstName)}

${t.rejectionMessage}
${reasonBlock}
${t.contactUs}

${t.contactInfo}
-----------------
${company.companyEmail ? `${t.email}: ${company.companyEmail}` : ""}
${company.companyPhoneOne ? `${t.phone}: ${company.companyPhoneOne}` : ""}

${t.reapplyNote}

---
${t.footerNote(company.companyEmail)}

---
${company.companyAddress || ""}
${company.companyEmail || ""}
${company.companyWebsite || ""}
  `.trim();
}

export default registrationLeadRejectionEmail;
