/**
 * Datenschutz (Privacy Policy) Email Template
 * Sent to students during onboarding with a link to the privacy policy.
 */

import { buildEmailTemplate } from "./base-template.js";
import type { EmailCompanyData, DatenschutzEmailData } from "./types.js";

/**
 * German strings for datenschutz email (German-only)
 */
const translations = {
  title: "Datenschutzerklärung",
  heading: "Datenschutzerklärung",
  description:
    "Schau dir unsere Datenschutzrichtlinie an. Sie erklärt, wie wir deine Daten verwenden und schützen.",
  buttonText: "JETZT LESEN",
  note: "Bei Fragen zum Datenschutz stehen wir dir gerne zur Verfügung.",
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
 * Generate the datenschutz email HTML (German-only)
 */
export function datenschutzEmail(data: DatenschutzEmailData, company: EmailCompanyData): string {
  const { privacyPolicyUrl } = data;
  const t = translations;

  // Build the content section
  const content = `
    <!-- Description -->
    <tr>
      <td class="text-16 lh-26 a-center pb-25" style="font-size: 16px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; padding-bottom: 25px;">
        ${t.description}
      </td>
    </tr>
    <!-- Button -->
    ${buildButton(privacyPolicyUrl, t.buttonText)}
    <!-- Note -->
    <tr>
      <td class="text-14 lh-22 a-center pt-30" style="font-size: 14px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 22px; text-align: center; padding-top: 30px;">
        ${t.note}
      </td>
    </tr>
  `;

  return buildEmailTemplate(
    {
      title: t.title,
      heading: t.heading,
      headerImage: "https://cdn-icons-png.flaticon.com/512/10820/10820480.png",
      headerImageAlt: t.title,
      content,
      language: "de",
    },
    company
  );
}

/**
 * Get plain text version of the datenschutz email (German-only)
 */
export function datenschutzEmailPlainText(
  data: DatenschutzEmailData,
  company: EmailCompanyData
): string {
  const { privacyPolicyUrl } = data;
  const t = translations;

  return `
${company.companyName}

${t.heading}
${"=".repeat(t.heading.length)}

${t.description}

Datenschutzrichtlinie: ${privacyPolicyUrl}

${t.note}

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

export default datenschutzEmail;
