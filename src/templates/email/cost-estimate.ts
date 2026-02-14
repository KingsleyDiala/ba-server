/**
 * Cost Estimate (Kostenvoranschlag) Email Template
 * Sent when a cost estimate is generated and emailed to a recipient.
 */

import { buildEmailTemplate } from "./base-template.js";
import type { EmailCompanyData, CostEstimateEmailData } from "./types.js";

/**
 * German strings for cost estimate email
 */
const translations = {
  de: {
    title: "Kostenvoranschlag",
    heading: "Ihr Kostenvoranschlag",
    greeting: (name: string) => `Guten Tag ${name},`,
    description: (estimateNumber: string) =>
      `anbei erhalten Sie Ihren Kostenvoranschlag <strong>${estimateNumber}</strong>.`,
    classLabel: "Führerscheinklasse:",
    amountLabel: "Geschätzter Gesamtbetrag:",
    validUntilLabel: "Gültig bis:",
    attachmentNote: "Den Kostenvoranschlag finden Sie im Anhang dieser E-Mail als PDF-Dokument.",
    disclaimerNote:
      "Dieser Kostenvoranschlag ist unverbindlich. Die tatsächlichen Kosten können je nach individuellem Ausbildungsverlauf abweichen.",
    questionsNote: "Bei Fragen zu diesem Kostenvoranschlag stehen wir Ihnen gerne zur Verfügung.",
    closing: "Mit freundlichen Grüßen",
    footerNote: "Diese E-Mail wurde automatisch generiert.",
  },
  en: {
    title: "Cost Estimate",
    heading: "Your Cost Estimate",
    greeting: (name: string) => `Dear ${name},`,
    description: (estimateNumber: string) =>
      `please find attached your cost estimate <strong>${estimateNumber}</strong>.`,
    classLabel: "License class:",
    amountLabel: "Estimated total:",
    validUntilLabel: "Valid until:",
    attachmentNote: "The cost estimate is attached to this email as a PDF document.",
    disclaimerNote:
      "This cost estimate is non-binding. Actual costs may vary depending on individual training progress.",
    questionsNote:
      "If you have any questions about this cost estimate, please don't hesitate to contact us.",
    closing: "Best regards",
    footerNote: "This email was generated automatically.",
  },
};

/**
 * Generate the cost estimate email HTML
 */
export function costEstimateEmail(data: CostEstimateEmailData, company: EmailCompanyData): string {
  const {
    recipientName,
    estimateNumber,
    totalAmount,
    className,
    validUntil,
    branchName,
    customMessage,
    language = "de",
  } = data;
  const t = translations[language];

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
        ${t.description(estimateNumber)}
      </td>
    </tr>
    ${
      customMessage
        ? `<!-- Custom Message -->
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0">
          <tr>
            <td class="py-20 px-30 mpx-15" style="border-radius: 10px; border-left: 4px solid #0a3172; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; text-align: left; padding: 20px 30px; line-height: 24px;" bgcolor="#f8fafc">
              <span style="font-size: 15px; color: #374151; white-space: pre-wrap;">${customMessage}</span>
            </td>
          </tr>
        </table>
      </td>
    </tr>`
        : ""
    }
    <!-- Class Info Box -->
    <tr>
      <td class="pb-15" style="padding-bottom: 15px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0">
          <tr>
            <td class="py-15 px-50 mpx-15" style="border-radius: 10px; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; text-align: center; padding-top: 15px; padding-bottom: 15px; padding-left: 50px; padding-right: 50px;" bgcolor="#f5f5f5">
              <span style="font-size: 14px; color: #6e6e6e;">${t.classLabel}</span>
              <strong style="color: #282828; font-size: 16px; margin-left: 10px;">${className}</strong>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <!-- Amount Box -->
    <tr>
      <td class="pb-15" style="padding-bottom: 15px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0">
          <tr>
            <td class="py-20 px-50 mpx-15" style="border-radius: 10px; border: 1px dashed #b4b4d4; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; text-align: center; padding-top: 20px; padding-bottom: 20px; padding-left: 50px; padding-right: 50px;" bgcolor="#f0f7ff">
              <span style="font-size: 14px; color: #6e6e6e;">${t.amountLabel}</span>
              <strong style="color: #0a3172; font-size: 24px; margin-left: 10px;">${totalAmount} &euro;</strong>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <!-- Valid Until Box -->
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0">
          <tr>
            <td class="py-15 px-50 mpx-15" style="border-radius: 10px; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; text-align: center; padding-top: 15px; padding-bottom: 15px; padding-left: 50px; padding-right: 50px;" bgcolor="#fff8e6">
              <span style="font-size: 14px; color: #6e6e6e;">${t.validUntilLabel}</span>
              <strong style="color: #8b6914; font-size: 16px; margin-left: 10px;">${validUntil}</strong>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <!-- Attachment Note -->
    <tr>
      <td class="text-14 lh-22 a-center pb-15" style="font-size: 14px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 22px; text-align: center; padding-bottom: 15px;">
        ${t.attachmentNote}
      </td>
    </tr>
    <!-- Disclaimer Note -->
    <tr>
      <td class="text-14 lh-22 a-center pb-15" style="font-size: 14px; color: #888888; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 22px; text-align: center; padding-bottom: 15px; font-style: italic;">
        ${t.disclaimerNote}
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
      title: `${t.title} ${estimateNumber}`,
      heading: `${t.heading}`,
      headerImage: "https://cdn-icons-png.flaticon.com/512/2331/2331941.png",
      headerImageAlt: t.title,
      content,
      footerNote: t.footerNote,
      language,
    },
    company
  );
}

/**
 * Get plain text version of the cost estimate email
 */
export function costEstimateEmailPlainText(
  data: CostEstimateEmailData,
  company: EmailCompanyData
): string {
  const {
    recipientName,
    estimateNumber,
    totalAmount,
    className,
    validUntil,
    branchName,
    customMessage,
    language = "de",
  } = data;
  const t = translations[language];

  return `
${company.companyName}

${t.title} ${estimateNumber}
${"=".repeat(`${t.title} ${estimateNumber}`.length)}

${t.greeting(recipientName)}

${language === "de" ? `anbei erhalten Sie Ihren Kostenvoranschlag ${estimateNumber}.` : `please find attached your cost estimate ${estimateNumber}.`}
${customMessage ? `\n${customMessage}\n` : ""}
${t.classLabel} ${className}
${t.amountLabel} ${totalAmount} EUR
${t.validUntilLabel} ${validUntil}

${t.attachmentNote}

${t.disclaimerNote}

${t.questionsNote}

${t.closing}
${branchName}

---

${language === "de" ? "App herunterladen:" : "Download our app:"}
- App Store: ${company.appStoreUrl || "#"}
- Google Play: ${company.googlePlayUrl || "#"}

---
${company.companyAddress || ""}
${company.companyEmail || ""}
${company.companyWebsite || ""}
  `.trim();
}

export default costEstimateEmail;
