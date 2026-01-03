/**
 * Email Verified Confirmation Template
 * Sent as confirmation after a student verifies their email address.
 */

import { buildEmailTemplate } from "./base-template.js";
import type { EmailCompanyData, EmailVerifiedEmailData } from "./types.js";

/**
 * German strings for email verified confirmation (German-only)
 */
const translations = {
  title: "E-Mail verifiziert",
  heading: "E-Mail verifiziert",
  description: (companyEmail: string) =>
    `Wir freuen uns, Ihnen mitzuteilen, dass Ihre E-Mail-Adresse erfolgreich verifiziert wurde. Ihr Konto ist nun vollständig aktiviert. Bei weiteren Fragen stehen wir Ihnen unter <em><strong style="color: #0a3172;"><u>${companyEmail}</u></strong></em> gerne zur Verfügung.`,
  nextSteps: "Prüfen Sie Ihren Posteingang für den Link zum Festlegen Ihres Passworts.",
};

/**
 * Generate the email verified confirmation HTML (German-only)
 */
export function emailVerifiedEmail(
  _data: EmailVerifiedEmailData,
  company: EmailCompanyData
): string {
  const t = translations;
  const companyEmail = company.companyEmail || "support@example.com";

  // Build the content section
  const content = `
    <!-- Description -->
    <tr>
      <td class="text-16 lh-26 a-center pb-25" style="font-size: 16px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; padding-bottom: 25px;">
        ${t.description(companyEmail)}
      </td>
    </tr>
    <!-- Next Steps Note -->
    <tr>
      <td class="text-14 lh-22 a-center" style="font-size: 14px; color: #0a3172; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 22px; text-align: center;">
        <strong>${t.nextSteps}</strong>
      </td>
    </tr>
  `;

  return buildEmailTemplate(
    {
      title: t.title,
      heading: t.heading,
      headerImage: "https://cdn-icons-png.flaticon.com/512/9739/9739561.png",
      headerImageAlt: t.title,
      content,
      language: "de",
    },
    company
  );
}

/**
 * Get plain text version of the email verified email (German-only)
 */
export function emailVerifiedEmailPlainText(
  _data: EmailVerifiedEmailData,
  company: EmailCompanyData
): string {
  const companyEmail = company.companyEmail || "support@example.com";

  return `
${company.companyName}

E-Mail verifiziert
==================

Wir freuen uns, Ihnen mitzuteilen, dass Ihre E-Mail-Adresse erfolgreich verifiziert wurde.
Ihr Konto ist nun vollständig aktiviert.

Bei weiteren Fragen stehen wir Ihnen unter ${companyEmail} gerne zur Verfügung.

Prüfen Sie Ihren Posteingang für den Link zum Festlegen Ihres Passworts.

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

export default emailVerifiedEmail;
