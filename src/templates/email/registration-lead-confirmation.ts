/**
 * Registration Lead Confirmation Email Template
 * Sent to the applicant after they submit the registration form on the website.
 */

import { buildEmailTemplate } from "./base-template.js";
import { escapeHtml } from "./helpers.js";
import type { EmailCompanyData, RegistrationLeadConfirmationEmailData } from "./types.js";

/**
 * German strings for registration confirmation email
 */
const translations = {
  title: "Anmeldebestätigung",
  heading: "Vielen Dank für Ihre Anmeldung!",
  greeting: (firstName: string) => `Hallo ${firstName},`,
  confirmationMessage:
    "wir haben Ihre Anmeldung erfolgreich erhalten und freuen uns über Ihr Interesse an unserer Fahrschule.",
  whatHappensNext: "Wie geht es weiter?",
  step1: "Unsere Mitarbeiter prüfen Ihre Anmeldung sorgfältig.",
  step2: "Sie erhalten zeitnah eine E-Mail mit den nächsten Schritten.",
  step3: "Nach Freigabe senden wir Ihnen einen Zahlungslink zur Anmeldegebühr.",
  timeline:
    "Die Bearbeitung dauert in der Regel 1–2 Werktage. Wir melden uns so schnell wie möglich bei Ihnen!",
  footerNote: (companyEmail: string | null | undefined) =>
    companyEmail
      ? `Bei Fragen erreichen Sie uns unter ${companyEmail}.`
      : "Bei Fragen stehen wir Ihnen gerne zur Verfügung.",
};

/**
 * Build a CTA-style step list
 */
function buildStepsList(): string {
  const t = translations;
  return `
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f0f7ff; border-radius: 10px; border-left: 4px solid #25a0d5;">
          <tr>
            <td style="padding: 20px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="font-size: 14px; font-weight: bold; color: #0a3172; font-family: 'PT Sans', Arial, sans-serif; padding-bottom: 12px;">
                    ${t.whatHappensNext}
                  </td>
                </tr>
                <tr>
                  <td style="font-size: 14px; color: #4a5568; font-family: 'PT Sans', Arial, sans-serif; line-height: 26px;">
                    1. ${t.step1}<br/>
                    2. ${t.step2}<br/>
                    3. ${t.step3}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  `;
}

/**
 * Generate the registration confirmation email HTML (German-only)
 */
export function registrationLeadConfirmationEmail(
  data: RegistrationLeadConfirmationEmailData,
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
    <!-- Confirmation Message -->
    <tr>
      <td class="text-16 lh-26 a-center pb-25" style="font-size: 16px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; padding-bottom: 25px;">
        ${t.confirmationMessage}
      </td>
    </tr>
    <!-- Steps -->
    ${buildStepsList()}
    <!-- Timeline Note -->
    <tr>
      <td class="text-14 lh-22 a-center pb-20" style="font-size: 14px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 22px; text-align: center; padding-bottom: 20px;">
        ${t.timeline}
      </td>
    </tr>
  `;

  return buildEmailTemplate(
    {
      title: t.title,
      heading: t.heading,
      headerImage: "https://cdn-icons-png.flaticon.com/512/5610/5610944.png",
      headerImageAlt: t.title,
      content,
      footerNote: t.footerNote(company.companyEmail),
      language: "de",
    },
    company
  );
}

/**
 * Get plain text version of the registration confirmation email (German-only)
 */
export function registrationLeadConfirmationEmailPlainText(
  data: RegistrationLeadConfirmationEmailData,
  company: EmailCompanyData
): string {
  const t = translations;

  return `
${company.companyName}

${t.heading}
${"=".repeat(t.heading.length)}

${t.greeting(data.firstName)}

${t.confirmationMessage}

${t.whatHappensNext}
-----------------
1. ${t.step1}
2. ${t.step2}
3. ${t.step3}

${t.timeline}

---
${t.footerNote(company.companyEmail)}

---
${company.companyAddress || ""}
${company.companyEmail || ""}
${company.companyWebsite || ""}
  `.trim();
}

export default registrationLeadConfirmationEmail;
