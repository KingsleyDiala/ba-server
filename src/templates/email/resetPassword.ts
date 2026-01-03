/**
 * Password Reset Email Template (German-only)
 * Sent when a user requests to reset their password.
 */

import { buildEmailTemplate } from "./base-template.js";
import type { EmailCompanyData } from "./types.js";

export interface ResetPasswordEmailData {
  name: string;
  resetUrl: string;
  expiryHours?: number;
}

/**
 * German strings for password reset email
 */
const translations = {
  title: "Passwort zurücksetzen",
  heading: "Passwort zurücksetzen",
  greeting: (name: string) => `Hallo ${name},`,
  description:
    "Wir haben eine Anfrage erhalten, Ihr Passwort zurückzusetzen. Klicken Sie auf den Button unten, um ein neues Passwort festzulegen.",
  expiryNote: (hours: number) => `Der Link ist ${hours} Stunden lang gültig.`,
  buttonText: "PASSWORT ZURÜCKSETZEN",
  securityNote:
    "Falls Sie diese Anfrage nicht gestellt haben, können Sie diese E-Mail ignorieren. Ihr Passwort bleibt unverändert.",
  linkNote: "Falls der Button nicht funktioniert, kopieren Sie diesen Link in Ihren Browser:",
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
 * Generate the password reset email HTML (German-only)
 */
export function resetPasswordEmail(
  data: ResetPasswordEmailData,
  company: EmailCompanyData
): string {
  const { name, resetUrl, expiryHours = 24 } = data;
  const t = translations;

  // Build the content section
  const content = `
    <!-- Greeting -->
    <tr>
      <td class="text-16 lh-26 a-center pb-15" style="font-size: 16px; color: #282828; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; padding-bottom: 15px;">
        <strong>${t.greeting(name)}</strong>
      </td>
    </tr>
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
    ${buildButton(resetUrl, t.buttonText)}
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
      headerImage: "https://cdn-icons-png.flaticon.com/512/14674/14674407.png",
      headerImageAlt: t.title,
      content,
      footerNote: t.linkNote + " " + resetUrl,
      language: "de",
    },
    company
  );
}

/**
 * Get plain text version of the password reset email (German-only)
 */
export function resetPasswordEmailPlainText(
  data: ResetPasswordEmailData,
  company: EmailCompanyData
): string {
  const { name, resetUrl, expiryHours = 24 } = data;
  const t = translations;

  return `
${company.companyName}

${t.heading}
${"=".repeat(t.heading.length)}

${t.greeting(name)}

${t.description}

${t.expiryNote(expiryHours)}

Passwort zurücksetzen: ${resetUrl}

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

export default resetPasswordEmail;
