/**
 * Exam Booking Confirmation Email Template
 * Sent when a student's exam is booked.
 */

import { buildEmailTemplate } from "./base-template.js";
import type { EmailCompanyData, ExamBookedEmailData } from "./types.js";

/**
 * German strings for exam booked email
 */
const translations = {
  title: "Prüfung gebucht",
  heading: "Prüfungstermin bestätigt",
  greeting: (name: string) => `Hallo ${name},`,
  descriptionTheory:
    "dein Theorie-Prüfungstermin wurde erfolgreich gebucht! Hier sind die Details:",
  descriptionPractical:
    "dein Praxis-Prüfungstermin wurde erfolgreich gebucht! Hier sind die Details:",
  examTypeLabel: "Prüfungsart:",
  examTypeTheory: "Theorieprüfung",
  examTypePractical: "Praktische Prüfung",
  dateLabel: "Datum:",
  timeLabel: "Uhrzeit:",
  locationLabel: "Ort:",
  whatToBringTitle: "Das solltest du mitbringen",
  defaultWhatToBring: [
    "Gültigen Personalausweis oder Reisepass",
    "Bescheinigung über die Teilnahme am Erste-Hilfe-Kurs",
    "Bestätigung der Anmeldung zur Prüfung",
  ],
  theoryTips: [
    "Lerne die offiziellen Prüfungsfragen gründlich",
    "Nutze die Lern-App für die Vorbereitung",
    "Komme ausgeruht zur Prüfung",
  ],
  practicalTips: [
    "Sei pünktlich am Treffpunkt",
    "Bleibe ruhig und konzentriert",
    "Dein Fahrlehrer begleitet dich zur Prüfung",
  ],
  tipsTitle: "Tipps für die Prüfung",
  goodLuck: "Wir drücken dir die Daumen!",
};

/**
 * Build a detail row
 */
function buildDetailRow(label: string, value: string): string {
  return `
    <tr>
      <td style="padding: 6px 10px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; font-size: 14px; width: 120px;">${label}</td>
      <td style="padding: 6px 10px; color: #282828; font-family: 'PT Sans', Arial, sans-serif; font-size: 14px; font-weight: bold;">${value}</td>
    </tr>
  `;
}

/**
 * Generate the exam booked email HTML
 */
export function examBookedEmail(data: ExamBookedEmailData, company: EmailCompanyData): string {
  const { studentName, examType, examDate, examTime, examLocation, whatToBring } = data;
  const t = translations;

  const description = examType === "theory" ? t.descriptionTheory : t.descriptionPractical;
  const examTypeName = examType === "theory" ? t.examTypeTheory : t.examTypePractical;
  const items = whatToBring && whatToBring.length > 0 ? whatToBring : t.defaultWhatToBring;
  const tips = examType === "theory" ? t.theoryTips : t.practicalTips;

  const content = `
    <!-- Greeting -->
    <tr>
      <td class="text-16 lh-26 a-center pb-15" style="font-size: 16px; color: #282828; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; padding-bottom: 15px;">
        ${t.greeting(studentName)}
      </td>
    </tr>
    <!-- Description -->
    <tr>
      <td class="text-16 lh-26 a-center pb-25" style="font-size: 16px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; padding-bottom: 25px;">
        ${description}
      </td>
    </tr>
    <!-- Exam Details Box -->
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #e8f5e9; border-radius: 10px; border-left: 4px solid #4caf50;">
          <tr>
            <td style="padding: 20px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                ${buildDetailRow(t.examTypeLabel, examTypeName)}
                ${buildDetailRow(t.dateLabel, examDate)}
                ${buildDetailRow(t.timeLabel, examTime)}
                ${buildDetailRow(t.locationLabel, examLocation)}
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <!-- What to Bring Section -->
    <tr>
      <td class="pb-20" style="padding-bottom: 20px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #fff3e0; border-radius: 10px;">
          <tr>
            <td style="padding: 20px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="font-size: 16px; font-weight: bold; color: #e65100; font-family: 'PT Sans', Arial, sans-serif; padding-bottom: 10px;">
                    📋 ${t.whatToBringTitle}
                  </td>
                </tr>
                ${items
                  .map(
                    item => `
                <tr>
                  <td style="font-size: 14px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; padding: 4px 0 4px 15px;">
                    ✓ ${item}
                  </td>
                </tr>
                `
                  )
                  .join("")}
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <!-- Tips Section -->
    <tr>
      <td class="pb-20" style="padding-bottom: 20px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f8f9fa; border-radius: 10px;">
          <tr>
            <td style="padding: 20px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="font-size: 16px; font-weight: bold; color: #282828; font-family: 'PT Sans', Arial, sans-serif; padding-bottom: 10px;">
                    💡 ${t.tipsTitle}
                  </td>
                </tr>
                ${tips
                  .map(
                    tip => `
                <tr>
                  <td style="font-size: 14px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; padding: 4px 0 4px 15px;">
                    • ${tip}
                  </td>
                </tr>
                `
                  )
                  .join("")}
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <!-- Good Luck -->
    <tr>
      <td class="text-18 lh-26 a-center" style="font-size: 18px; color: #4caf50; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; font-weight: bold;">
        🍀 ${t.goodLuck}
      </td>
    </tr>
  `;

  return buildEmailTemplate(
    {
      title: t.title,
      heading: t.heading,
      headerImage: "https://cdn-icons-png.flaticon.com/512/18605/18605343.png",
      headerImageAlt: t.title,
      content,
      language: "de",
    },
    company
  );
}

/**
 * Get plain text version of the exam booked email
 */
export function examBookedEmailPlainText(
  data: ExamBookedEmailData,
  company: EmailCompanyData
): string {
  const { studentName, examType, examDate, examTime, examLocation, whatToBring } = data;
  const t = translations;

  const description = examType === "theory" ? t.descriptionTheory : t.descriptionPractical;
  const examTypeName = examType === "theory" ? t.examTypeTheory : t.examTypePractical;
  const items = whatToBring && whatToBring.length > 0 ? whatToBring : t.defaultWhatToBring;
  const tips = examType === "theory" ? t.theoryTips : t.practicalTips;

  return `
${company.companyName}

${t.heading}
${"=".repeat(t.heading.length)}

${t.greeting(studentName)}

${description}

${t.examTypeLabel} ${examTypeName}
${t.dateLabel} ${examDate}
${t.timeLabel} ${examTime}
${t.locationLabel} ${examLocation}

${t.whatToBringTitle}:
${items.map(item => `✓ ${item}`).join("\n")}

${t.tipsTitle}:
${tips.map(tip => `• ${tip}`).join("\n")}

${t.goodLuck}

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

export default examBookedEmail;
