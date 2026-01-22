/**
 * Payment Failed Email Template
 * Sent when a payment fails (e.g., SEPA insufficient funds, card declined).
 */

import { buildEmailTemplate } from "./base-template.js";
import type { EmailCompanyData, PaymentFailedEmailData } from "./types.js";

/**
 * German strings for payment failed email (informal tone - "du")
 */
const translations = {
  title: "Zahlung fehlgeschlagen",
  heading: "Zahlung konnte nicht verarbeitet werden",
  greeting: (name: string) => `Hallo ${name},`,
  description:
    "leider konnte deine Zahlung nicht verarbeitet werden. Bitte überprüfe deine Zahlungsangaben und versuche es erneut.",
  boxTitle: "ZAHLUNGSDETAILS",
  amountLabel: "Betrag:",
  paymentMethodLabel: "Zahlungsart:",
  dateLabel: "Datum:",
  reasonLabel: "Grund:",
  actionRequired: "Was du tun kannst:",
  actionSteps: [
    "Überprüfe, ob dein Konto ausreichend gedeckt ist",
    "Stelle sicher, dass deine Zahlungsdaten korrekt sind",
    "Versuche die Zahlung erneut über die App durchzuführen",
  ],
  helpNote: "Falls du Fragen hast oder Hilfe benötigst, erreichst du uns jederzeit.",
  closing: "Viele Grüße",
  footerNote: "Diese E-Mail wurde automatisch generiert.",
};

/**
 * Map Stripe error codes to German-friendly error messages
 */
function getErrorMessage(errorCode: string | null): string {
  const errorMessages: Record<string, string> = {
    insufficient_funds: "Unzureichende Deckung auf dem Konto",
    card_declined: "Karte wurde abgelehnt",
    expired_card: "Karte ist abgelaufen",
    incorrect_cvc: "Ungültige Prüfnummer (CVC)",
    processing_error: "Verarbeitungsfehler - bitte erneut versuchen",
    authentication_required: "Zusätzliche Authentifizierung erforderlich",
    generic_decline: "Zahlung wurde abgelehnt",
    lost_card: "Karte wurde als verloren gemeldet",
    stolen_card: "Karte wurde als gestohlen gemeldet",
    bank_account_unusable: "Bankkonto konnte nicht verwendet werden",
    debit_not_authorized: "Lastschrift wurde nicht autorisiert",
    payment_failed: "Zahlung konnte nicht verarbeitet werden",
  };

  return errorMessages[errorCode || "payment_failed"] || "Zahlung konnte nicht verarbeitet werden";
}

/**
 * Generate the payment failed email HTML
 */
