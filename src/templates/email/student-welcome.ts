/**
 * Student Welcome / Email Verification Template
 * Sent when a student is created to verify their email address.
 */

import { buildEmailTemplate } from "./base-template.js";
import type { EmailCompanyData, StudentWelcomeEmailData } from "./types.js";

/**
 * German strings for student welcome email (German-only)
 */
const translations = {
  title: "E-Mail verifizieren",
  heading: "E-Mail verifizieren",
  description: "Verifiziere bitte deine E-Mail-Adresse, indem du auf den Button unten klickst.",
  expiryNote: (hours: number) => `Der Link ist ${hours} Stunden lang gültig.`,
  buttonText: "VERIFIZIEREN",
  securityNote: "Falls du diese Anfrage nicht gestellt hast, kannst du diese E-Mail ignorieren.",
};

/**
 * Build the CTA button HTML
 */
function buildButton(url: string, text: string): string {
  return `
    <tr>
      <td align="center">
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
 * Generate the student welcome / email verification email HTML
 */
export function studentWelcomeEmail(
  data: StudentWelcomeEmailData,
  company: EmailCompanyData
): string {
  const { verificationUrl, expiryHours = 48 } = data;
  const t = translations;

  // Build the content section
  const content = `
    <!-- Description -->
    <tr>
      <td class="text-16 lh-26 a-center pb-25" style="font-size: 16px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; padding-bottom: 25px;">
        ${t.description}
      </td>
    </tr>
    <!-- Expiry Note -->
    <tr>
      <td class="text-14 lh-22 a-center pb-25" style="font-size: 14px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 22px; text-align: center; padding-bottom: 25px;">
        ${t.expiryNote(expiryHours)}
      </td>
    </tr>
    <!-- Button -->
    ${buildButton(verificationUrl, t.buttonText)}
    <!-- Security Note -->
    <tr>
      <td class="text-12 lh-20 a-center pt-30" style="font-size: 12px; color: #999999; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 20px; text-align: center; padding-top: 30px;">
        ${t.securityNote}
      </td>
    </tr>
  `;

  return buildEmailTemplate(
    {
      title: t.title,
      heading: t.heading,
      headerImage: "https://cdn-icons-png.flaticon.com/512/6270/6270515.png",
      headerImageAlt: t.title,
      content,
      language: "de",
    },
    company
  );
}

/**
 * Get plain text version of the student welcome email (German-only)
 */
export function studentWelcomeEmailPlainText(
  data: StudentWelcomeEmailData,
  company: EmailCompanyData
): string {
  const { verificationUrl, expiryHours = 48 } = data;
  const t = translations;

  return `
${company.companyName}

${t.heading}
${"=".repeat(t.heading.length)}

${t.description}

${t.expiryNote(expiryHours)}

Verifizierungslink: ${verificationUrl}

${t.securityNote}

---
${company.companyAddress || ""}
${company.companyEmail || ""}
${company.companyWebsite || ""}
  `.trim();
}

export default studentWelcomeEmail;
