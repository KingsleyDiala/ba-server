/**
 * Set Password Email Template
 * Sent after email verification to allow students to set their initial password.
 */

import { buildEmailTemplate } from "./base-template.js";
import type { EmailCompanyData, SetPasswordEmailData } from "./types.js";

/**
 * German strings for set password email (German-only)
 */
const translations = {
  title: "Passwort festlegen",
  heading: "Passwort festlegen",
  description:
    "Deine E-Mail-Adresse wurde erfolgreich verifiziert! Jetzt kannst du dein Passwort festlegen, um dein Konto zu aktivieren.",
  expiryNote: (hours: number) => `Der Link ist ${hours} Stunden lang gültig.`,
  buttonText: "PASSWORT FESTLEGEN",
  securityNote: "Falls du diese Anfrage nicht gestellt hast, kannst du diese E-Mail ignorieren.",
  appNote: "Nach dem Festlegen deines Passworts kannst du dich in der mobilen App anmelden.",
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
 * Generate the set password email HTML (German-only)
 */
export function setPasswordEmail(data: SetPasswordEmailData, company: EmailCompanyData): string {
  const { setPasswordUrl, expiryHours = 24 } = data;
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
    ${buildButton(setPasswordUrl, t.buttonText)}
    <!-- App Note -->
    <tr>
      <td class="text-14 lh-22 a-center pt-30" style="font-size: 14px; color: #0a3172; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 22px; text-align: center; padding-top: 30px;">
        <strong>${t.appNote}</strong>
      </td>
    </tr>
    <!-- Security Note -->
    <tr>
      <td class="text-12 lh-20 a-center pt-20" style="font-size: 12px; color: #999999; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 20px; text-align: center; padding-top: 20px;">
        ${t.securityNote}
      </td>
    </tr>
  `;

  return buildEmailTemplate(
    {
      title: t.title,
      heading: t.heading,
      headerImage: "https://cdn-icons-png.flaticon.com/512/18292/18292198.png",
      headerImageAlt: t.title,
      content,
      language: "de",
    },
    company
  );
}

/**
 * Get plain text version of the set password email (German-only)
 */
export function setPasswordEmailPlainText(
  data: SetPasswordEmailData,
  company: EmailCompanyData
): string {
  const { setPasswordUrl, expiryHours = 24 } = data;
  const t = translations;

  return `
${company.companyName}

${t.heading}
${"=".repeat(t.heading.length)}

${t.description}

${t.expiryNote(expiryHours)}

Passwort festlegen: ${setPasswordUrl}

${t.appNote}

${t.securityNote}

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

export default setPasswordEmail;
