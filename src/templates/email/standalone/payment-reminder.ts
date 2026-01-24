/**
 * Standalone Payment Reminder Email Template
 * Sent when a standalone invoice is overdue (4 severity levels).
 */

import { buildEmailTemplate } from "../base-template.js";
import type { EmailCompanyData } from "../types.js";

/**
 * Standalone payment reminder email data
 */
export interface StandalonePaymentReminderEmailData {
  /** Recipient's name (customer name) */
  recipientName: string;
  /** Invoice number (formatted) */
  invoiceNumber: string;
  /** Outstanding balance in euros (formatted, e.g., "1.250,00") */
  balanceDue: string;
  /** Due date (formatted, e.g., "15.02.2026") */
  dueDate: string;
  /** Days overdue */
  daysOverdue: number;
  /** Reminder level (1-4) */
  reminderLevel: 1 | 2 | 3 | 4;
  /** Business name */
  businessName: string;
  /** Optional payment link URL */
  paymentUrl?: string;
  /** Language for localized content */
  language?: "de" | "en";
}

/**
 * Reminder level configurations
 */
const reminderConfigs = {
  de: {
    1: {
      title: "Zahlungserinnerung",
      heading: "Freundliche Zahlungserinnerung",
      urgencyNote: "",
    },
    2: {
      title: "2. Zahlungserinnerung",
      heading: "2. Zahlungserinnerung",
      urgencyNote: "Dies ist bereits die zweite Erinnerung.",
    },
    3: {
      title: "3. Zahlungserinnerung",
      heading: "3. Zahlungserinnerung - Dringend",
      urgencyNote:
        "Dies ist die dritte und vorletzte Mahnung. Bitte handeln Sie umgehend, um weitere Maßnahmen zu vermeiden.",
    },
    4: {
      title: "Letzte Mahnung",
      heading: "Letzte Mahnung",
      urgencyNote:
        "Dies ist die letzte Mahnung. Bei Nichtzahlung behalten wir uns vor, rechtliche Schritte einzuleiten und Verzugszinsen zu berechnen.",
    },
  },
  en: {
    1: {
      title: "Payment Reminder",
      heading: "Friendly Payment Reminder",
      urgencyNote: "",
    },
    2: {
      title: "2nd Payment Reminder",
      heading: "2nd Payment Reminder",
      urgencyNote: "This is the second reminder for this invoice.",
    },
    3: {
      title: "3rd Payment Reminder",
      heading: "3rd Payment Reminder - Urgent",
      urgencyNote:
        "This is the third and final reminder before further action. Please settle this invoice immediately.",
    },
    4: {
      title: "Final Notice",
      heading: "Final Notice",
      urgencyNote:
        "This is the final notice. Failure to pay may result in legal action and late payment interest charges.",
    },
  },
} as const;

/**
 * Translations
 */
const translations = {
  de: {
    greeting: (name: string) => `Guten Tag ${name},`,
    descriptionFriendly:
      "wir möchten Sie freundlich daran erinnern, dass die folgende Rechnung noch offen ist:",
    descriptionUrgent:
      "wir müssen Sie darauf hinweisen, dass die folgende Rechnung noch nicht beglichen wurde:",
    invoiceNumberLabel: "Rechnungsnummer:",
    balanceLabel: "Offener Betrag:",
    dueDateLabel: "Fälligkeitsdatum:",
    daysOverdueLabel: "Tage überfällig:",
    payNowButton: "Jetzt bezahlen",
    alreadyPaid:
      "Sollten Sie die Zahlung bereits veranlasst haben, betrachten Sie dieses Schreiben bitte als gegenstandslos.",
    paymentRequest:
      "Andernfalls bitten wir Sie, den offenen Betrag umgehend unter Angabe der Rechnungsnummer zu überweisen.",
    closing: "Mit freundlichen Grüßen",
  },
  en: {
    greeting: (name: string) => `Dear ${name},`,
    descriptionFriendly:
      "we would like to kindly remind you that the following invoice is still outstanding:",
    descriptionUrgent: "we must inform you that the following invoice has not yet been settled:",
    invoiceNumberLabel: "Invoice Number:",
    balanceLabel: "Amount Due:",
    dueDateLabel: "Due Date:",
    daysOverdueLabel: "Days Overdue:",
    payNowButton: "Pay Now",
    alreadyPaid: "If you have already made the payment, please disregard this notice.",
    paymentRequest:
      "Otherwise, please transfer the outstanding amount immediately, referencing the invoice number.",
    closing: "Best regards",
  },
};

/**
 * Get urgency color based on reminder level
 */
function getUrgencyColor(level: 1 | 2 | 3 | 4): string {
  const colors = {
    1: "#ffc107", // Yellow
    2: "#fd7e14", // Orange
    3: "#dc3545", // Red
    4: "#721c24", // Dark red
  };
  return colors[level];
}

/**
 * Generate the standalone payment reminder email HTML
 */
