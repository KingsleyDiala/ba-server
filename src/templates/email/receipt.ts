/**
 * Receipt Email Template
 * Sent when a payment is received and a receipt (Quittung) is generated.
 */

import { buildEmailTemplate } from "./base-template.js";
import type { EmailCompanyData, ReceiptEmailData } from "./types.js";

/**
 * German strings for receipt email (informal tone - "du")
 */
const translations = {
  title: "Zahlungsbestätigung",
  heading: "Zahlung erhalten",
  greeting: (name: string) => `Hallo ${name},`,
  description: "deine Zahlung wurde erfolgreich verbucht.",
  boxTitle: "ZAHLUNG ERHALTEN",
  receiptLabel: "Quittungsnummer:",
  amountLabel: "Betrag:",
  paymentMethodLabel: "Zahlungsart:",
  dateLabel: "Datum:",
  newBalanceLabel: "Neuer Kontostand:",
  attachmentNote: "Die Quittung findest du im Anhang dieser E-Mail als PDF-Dokument.",
  questionsNote: "Bei Fragen zu dieser Zahlung erreichst du uns jederzeit.",
  closing: "Viele Grüße",
  footerNote: "Diese E-Mail wurde automatisch generiert.",
};

/**
 * Determine the balance color based on the value
 * @param balanceStr - Balance string (German format, e.g., "150,00" or "-50,00")
 * @returns Color hex code - green for positive/zero, red for negative
 */
function getBalanceColor(balanceStr: string): string {
  // Parse German number format (comma as decimal separator)
  const normalized = balanceStr.replace(/\./g, "").replace(",", ".");
  const value = parseFloat(normalized);
  return value < 0 ? "#dc3545" : "#28a745"; // Red for negative, green for positive/zero
}

/**
 * Generate the receipt email HTML
 */
export function receiptEmail(data: ReceiptEmailData, company: EmailCompanyData): string {
  const {
    recipientName,
    receiptNumber,
    amount,
    paymentMethod,
    paymentDate,
    newBalance,
    branchName,
  } = data;
  const t = translations;
  const balanceColor = getBalanceColor(newBalance);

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
    <!-- Payment Details Box (Blue) -->
    <tr>
      <td class="pb-20" style="padding-bottom: 20px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0">
          <tr>
            <td class="py-20 px-30 mpx-15" style="border-radius: 10px; border: 1px dashed #b4b4d4; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; padding-top: 20px; padding-bottom: 20px; padding-left: 30px; padding-right: 30px;" bgcolor="#f0f7ff">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <!-- Header -->
                <tr>
                  <td colspan="2" style="font-size: 16px; font-weight: bold; color: #0a3172; padding-bottom: 20px; text-align: center;">
                    ${t.boxTitle}
                  </td>
                </tr>
                <!-- Receipt Number -->
                <tr>
                  <td style="font-size: 14px; color: #6e6e6e; padding: 10px 0; white-space: nowrap;">${t.receiptLabel}</td>
                  <td style="font-size: 14px; color: #282828; font-weight: 500; padding: 10px 0; text-align: right;">${receiptNumber}</td>
                </tr>
                <!-- Amount -->
                <tr>
                  <td style="font-size: 14px; color: #6e6e6e; padding: 10px 0; white-space: nowrap;">${t.amountLabel}</td>
                  <td style="font-size: 18px; color: #0a3172; font-weight: bold; padding: 10px 0; text-align: right;">${amount} €</td>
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
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <!-- New Balance Box -->
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0">
          <tr>
            <td class="py-15 px-50 mpx-15" style="border-radius: 10px; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; text-align: center; padding-top: 15px; padding-bottom: 15px; padding-left: 50px; padding-right: 50px;" bgcolor="#f5f5f5">
              <span style="font-size: 14px; color: #6e6e6e;">${t.newBalanceLabel}</span>
              <strong style="color: ${balanceColor}; font-size: 20px; margin-left: 10px;">${newBalance} €</strong>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <!-- Attachment Note -->
    <tr>
      <td class="text-14 lh-22 a-center pb-20" style="font-size: 14px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 22px; text-align: center; padding-bottom: 20px;">
        ${t.attachmentNote}
      </td>
    </tr>
    <!-- Questions Note -->
    <tr>
      <td class="text-14 lh-22 a-center pb-20" style="font-size: 14px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 22px; text-align: center; padding-bottom: 20px;">
        ${t.questionsNote}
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
      title: `${t.title} - ${receiptNumber}`,
      heading: t.heading,
      headerImage: "https://cdn-icons-png.flaticon.com/512/4261/4261800.png",
      headerImageAlt: t.title,
      content,
      footerNote: t.footerNote,
      language: "de",
    },
    company
  );
}

/**
 * Get plain text version of the receipt email
 */
export function receiptEmailPlainText(data: ReceiptEmailData, company: EmailCompanyData): string {
  const {
    recipientName,
    receiptNumber,
    amount,
    paymentMethod,
    paymentDate,
    newBalance,
    branchName,
  } = data;
  const t = translations;

  return `
${company.companyName}

${t.title} - ${receiptNumber}
${"=".repeat(`${t.title} - ${receiptNumber}`.length)}

${t.greeting(recipientName)}

${t.description}

${t.boxTitle}
-------------------
${t.receiptLabel} ${receiptNumber}
${t.amountLabel} ${amount} €
${t.paymentMethodLabel} ${paymentMethod}
${t.dateLabel} ${paymentDate}

${t.newBalanceLabel} ${newBalance} €

${t.attachmentNote}

${t.questionsNote}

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

export default receiptEmail;
