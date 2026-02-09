/**
 * User Welcome / Email Verification Template
 * Sent when a user (admin/staff) is created to verify their email address.
 */

import { buildEmailTemplate } from "./base-template.js";
import type { EmailCompanyData, UserWelcomeEmailData } from "./types.js";

/**
 * German strings for user welcome email (German-only)
 */
const translations = {
  title: "Willkommen!",
  heading: "Willkommen!",
  welcomeMessage: "Vielen Dank für deine Registrierung. Wir freuen uns, dich im Team zu haben!",
  welcomeMessagePersonal: (name: string) =>
    `Hallo ${name}, vielen Dank für deine Registrierung. Wir freuen uns, dich im Team zu haben!`,
  verifyDescription:
    "Verifiziere bitte deine E-Mail-Adresse, indem du auf den Button unten klickst.",
  expiryNote: (hours: number) => `Der Link ist ${hours} Stunden lang gültig.`,
  buttonText: "E-MAIL VERIFIZIEREN",
  securityNote: "Falls du diese Anfrage nicht gestellt hast, kannst du diese E-Mail ignorieren.",
  // What's Next section
  whatsNextHeading: "Was kommt als Nächstes?",
  step1Title: "E-Mail verifizieren",
  step1Description: "Klicke auf den Button oben, um deine E-Mail-Adresse zu bestätigen.",
  step2Title: "Passwort festlegen",
  step2Description: "Nach der Verifizierung erhältst du einen Link, um dein Passwort zu setzen.",
  step3Title: "Loslegen",
  step3Description: "Melde dich mit deinen neuen Zugangsdaten im Admin-Panel an.",
};

/**
 * Flaticon icons for What's Next section
 */
const whatsNextIcons = {
  verifyEmail: "https://cdn-icons-png.flaticon.com/512/9512/9512757.png",
  setPassword: "https://cdn-icons-png.flaticon.com/512/6195/6195699.png",
  getStarted: "https://cdn-icons-png.flaticon.com/512/18307/18307207.png",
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
 * Build a single step item for What's Next section
 */
function buildStepItem(
  stepNumber: number,
  icon: string,
  title: string,
  description: string
): string {
  return `
    <td style="padding: 10px; text-align: center; vertical-align: top; width: 33%;">
      <table width="100%" border="0" cellspacing="0" cellpadding="0">
        <tr>
          <td align="center" style="padding-bottom: 10px;">
            <div style="width: 50px; height: 50px; border-radius: 50%; background: linear-gradient(135deg, #25a0d5 0%, #0a3172 100%); display: inline-block; line-height: 50px; text-align: center;">
              <img src="${icon}" width="28" height="28" alt="Schritt ${stepNumber}" style="vertical-align: middle; filter: brightness(0) invert(1);" />
            </div>
          </td>
        </tr>
        <tr>
          <td class="text-14" style="font-size: 14px; font-weight: bold; color: #282828; font-family: 'PT Sans', Arial, sans-serif; text-align: center; padding-bottom: 5px;">
            ${title}
          </td>
        </tr>
        <tr>
          <td class="text-12" style="font-size: 12px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; text-align: center; line-height: 18px;">
            ${description}
          </td>
        </tr>
      </table>
    </td>
  `;
}

/**
 * Build the What's Next section HTML
 */
function buildWhatsNextSection(): string {
  const t = translations;

  return `
    <!-- What's Next Section -->
    <tr>
      <td class="pt-40" style="padding-top: 40px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0">
          <!-- Divider -->
          <tr>
            <td style="padding: 20px 0;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="border-top: 1px solid #e0e0e0;"></td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- Heading -->
          <tr>
            <td class="title-24 a-center pb-20" style="font-size: 24px; line-height: 28px; color: #282828; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; text-align: center; padding-bottom: 20px;">
              <strong>${t.whatsNextHeading}</strong>
            </td>
          </tr>
          <!-- Steps -->
          <tr>
            <td>
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  ${buildStepItem(1, whatsNextIcons.verifyEmail, t.step1Title, t.step1Description)}
                  ${buildStepItem(2, whatsNextIcons.setPassword, t.step2Title, t.step2Description)}
                  ${buildStepItem(3, whatsNextIcons.getStarted, t.step3Title, t.step3Description)}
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
 * Generate the user welcome / email verification email HTML
 */
export function userWelcomeEmail(data: UserWelcomeEmailData, company: EmailCompanyData): string {
  const { firstName, verificationUrl, expiryHours = 48 } = data;
  const t = translations;

  // Build the content section
  const content = `
    <!-- Welcome Message -->
    <tr>
      <td class="text-16 lh-26 a-center pb-25" style="font-size: 16px; color: #282828; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; padding-bottom: 25px;">
        ${firstName ? t.welcomeMessagePersonal(firstName) : t.welcomeMessage}
      </td>
    </tr>
    <!-- Verification Description -->
    <tr>
      <td class="text-16 lh-26 a-center pb-15" style="font-size: 16px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; padding-bottom: 15px;">
        ${t.verifyDescription}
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
      <td class="text-12 lh-20 a-center pt-20" style="font-size: 12px; color: #999999; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 20px; text-align: center; padding-top: 20px;">
        ${t.securityNote}
      </td>
    </tr>
    <!-- What's Next Section -->
    ${buildWhatsNextSection()}
  `;

  return buildEmailTemplate(
    {
      title: t.title,
      heading: t.heading,
      headerImage: "https://cdn-icons-png.flaticon.com/512/4087/4087172.png",
      headerImageAlt: t.title,
      content,
      language: "de",
    },
    company
  );
}

/**
 * Get plain text version of the user welcome email (German-only)
 */
export function userWelcomeEmailPlainText(
  data: UserWelcomeEmailData,
  company: EmailCompanyData
): string {
  const { firstName, verificationUrl, expiryHours = 48 } = data;
  const t = translations;

  return `
${company.companyName}

${t.heading}
${"=".repeat(t.heading.length)}

${firstName ? t.welcomeMessagePersonal(firstName) : t.welcomeMessage}

${t.verifyDescription}

${t.expiryNote(expiryHours)}

Verifizierungslink: ${verificationUrl}

${t.securityNote}

---

${t.whatsNextHeading}
${"─".repeat(t.whatsNextHeading.length)}

1. ${t.step1Title}
   ${t.step1Description}

2. ${t.step2Title}
   ${t.step2Description}

3. ${t.step3Title}
   ${t.step3Description}

---
${company.companyAddress || ""}
${company.companyEmail || ""}
${company.companyWebsite || ""}
  `.trim();
}

export default userWelcomeEmail;