export function paymentFailedEmail(
  data: PaymentFailedEmailData,
  company: EmailCompanyData
): string {
  const { recipientName, amount, paymentMethod, paymentDate, errorCode, branchName } = data;
  const t = translations;
  const errorMessage = getErrorMessage(errorCode);

  const actionStepsHtml = t.actionSteps
    .map(
      step => `
    <tr>
      <td style="font-size: 14px; color: #282828; padding: 8px 0; padding-left: 20px;">
        • ${step}
      </td>
    </tr>
  `
    )
    .join("");

  const content = `
    <!-- Greeting -->
    <tr>
      <td class="text-16 lh-26 a-center pb-15" style="font-size: 16px; color: #282828; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; padding-bottom: 15px;">
        ${t.greeting(recipientName)}
      </td>
    </tr>
    <!-- Description -->
    <tr>
      <td class="text-16 lh-26 a-center pb-25" style="font-size: 16px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; padding-bottom: 25px;">
        ${t.description}
      </td>
    </tr>
    <!-- Payment Details Box (Red/Warning) -->
    <tr>
      <td class="pb-20" style="padding-bottom: 20px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0">
          <tr>
            <td class="py-20 px-30 mpx-15" style="border-radius: 10px; border: 1px dashed #f5c6cb; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; padding-top: 20px; padding-bottom: 20px; padding-left: 30px; padding-right: 30px;" bgcolor="#fff5f5">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <!-- Header -->
                <tr>
                  <td colspan="2" style="font-size: 16px; font-weight: bold; color: #dc3545; padding-bottom: 20px; text-align: center;">
                    ${t.boxTitle}
                  </td>
                </tr>
                <!-- Amount -->
                <tr>
                  <td style="font-size: 14px; color: #6e6e6e; padding: 10px 0; white-space: nowrap;">${t.amountLabel}</td>
                  <td style="font-size: 18px; color: #dc3545; font-weight: bold; padding: 10px 0; text-align: right;">${amount} €</td>
                </tr>
                <!-- Payment Method -->
                <tr>
                  <td style="font-size: 14px; color: #6e6e6e; padding: 10px 0; white-space: nowrap;">${t.paymentMethodLabel}</td>
                  <td style="font-size: 14px; color: #282828; font-weight: 500; padding: 10px 0; text-align: right;">${paymentMethod}</td>
                </tr>
                <!-- Date -->
                <tr>
                  <td style="font-size: 14px; color: #6e6e6e; padding: 10px 0; white-space: nowrap;">${t.dateLabel}</td>
                  <td style="font-size: 14px; color: #282828; font-weight: 500; padding: 10px 0; text-align: right;">${paymentDate}</td>
                </tr>
                <!-- Reason -->
                <tr>
                  <td style="font-size: 14px; color: #6e6e6e; padding: 10px 0; white-space: nowrap;">${t.reasonLabel}</td>
                  <td style="font-size: 14px; color: #dc3545; font-weight: 500; padding: 10px 0; text-align: right;">${errorMessage}</td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <!-- Action Required Box -->
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0">
          <tr>
            <td class="py-15 px-30 mpx-15" style="border-radius: 10px; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; padding-top: 15px; padding-bottom: 15px; padding-left: 30px; padding-right: 30px;" bgcolor="#f5f5f5">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="font-size: 14px; font-weight: bold; color: #282828; padding-bottom: 15px;">
                    ${t.actionRequired}
                  </td>
                </tr>
                ${actionStepsHtml}
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <!-- Help Note -->
    <tr>
      <td class="text-14 lh-22 a-center pb-20" style="font-size: 14px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 22px; text-align: center; padding-bottom: 20px;">
        ${t.helpNote}
      </td>
    </tr>
    <!-- Closing -->
    <tr>
      <td class="text-16 lh-26 a-center" style="font-size: 16px; color: #282828; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center;">
        ${t.closing}<br /><strong>${branchName}</strong>
      </td>
    </tr>
  `;

  return buildEmailTemplate(
    {
      title: t.title,
      heading: t.heading,
      headerImage: "https://cdn-icons-png.flaticon.com/512/753/753345.png", // Warning/error icon
      headerImageAlt: t.title,
      content,
      footerNote: t.footerNote,
      language: "de",
    },
    company
  );
}

/**
 * Get plain text version of the payment failed email
 */
export function paymentFailedEmailPlainText(
  data: PaymentFailedEmailData,
  company: EmailCompanyData
): string {
  const { recipientName, amount, paymentMethod, paymentDate, errorCode, branchName } = data;
  const t = translations;
  const errorMessage = getErrorMessage(errorCode);

  const actionStepsText = t.actionSteps.map(step => `  • ${step}`).join("\n");

  return `
${company.companyName}

${t.title}
${"=".repeat(t.title.length)}

${t.greeting(recipientName)}

${t.description}

${t.boxTitle}
-------------------
${t.amountLabel} ${amount} €
${t.paymentMethodLabel} ${paymentMethod}
${t.dateLabel} ${paymentDate}
${t.reasonLabel} ${errorMessage}

${t.actionRequired}
${actionStepsText}

${t.helpNote}

${t.closing}
${branchName}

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

export default paymentFailedEmail;