export function standalonePaymentReminderEmail(
  data: StandalonePaymentReminderEmailData,
  company: EmailCompanyData
): string {
  const {
    recipientName,
    invoiceNumber,
    balanceDue,
    dueDate,
    daysOverdue,
    reminderLevel,
    businessName,
    paymentUrl,
    language = "de",
  } = data;
  const t = translations[language];
  const config = reminderConfigs[language][reminderLevel];
  const urgencyColor = getUrgencyColor(reminderLevel);

  const description = reminderLevel >= 3 ? t.descriptionUrgent : t.descriptionFriendly;

  const paymentButton = paymentUrl
    ? `
    <!-- Pay Now Button -->
    <tr>
      <td class="pb-20" style="padding-bottom: 20px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0">
          <tr>
            <td align="center">
              <table border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="border-radius: 10px; background-color: ${urgencyColor};">
                    <a href="${paymentUrl}" target="_blank" style="display: block; padding: 15px 35px; text-decoration: none; color: #ffffff; font-family: 'PT Sans', Arial, sans-serif; font-size: 16px; font-weight: bold;">
                      ${t.payNowButton}
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  `
    : "";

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
        ${description}
      </td>
    </tr>
    <!-- Invoice Number Box -->
    <tr>
      <td class="pb-10" style="padding-bottom: 10px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0">
          <tr>
            <td class="py-15 px-50 mpx-15" style="border-radius: 10px; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; text-align: center; padding-top: 15px; padding-bottom: 15px; padding-left: 50px; padding-right: 50px;" bgcolor="#f5f5f5">
              <span style="font-size: 14px; color: #6e6e6e;">${t.invoiceNumberLabel}</span>
              <strong style="color: #282828; font-size: 16px; margin-left: 10px;">${invoiceNumber}</strong>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <!-- Balance Due Box -->
    <tr>
      <td class="pb-10" style="padding-bottom: 10px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0">
          <tr>
            <td class="py-20 px-50 mpx-15" style="border-radius: 10px; border: 2px solid ${urgencyColor}; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; text-align: center; padding-top: 20px; padding-bottom: 20px; padding-left: 50px; padding-right: 50px;" bgcolor="#fff3cd">
              <span style="font-size: 14px; color: #6e6e6e;">${t.balanceLabel}</span>
              <strong style="color: ${urgencyColor}; font-size: 24px; margin-left: 10px;">${balanceDue} €</strong>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <!-- Due Date & Days Overdue -->
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0">
          <tr>
            <td class="py-15 px-50 mpx-15" style="border-radius: 10px; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; text-align: center; padding-top: 15px; padding-bottom: 15px; padding-left: 50px; padding-right: 50px;" bgcolor="#f5f5f5">
              <span style="font-size: 14px; color: #6e6e6e;">${t.dueDateLabel}</span>
              <strong style="color: #282828; font-size: 16px; margin-left: 10px;">${dueDate}</strong>
              <span style="margin-left: 20px; font-size: 14px; color: ${urgencyColor}; font-weight: bold;">(${daysOverdue} ${t.daysOverdueLabel})</span>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    ${
      config.urgencyNote
        ? `
    <!-- Urgency Note -->
    <tr>
      <td class="text-14 lh-22 a-center pb-20" style="font-size: 14px; color: ${urgencyColor}; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 22px; text-align: center; padding-bottom: 20px; font-weight: bold;">
        ${config.urgencyNote}
      </td>
    </tr>
    `
        : ""
    }
    ${paymentButton}
    <!-- Already Paid Note -->
    <tr>
      <td class="text-14 lh-22 a-center pb-15" style="font-size: 14px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 22px; text-align: center; padding-bottom: 15px;">
        ${t.alreadyPaid}
      </td>
    </tr>
    <!-- Payment Request -->
    <tr>
      <td class="text-14 lh-22 a-center pb-20" style="font-size: 14px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 22px; text-align: center; padding-bottom: 20px;">
        ${t.paymentRequest}
      </td>
    </tr>
    <!-- Closing -->
    <tr>
      <td class="text-16 lh-26 a-center" style="font-size: 16px; color: #282828; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center;">
        ${t.closing}<br /><strong>${businessName}</strong>
      </td>
    </tr>
  `;

  return buildEmailTemplate(
    {
      title: `${config.title} - ${invoiceNumber}`,
      heading: config.heading,
      headerImage: "https://cdn-icons-png.flaticon.com/512/17274/17274330.png",
      headerImageAlt: config.title,
      content,
      language,
    },
    company
  );
}

/**
 * Get plain text version of the standalone payment reminder email
 */
export function standalonePaymentReminderEmailPlainText(
  data: StandalonePaymentReminderEmailData,
  company: EmailCompanyData
): string {
  const {
    recipientName,
    invoiceNumber,
    balanceDue,
    dueDate,
    daysOverdue,
    reminderLevel,
    businessName,
    paymentUrl,
    language = "de",
  } = data;
  const t = translations[language];
  const config = reminderConfigs[language][reminderLevel];

  return `
${company.companyName}

${config.heading}
${"=".repeat(config.heading.length)}

${t.greeting(recipientName)}

${reminderLevel >= 3 ? t.descriptionUrgent : t.descriptionFriendly}

${t.invoiceNumberLabel} ${invoiceNumber}
${t.balanceLabel} ${balanceDue} €
${t.dueDateLabel} ${dueDate} (${daysOverdue} ${t.daysOverdueLabel})

${config.urgencyNote ? config.urgencyNote + "\n" : ""}
${paymentUrl ? `${t.payNowButton}: ${paymentUrl}\n` : ""}${t.alreadyPaid}

${t.paymentRequest}

${t.closing}
${businessName}

---
${company.companyAddress || ""}
${company.companyEmail || ""}
${company.companyWebsite || ""}
  `.trim();
}

export default standalonePaymentReminderEmail;
