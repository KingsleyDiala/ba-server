/**
 * Payment Reminder Email Template
 * Sent when an invoice is overdue (4 severity levels).
 */

import { buildEmailTemplate } from "./base-template.js";
import type { EmailCompanyData, PaymentReminderEmailData } from "./types.js";

/**
 * Reminder level configurations
 */
const reminderConfigs = {
  1: {
    title: "Zahlungserinnerung",
    heading: "Freundliche Zahlungserinnerung",
    tone: "friendly",
    urgencyNote: "",
  },
  2: {
    title: "2. Zahlungserinnerung",
    heading: "2. Zahlungserinnerung",
    tone: "moderate",
    urgencyNote: "Dies ist bereits die zweite Erinnerung.",
  },
  3: {
    title: "3. Zahlungserinnerung",
    heading: "3. Zahlungserinnerung - Dringend",
    tone: "urgent",
    urgencyNote:
      "Dies ist die dritte und vorletzte Mahnung. Bitte handle umgehend, um weitere Maßnahmen zu vermeiden.",
  },
  4: {
    title: "Letzte Mahnung",
    heading: "Letzte Mahnung",
    tone: "final",
    urgencyNote:
      "Dies ist die letzte Mahnung. Bei Nichtzahlung behalten wir uns vor, keine weiteren Buchungen zu ermöglichen und rechtliche Schritte einzuleiten.",
  },
} as const;

/**
 * German strings for payment reminder email
 */
const translations = {
  greeting: (name: string) => `Hallo ${name},`,
  descriptionFriendly:
    "wir möchten dich freundlich daran erinnern, dass die folgende Rechnung noch offen ist:",
  descriptionUrgent:
    "wir müssen dich darauf hinweisen, dass die folgende Rechnung noch nicht beglichen wurde:",
  invoiceNumberLabel: "Rechnungsnummer:",
  balanceLabel: "Offener Betrag:",
  dueDateLabel: "Fälligkeitsdatum:",
  alreadyPaid:
    "Solltest du die Zahlung bereits veranlasst haben, betrachte dieses Schreiben bitte als gegenstandslos.",
  paymentRequest:
    "Andernfalls bitten wir dich, den offenen Betrag umgehend unter Angabe der Rechnungsnummer zu überweisen.",
  closing: "Viele Grüße",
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
 * Generate the payment reminder email HTML
 */
export function paymentReminderEmail(
  data: PaymentReminderEmailData,
  company: EmailCompanyData
): string {
  const { recipientName, invoiceNumber, balanceDue, dueDate, reminderLevel, branchName } = data;
  const t = translations;
  const config = reminderConfigs[reminderLevel];
  const urgencyColor = getUrgencyColor(reminderLevel);

  const description = reminderLevel >= 3 ? t.descriptionUrgent : t.descriptionFriendly;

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
    <!-- Due Date Box -->
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0">
          <tr>
            <td class="py-15 px-50 mpx-15" style="border-radius: 10px; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; text-align: center; padding-top: 15px; padding-bottom: 15px; padding-left: 50px; padding-right: 50px;" bgcolor="#f5f5f5">
              <span style="font-size: 14px; color: #6e6e6e;">${t.dueDateLabel}</span>
              <strong style="color: #282828; font-size: 16px; margin-left: 10px;">${dueDate}</strong>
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
        ${t.closing}<br /><strong>${branchName}</strong>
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
      language: "de",
    },
    company
  );
}

/**
 * Get plain text version of the payment reminder email
 */
export function paymentReminderEmailPlainText(
  data: PaymentReminderEmailData,
  company: EmailCompanyData
): string {
  const { recipientName, invoiceNumber, balanceDue, dueDate, reminderLevel, branchName } = data;
  const t = translations;
  const config = reminderConfigs[reminderLevel];

  return `
${company.companyName}

${config.heading}
${"=".repeat(config.heading.length)}

${t.greeting(recipientName)}

${reminderLevel >= 3 ? t.descriptionUrgent : t.descriptionFriendly}

${t.invoiceNumberLabel} ${invoiceNumber}
${t.balanceLabel} ${balanceDue} €
${t.dueDateLabel} ${dueDate}

${config.urgencyNote ? config.urgencyNote + "\n" : ""}
${t.alreadyPaid}

${t.paymentRequest}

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

export default paymentReminderEmail;
