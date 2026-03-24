/**
 * Registration Payment Link Email Template
 * Sent to the applicant after admin approves and provides a Stripe payment link.
 */

import { buildEmailTemplate } from "./base-template.js";
import { escapeHtml } from "./helpers.js";
import type { EmailCompanyData, RegistrationPaymentLinkEmailData } from "./types.js";

/**
 * German strings for registration payment link email
 */
const translations = {
  title: "Anmeldung genehmigt",
  heading: "Ihre Anmeldung wurde genehmigt!",
  greeting: (firstName: string) => `Hallo ${firstName},`,
  congratulations:
    "gute Nachrichten! Ihre Anmeldung bei unserer Fahrschule wurde geprüft und genehmigt.",
  approvedDetails: "Genehmigte Anmeldung",
  class: "Führerscheinklasse",
  branch: "Filiale",
  paymentInstructions: "Nächster Schritt: Anmeldegebühr bezahlen",
  paymentDescription:
    "Um Ihre Anmeldung abzuschließen, klicken Sie bitte auf den Button unten, um die Anmeldegebühr zu bezahlen.",
  payButton: "Jetzt bezahlen",
  afterPayment: "Was passiert nach der Zahlung?",
  afterPaymentStep1: "Ihre Zahlung wird automatisch bestätigt.",
  afterPaymentStep2: "Wir erstellen Ihr Fahrschüler-Konto.",
  afterPaymentStep3: "Sie erhalten Ihre Zugangsdaten per E-Mail.",
  securityNote:
    "Dieser Zahlungslink ist sicher und wird über Stripe abgewickelt. Ihre Zahlungsdaten werden nicht bei uns gespeichert.",
  footerNote: (companyEmail: string | null | undefined) =>
    companyEmail
      ? `Bei Fragen erreichen Sie uns unter ${companyEmail}.`
      : "Bei Fragen stehen wir Ihnen gerne zur Verfügung.",
};

/**
 * Build CTA button for payment
 */
function buildPaymentButton(url: string, text: string): string {
  return `
    <tr>
      <td align="center" class="pb-25" style="padding-bottom: 25px;">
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
 * Generate the registration payment link email HTML (German-only)
 */
export function registrationPaymentLinkEmail(
  data: RegistrationPaymentLinkEmailData,
  company: EmailCompanyData
): string {
  const t = translations;
  const firstName = escapeHtml(data.firstName);

  // Build optional approved details
  const classRow = data.className
    ? `<strong>${t.class}:</strong> ${escapeHtml(data.className)}<br/>`
    : "";
  const branchRow = data.branchName
    ? `<strong>${t.branch}:</strong> ${escapeHtml(data.branchName)}<br/>`
    : "";
  const hasDetails = data.className || data.branchName;

  const content = `
    <!-- Greeting -->
    <tr>
      <td class="text-16 lh-26 a-center pb-15" style="font-size: 16px; color: #282828; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; padding-bottom: 15px;">
        <strong>${t.greeting(firstName)}</strong>
      </td>
    </tr>
    <!-- Congratulations Message -->
    <tr>
      <td class="text-16 lh-26 a-center pb-25" style="font-size: 16px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; padding-bottom: 25px;">
        ${t.congratulations}
      </td>
    </tr>

    <!-- Approved Details Box (if class or branch available) -->
    ${
      hasDetails
        ? `
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f0fff4; border-radius: 10px; border-left: 4px solid #38a169;">
          <tr>
            <td style="padding: 20px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="font-size: 14px; font-weight: bold; color: #22543d; font-family: 'PT Sans', Arial, sans-serif; padding-bottom: 12px;">
                    ${t.approvedDetails}
                  </td>
                </tr>
                <tr>
                  <td style="font-size: 14px; color: #2f855a; font-family: 'PT Sans', Arial, sans-serif; line-height: 24px;">
                    ${classRow}
                    ${branchRow}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    `
        : ""
    }

    <!-- Payment Instructions -->
    <tr>
      <td class="text-16 lh-26 a-center pb-15" style="font-size: 16px; color: #282828; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; padding-bottom: 15px;">
        <strong>${t.paymentInstructions}</strong>
      </td>
    </tr>
    <tr>
      <td class="text-14 lh-22 a-center pb-25" style="font-size: 14px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 22px; text-align: center; padding-bottom: 25px;">
        ${t.paymentDescription}
      </td>
    </tr>

    <!-- Payment Button -->
    ${buildPaymentButton(data.paymentLinkUrl, t.payButton)}

    <!-- What Happens After Payment -->
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f0f7ff; border-radius: 10px; border-left: 4px solid #25a0d5;">
          <tr>
            <td style="padding: 20px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="font-size: 14px; font-weight: bold; color: #0a3172; font-family: 'PT Sans', Arial, sans-serif; padding-bottom: 12px;">
                    ${t.afterPayment}
                  </td>
                </tr>
                <tr>
                  <td style="font-size: 14px; color: #4a5568; font-family: 'PT Sans', Arial, sans-serif; line-height: 26px;">
                    1. ${t.afterPaymentStep1}<br/>
                    2. ${t.afterPaymentStep2}<br/>
                    3. ${t.afterPaymentStep3}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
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
 * Get plain text version of the registration payment link email (German-only)
 */
export function registrationPaymentLinkEmailPlainText(
  data: RegistrationPaymentLinkEmailData,
  company: EmailCompanyData
): string {
  const t = translations;

  const classLine = data.className ? `${t.class}: ${data.className}\n` : "";
  const branchLine = data.branchName ? `${t.branch}: ${data.branchName}\n` : "";

  return `
${company.companyName}

${t.heading}
${"=".repeat(t.heading.length)}

${t.greeting(data.firstName)}

${t.congratulations}

${classLine}${branchLine}
${t.paymentInstructions}
-----------------
${t.paymentDescription}

${t.payButton}: ${data.paymentLinkUrl}

${t.afterPayment}
-----------------
1. ${t.afterPaymentStep1}
2. ${t.afterPaymentStep2}
3. ${t.afterPaymentStep3}

${t.securityNote}

---
${t.footerNote(company.companyEmail)}

---
${company.companyAddress || ""}
${company.companyEmail || ""}
${company.companyWebsite || ""}
  `.trim();
}

export default registrationPaymentLinkEmail;
