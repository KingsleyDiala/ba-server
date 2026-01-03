/**
 * Password Changed Confirmation Email Template
 * Sent as confirmation after a user changes or sets their password.
 */

import { buildEmailTemplate } from "./base-template.js";
import type { EmailCompanyData, PasswordChangedEmailData } from "./types.js";

/**
 * German strings for password changed confirmation (German-only)
 */
const translations = {
  title: "Passwort geändert",
  heading: "Passwort geändert",
  description: (companyEmail: string) =>
    `Wir möchten Sie darüber informieren, dass Ihr Passwort kürzlich geändert wurde. Sollte dies nicht von Ihnen veranlasst worden sein, bitten wir Sie, uns umgehend unter <em><strong style="color: #0a3172;"><u>${companyEmail}</u></strong></em> zu kontaktieren. Andernfalls steht Ihr Konto für den nächsten Login bereit.`,
  securityNote:
    "Wenn Sie diese Änderung nicht vorgenommen haben, kontaktieren Sie uns bitte sofort.",
};

/**
 * Generate the password changed confirmation email HTML (German-only)
 */
export function passwordChangedEmail(
  _data: PasswordChangedEmailData,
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
  `;

  return buildEmailTemplate(
    {
      title: t.title,
      heading: t.heading,
      headerImage: "https://cdn-icons-png.flaticon.com/512/5617/5617976.png",
      headerImageAlt: t.title,
      content,
      language: "de",
    },
    company
  );
}

/**
 * Get plain text version of the password changed email (German-only)
 */
export function passwordChangedEmailPlainText(
  _data: PasswordChangedEmailData,
  company: EmailCompanyData
): string {
  const companyEmail = company.companyEmail || "support@example.com";

  return `
${company.companyName}

Passwort geändert
=================

Wir möchten Sie darüber informieren, dass Ihr Passwort kürzlich geändert wurde.

Sollte dies nicht von Ihnen veranlasst worden sein, bitten wir Sie, uns umgehend
unter ${companyEmail} zu kontaktieren.

Andernfalls steht Ihr Konto für den nächsten Login bereit.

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

export default passwordChangedEmail;
