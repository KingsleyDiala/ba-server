/**
 * Consolidated Payment Reminder Email Template
 * Sends ONE email per recipient with ALL their overdue invoices.
 * For benefactors, invoices are grouped by student.
 */

import { buildEmailTemplate } from "./base-template.js";
import type {
  EmailCompanyData,
  ConsolidatedReminderEmailData,
  InvoiceSummaryData,
} from "./types.js";

/**
 * Reminder level configurations
 */
const reminderConfigs = {
  1: {
    title: "Zahlungserinnerung",
    heading: "Zahlungserinnerung",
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
      "Dies ist die dritte und vorletzte Mahnung. Bitte handeln Sie umgehend, um weitere Maßnahmen zu vermeiden.",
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
 * German strings for consolidated payment reminder email
 */
const translations = {
  // Student (informal "du")
  student: {
    greeting: (name: string) => `Hallo ${name},`,
    descriptionFriendly: (count: number) =>
      count === 1
        ? "wir möchten dich freundlich daran erinnern, dass die folgende Rechnung noch offen ist:"
        : `wir möchten dich freundlich daran erinnern, dass die folgenden ${count} Rechnungen noch offen sind:`,
    descriptionUrgent: (count: number) =>
      count === 1
        ? "wir müssen dich darauf hinweisen, dass die folgende Rechnung noch nicht beglichen wurde:"
        : `wir müssen dich darauf hinweisen, dass die folgenden ${count} Rechnungen noch nicht beglichen wurden:`,
  },
  // Benefactor (formal "Sie")
  benefactor: {
    greeting: (name: string) => `Sehr geehrte/r ${name},`,
    descriptionFriendly: (count: number) =>
      count === 1
        ? "wir möchten Sie freundlich daran erinnern, dass die folgende Rechnung für von Ihnen betreute Fahrschüler noch offen ist:"
        : `wir möchten Sie freundlich daran erinnern, dass die folgenden ${count} Rechnungen für von Ihnen betreute Fahrschüler noch offen sind:`,
    descriptionUrgent: (count: number) =>
      count === 1
        ? "wir müssen Sie darauf hinweisen, dass die folgende Rechnung noch nicht beglichen wurde:"
        : `wir müssen Sie darauf hinweisen, dass die folgenden ${count} Rechnungen noch nicht beglichen wurden:`,
  },
  // Common
  tableHeaders: {
    invoiceNumber: "Rechnungsnr.",
    issueDate: "Ausgestellt",
    dueDate: "Fällig am",
    amount: "Offen",
    daysOverdue: "Überfällig",
  },
  studentLabel: "Schüler",
  subtotalLabel: "Zwischensumme",
  totalLabel: "GESAMTBETRAG",
  daysLabel: (days: number) => (days === 1 ? "1 Tag" : `${days} Tage`),
  alreadyPaidStudent:
    "Solltest du die Zahlung bereits veranlasst haben, betrachte dieses Schreiben bitte als gegenstandslos.",
  alreadyPaidBenefactor:
    "Sollten Sie die Zahlung bereits veranlasst haben, betrachten Sie dieses Schreiben bitte als gegenstandslos.",
  paymentRequestStudent:
    "Andernfalls bitten wir dich, den offenen Betrag umgehend unter Angabe der Rechnungsnummer(n) zu überweisen.",
  paymentRequestBenefactor:
    "Andernfalls bitten wir Sie, den offenen Betrag umgehend unter Angabe der Rechnungsnummer(n) zu überweisen.",
  closingStudent: "Viele Grüße",
  closingBenefactor: "Mit freundlichen Grüßen",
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
 * Render a single invoice row in the table
 */
function renderInvoiceRow(invoice: InvoiceSummaryData, urgencyColor: string): string {
  return `
    <tr>
      <td style="padding: 12px 8px; border-bottom: 1px solid #e0e0e0; font-size: 14px; font-family: 'PT Sans', Arial, sans-serif;">
        <strong>${invoice.invoiceNumber}</strong>
      </td>
      <td style="padding: 12px 8px; border-bottom: 1px solid #e0e0e0; font-size: 14px; font-family: 'PT Sans', Arial, sans-serif; text-align: center;">
        ${invoice.issueDate}
      </td>
      <td style="padding: 12px 8px; border-bottom: 1px solid #e0e0e0; font-size: 14px; font-family: 'PT Sans', Arial, sans-serif; text-align: center;">
        ${invoice.dueDate}
      </td>
      <td style="padding: 12px 8px; border-bottom: 1px solid #e0e0e0; font-size: 14px; font-family: 'PT Sans', Arial, sans-serif; text-align: right;">
        <strong>${invoice.balanceDue}</strong>
      </td>
      <td style="padding: 12px 8px; border-bottom: 1px solid #e0e0e0; font-size: 14px; font-family: 'PT Sans', Arial, sans-serif; text-align: right; color: ${urgencyColor};">
        ${translations.daysLabel(invoice.daysOverdue)}
      </td>
    </tr>
  `;
}

/**
 * Render the invoice table for direct students
 */
function renderStudentInvoiceTable(invoices: InvoiceSummaryData[], urgencyColor: string): string {
  const t = translations.tableHeaders;

  return `
    <table width="100%" border="0" cellspacing="0" cellpadding="0" style="border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden;">
      <thead>
        <tr style="background-color: #f5f5f5;">
          <th style="padding: 12px 8px; text-align: left; font-size: 12px; font-family: 'PT Sans', Arial, sans-serif; color: #6e6e6e; font-weight: 600;">${t.invoiceNumber}</th>
          <th style="padding: 12px 8px; text-align: center; font-size: 12px; font-family: 'PT Sans', Arial, sans-serif; color: #6e6e6e; font-weight: 600;">${t.issueDate}</th>
          <th style="padding: 12px 8px; text-align: center; font-size: 12px; font-family: 'PT Sans', Arial, sans-serif; color: #6e6e6e; font-weight: 600;">${t.dueDate}</th>
          <th style="padding: 12px 8px; text-align: right; font-size: 12px; font-family: 'PT Sans', Arial, sans-serif; color: #6e6e6e; font-weight: 600;">${t.amount}</th>
          <th style="padding: 12px 8px; text-align: right; font-size: 12px; font-family: 'PT Sans', Arial, sans-serif; color: #6e6e6e; font-weight: 600;">${t.daysOverdue}</th>
        </tr>
      </thead>
      <tbody>
        ${invoices.map(inv => renderInvoiceRow(inv, urgencyColor)).join("")}
      </tbody>
    </table>
  `;
}

/**
 * Render invoices grouped by student for benefactors
 */
function renderBenefactorInvoiceGroups(
  data: ConsolidatedReminderEmailData,
  urgencyColor: string
): string {
  if (!data.studentGroups || data.studentGroups.length === 0) {
    return "";
  }

  const t = translations.tableHeaders;

  return data.studentGroups
    .map(
      group => `
      <!-- Student Group Header -->
      <tr>
        <td style="padding: 20px 0 10px 0;">
          <table width="100%" border="0" cellspacing="0" cellpadding="0">
            <tr>
              <td style="background-color: #0a3172; padding: 10px 15px; border-radius: 6px 6px 0 0;">
                <span style="font-size: 14px; font-family: 'PT Sans', Arial, sans-serif; color: #ffffff; font-weight: 600;">
                  ${translations.studentLabel}: ${group.studentName}
                </span>
              </td>
            </tr>
          </table>
        </td>
      </tr>
      <!-- Invoice Table for Student -->
      <tr>
        <td style="padding-bottom: 5px;">
          <table width="100%" border="0" cellspacing="0" cellpadding="0" style="border: 1px solid #e0e0e0; border-top: none; border-radius: 0 0 6px 6px; overflow: hidden;">
            <thead>
              <tr style="background-color: #f9f9f9;">
                <th style="padding: 10px 8px; text-align: left; font-size: 11px; font-family: 'PT Sans', Arial, sans-serif; color: #6e6e6e; font-weight: 600;">${t.invoiceNumber}</th>
                <th style="padding: 10px 8px; text-align: center; font-size: 11px; font-family: 'PT Sans', Arial, sans-serif; color: #6e6e6e; font-weight: 600;">${t.issueDate}</th>
                <th style="padding: 10px 8px; text-align: center; font-size: 11px; font-family: 'PT Sans', Arial, sans-serif; color: #6e6e6e; font-weight: 600;">${t.dueDate}</th>
                <th style="padding: 10px 8px; text-align: right; font-size: 11px; font-family: 'PT Sans', Arial, sans-serif; color: #6e6e6e; font-weight: 600;">${t.amount}</th>
                <th style="padding: 10px 8px; text-align: right; font-size: 11px; font-family: 'PT Sans', Arial, sans-serif; color: #6e6e6e; font-weight: 600;">${t.daysOverdue}</th>
              </tr>
            </thead>
            <tbody>
              ${group.invoices.map(inv => renderInvoiceRow(inv, urgencyColor)).join("")}
            </tbody>
          </table>
        </td>
      </tr>
      <!-- Subtotal Row -->
      <tr>
        <td style="padding-bottom: 15px;">
          <table width="100%" border="0" cellspacing="0" cellpadding="0">
            <tr>
              <td style="text-align: right; padding: 8px 15px; background-color: #f5f5f5; border-radius: 4px;">
                <span style="font-size: 13px; font-family: 'PT Sans', Arial, sans-serif; color: #6e6e6e;">${translations.subtotalLabel}:</span>
                <strong style="font-size: 14px; font-family: 'PT Sans', Arial, sans-serif; color: #282828; margin-left: 10px;">${group.subtotal}</strong>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    `
    )
    .join("");
}

/**
 * Generate the consolidated payment reminder email HTML
 */
export function consolidatedPaymentReminderEmail(
  data: ConsolidatedReminderEmailData,
  company: EmailCompanyData
): string {
  const {
    recipientType,
    recipientName,
    totalOutstanding,
    invoiceCount,
    reminderLevel,
    branchName,
    invoices,
    studentGroups,
  } = data;

  const config = reminderConfigs[reminderLevel];
  const urgencyColor = getUrgencyColor(reminderLevel);
  const t = recipientType === "student" ? translations.student : translations.benefactor;

  const description =
    reminderLevel >= 3 ? t.descriptionUrgent(invoiceCount) : t.descriptionFriendly(invoiceCount);

  const alreadyPaid =
    recipientType === "student"
      ? translations.alreadyPaidStudent
      : translations.alreadyPaidBenefactor;

  const paymentRequest =
    recipientType === "student"
      ? translations.paymentRequestStudent
      : translations.paymentRequestBenefactor;

  const closing =
    recipientType === "student" ? translations.closingStudent : translations.closingBenefactor;

  // Build the invoice content based on recipient type
  let invoiceContent = "";

  if (recipientType === "student" && invoices && invoices.length > 0) {
    // Direct student: flat table
    invoiceContent = `
      <tr>
        <td class="pb-20" style="padding-bottom: 20px;">
          ${renderStudentInvoiceTable(invoices, urgencyColor)}
        </td>
      </tr>
    `;
  } else if (recipientType === "benefactor" && studentGroups && studentGroups.length > 0) {
    // Benefactor: grouped by student
    invoiceContent = renderBenefactorInvoiceGroups(data, urgencyColor);
  }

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
    <!-- Invoice Summary Count -->
    <tr>
      <td class="pb-15" style="padding-bottom: 15px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0">
          <tr>
            <td class="py-10 px-20" style="border-radius: 8px; font-family: 'PT Sans', Arial, sans-serif; text-align: center; padding: 10px 20px; background-color: #f0f0f0;">
              <span style="font-size: 14px; color: #6e6e6e;">Anzahl offener Rechnungen:</span>
              <strong style="color: #282828; font-size: 16px; margin-left: 8px;">${invoiceCount}</strong>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <!-- Invoice Tables -->
    ${invoiceContent}
    <!-- Total Amount Box -->
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0">
          <tr>
            <td class="py-20 px-30" style="border-radius: 10px; border: 2px solid ${urgencyColor}; font-family: 'PT Sans', Arial, sans-serif; text-align: center; padding: 20px 30px;" bgcolor="#fff3cd">
              <span style="font-size: 14px; color: #6e6e6e;">${translations.totalLabel}:</span>
              <strong style="color: ${urgencyColor}; font-size: 28px; margin-left: 15px;">${totalOutstanding}</strong>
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
        ${alreadyPaid}
      </td>
    </tr>
    <!-- Payment Request -->
    <tr>
      <td class="text-14 lh-22 a-center pb-20" style="font-size: 14px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 22px; text-align: center; padding-bottom: 20px;">
        ${paymentRequest}
      </td>
    </tr>
    <!-- Closing -->
    <tr>
      <td class="text-16 lh-26 a-center" style="font-size: 16px; color: #282828; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center;">
        ${closing}<br /><strong>${branchName}</strong>
      </td>
    </tr>
  `;

  return buildEmailTemplate(
    {
      title: `${config.title} - ${invoiceCount} ${invoiceCount === 1 ? "Rechnung" : "Rechnungen"}`,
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
 * Get plain text version of the consolidated payment reminder email
 */
export function consolidatedPaymentReminderEmailPlainText(
  data: ConsolidatedReminderEmailData,
  company: EmailCompanyData
): string {
  const {
    recipientType,
    recipientName,
    totalOutstanding,
    invoiceCount,
    reminderLevel,
    branchName,
    invoices,
    studentGroups,
  } = data;

  const config = reminderConfigs[reminderLevel];
  const t = recipientType === "student" ? translations.student : translations.benefactor;

  const description =
    reminderLevel >= 3 ? t.descriptionUrgent(invoiceCount) : t.descriptionFriendly(invoiceCount);

  const alreadyPaid =
    recipientType === "student"
      ? translations.alreadyPaidStudent
      : translations.alreadyPaidBenefactor;

  const paymentRequest =
    recipientType === "student"
      ? translations.paymentRequestStudent
      : translations.paymentRequestBenefactor;

  const closing =
    recipientType === "student" ? translations.closingStudent : translations.closingBenefactor;

  // Build invoice list
  let invoiceList = "";

  if (recipientType === "student" && invoices && invoices.length > 0) {
    invoiceList = invoices
      .map(
        inv =>
          `  - ${inv.invoiceNumber} | Fällig: ${inv.dueDate} | Offen: ${inv.balanceDue} | ${translations.daysLabel(inv.daysOverdue)} überfällig`
      )
      .join("\n");
  } else if (recipientType === "benefactor" && studentGroups && studentGroups.length > 0) {
    invoiceList = studentGroups
      .map(group => {
        const studentInvoices = group.invoices
          .map(
            inv =>
              `    - ${inv.invoiceNumber} | Fällig: ${inv.dueDate} | ${inv.balanceDue} | ${translations.daysLabel(inv.daysOverdue)} überfällig`
          )
          .join("\n");
        return `\n${translations.studentLabel}: ${group.studentName}\n${studentInvoices}\n  ${translations.subtotalLabel}: ${group.subtotal}`;
      })
      .join("\n");
  }

  return `
${company.companyName}

${config.heading}
${"=".repeat(config.heading.length)}

${t.greeting(recipientName)}

${description}

Anzahl offener Rechnungen: ${invoiceCount}

${invoiceList}

${translations.totalLabel}: ${totalOutstanding}

${config.urgencyNote ? config.urgencyNote + "\n" : ""}
${alreadyPaid}

${paymentRequest}

${closing}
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

export default consolidatedPaymentReminderEmail;
