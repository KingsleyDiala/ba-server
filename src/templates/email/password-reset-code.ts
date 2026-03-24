/**
 * Password Reset Code Email Template
 * Renders an email with a 6-digit password reset code (mobile flow).
 * Based on the two-factor-code template pattern.
 */

import { buildEmailTemplate } from "./base-template.js";
import type { EmailCompanyData } from "./types.js";

export interface PasswordResetCodeEmailData {
  /** Recipient's first name for personalization */
  firstName: string;
  /** The 6-digit reset code */
  code: string;
  /** Code expiry time in minutes */
  expiryMinutes: number;
}

/**
 * German strings for password reset code email
 */
const translations = {
  title: "Passwort zurücksetzen",
  heading: "Passwort-Code",
  greeting: (name: string) => `Hallo ${name},`,
  description: "Verwende den folgenden Code, um dein Passwort in der App zurückzusetzen.",
  codeLabel: "CODE",
  expiryNote: (minutes: number) =>
    `Der Code ist ${minutes} Minuten lang gültig, danach musst du einen neuen anfordern.`,
  footerNote: "Überprüfe auch deinen Spam-Ordner, falls du den Code nicht erhalten hast.",
  securityNote:
    "Falls du diese Anfrage nicht gestellt hast, kannst du diese E-Mail ignorieren. Dein Passwort bleibt unverändert.",
};

/**
 * Build the code display box HTML (same pattern as 2FA template)
 */
function buildCodeBox(code: string, codeLabel: string): string {
  return `
    <tr>
      <td class="pb-30" style="padding-bottom: 30px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0">
          <tr>
            <td class="title-22 a-center py-20 px-50 mpx-15" style="border-radius: 10px; border: 1px dashed #b4b4d4; font-size: 22px; line-height: 26px; color: #282828; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; text-align: center; padding-top: 20px; padding-bottom: 20px; padding-left: 50px; padding-right: 50px;" bgcolor="#f0f7ff">
              <strong>${codeLabel} : <span style="color: #0a3172; letter-spacing: 4px; font-size: 28px;">${code}</span></strong>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  `;
}

/**
 * Generate the password reset code email HTML
 */
export function passwordResetCodeEmail(
  data: PasswordResetCodeEmailData,
  company: EmailCompanyData
): string {
  const { firstName, code, expiryMinutes } = data;
  const t = translations;

  const content = `
    <!-- Greeting -->
    <tr>
      <td class="text-16 lh-26 a-center pb-15" style="font-size: 16px; color: #282828; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; padding-bottom: 15px;">
        <strong>${t.greeting(firstName)}</strong>
      </td>
    </tr>
    <!-- Description -->
    <tr>
      <td class="text-16 lh-26 a-center pb-25" style="font-size: 16px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; padding-bottom: 25px;">
        ${t.description}
      </td>
    </tr>
    <!-- Code Box -->
    ${buildCodeBox(code, t.codeLabel)}
    <!-- Expiry Note -->
    <tr>
      <td class="text-14 lh-22 a-center pb-20" style="font-size: 14px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 22px; text-align: center; padding-bottom: 20px;">
        ${t.expiryNote(expiryMinutes)}
      </td>
    </tr>
    <!-- Security Note -->
    <tr>
      <td class="text-12 lh-20 a-center" style="font-size: 12px; color: #999999; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 20px; text-align: center;">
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
      footerNote: t.footerNote,
      language: "de",
    },
    company
  );
}

/**
 * Get plain text version of the password reset code email
 */
export function passwordResetCodeEmailPlainText(
  data: PasswordResetCodeEmailData,
  company: EmailCompanyData
): string {
  const { firstName, code, expiryMinutes } = data;
  const t = translations;

  return `
${company.companyName}

${t.heading}
${"=".repeat(t.heading.length)}

${t.greeting(firstName)}

${t.description}

${t.codeLabel}: ${code}

${t.expiryNote(expiryMinutes)}

${t.securityNote}

---
${t.footerNote}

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

export default passwordResetCodeEmail;
