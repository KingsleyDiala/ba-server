/**
 * Two-Factor Authentication Email Template
 * Renders an email with a 6-digit verification code
 */

import { buildEmailTemplate } from "./base-template.js";
import type { EmailCompanyData, TwoFactorEmailData } from "./types.js";

/**
 * Localized strings for 2FA email
 */
const translations = {
  de: {
    title: "Bestätigungscode",
    heading: "Code eingeben",
    description: "Geben Sie den 6-stelligen Code ein, den wir an Ihre E-Mail gesendet haben.",
    codeLabel: "CODE",
    expiryNote: (minutes: number) =>
      `Der Code ist ${minutes} Minuten lang gültig, danach müssen Sie einen neuen anfordern.`,
    footerNote: "Überprüfen Sie auch Ihren Spam-Ordner, falls Sie den Code nicht erhalten haben.",
    securityNote:
      "Falls Sie diese Anfrage nicht gestellt haben, können Sie diese E-Mail ignorieren.",
  },
  en: {
    title: "Verification Code",
    heading: "Enter Code",
    description: "Enter the 6-digit code we sent to your email.",
    codeLabel: "CODE",
    expiryNote: (minutes: number) =>
      `This code is valid for ${minutes} minutes. After that, you'll need to request a new one.`,
    footerNote: "Also check your spam folder if you haven't received the code.",
    securityNote: "If you didn't request this, you can safely ignore this email.",
  },
};

/**
 * Build the code display box HTML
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
 * Generate the 2FA verification email HTML
 */
export function twoFactorCodeEmail(data: TwoFactorEmailData, company: EmailCompanyData): string {
  const { code, expiryMinutes, language = "de" } = data;
  const t = translations[language];

  // Build the content section
  const content = `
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
      headerImage: "https://cdn-icons-png.flaticon.com/512/17361/17361298.png",
      headerImageAlt: t.title,
      content,
      footerNote: t.footerNote,
      language,
    },
    company
  );
}

/**
 * Get plain text version of the 2FA email for email clients that don't support HTML
 */
export function twoFactorCodeEmailPlainText(
  data: TwoFactorEmailData,
  company: EmailCompanyData
): string {
  const { code, expiryMinutes, language = "de" } = data;
  const t = translations[language];

  return `
${company.companyName}

${t.heading}
${"=".repeat(t.heading.length)}

${t.description}

${t.codeLabel}: ${code}

${t.expiryNote(expiryMinutes)}

${t.securityNote}

---
${t.footerNote}

${company.companyAddress || ""}
${company.companyEmail || ""}
${company.companyWebsite || ""}
  `.trim();
}

export default twoFactorCodeEmail;
