/**
 * Lesson Booking Confirmation Email Template
 * Sent when a student successfully books a driving lesson.
 */

import { buildEmailTemplate } from "./base-template.js";
import type { EmailCompanyData, LessonBookedEmailData } from "./types.js";

/**
 * German strings for lesson booking email
 */
const translations = {
  title: "Fahrstunde gebucht",
  heading: "Buchungsbestätigung",
  greeting: (name: string) => `Hallo ${name},`,
  description: "deine Fahrstunde wurde erfolgreich gebucht! Hier sind die Details:",
  dateLabel: "Datum:",
  timeLabel: "Uhrzeit:",
  lessonTypeLabel: "Art:",
  instructorLabel: "Fahrlehrer:",
  vehicleLabel: "Fahrzeug:",
  locationLabel: "Treffpunkt:",
  preparationTitle: "Vorbereitung",
  preparationTips: [
    "Bringe deinen Führerschein/Ausweis mit",
    "Trage bequeme Schuhe",
    "Komme 5 Minuten vor dem Termin",
  ],
  questionsNote: "Bei Fragen wende dich gerne an deinen Fahrlehrer.",
  closing: "Viel Erfolg bei deiner Fahrstunde!",
};

/**
 * Build a detail row for the lesson info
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
 * Generate the lesson booked email HTML
 */
export function lessonBookedEmail(data: LessonBookedEmailData, company: EmailCompanyData): string {
  const {
    studentName,
    lessonDate,
    startTime,
    endTime,
    lessonType,
    instructorName,
    vehicleInfo,
    meetingLocation,
    cancellationNote,
  } = data;
  const t = translations;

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
        ${t.description}
      </td>
    </tr>
    <!-- Lesson Details Box -->
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #e3f2fd; border-radius: 10px; border-left: 4px solid #25a0d5;">
          <tr>
            <td style="padding: 20px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                ${buildDetailRow(t.dateLabel, lessonDate)}
                ${buildDetailRow(t.timeLabel, `${startTime} - ${endTime}`)}
                ${buildDetailRow(t.lessonTypeLabel, lessonType)}
                ${buildDetailRow(t.instructorLabel, instructorName)}
                ${vehicleInfo ? buildDetailRow(t.vehicleLabel, vehicleInfo) : ""}
                ${meetingLocation ? buildDetailRow(t.locationLabel, meetingLocation) : ""}
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <!-- Preparation Section -->
    <tr>
      <td class="pb-20" style="padding-bottom: 20px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f8f9fa; border-radius: 10px;">
          <tr>
            <td style="padding: 20px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="font-size: 16px; font-weight: bold; color: #282828; font-family: 'PT Sans', Arial, sans-serif; padding-bottom: 10px;">
                    ${t.preparationTitle}
                  </td>
                </tr>
                ${t.preparationTips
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
    ${
      cancellationNote
        ? `
    <!-- Cancellation Note -->
    <tr>
      <td class="text-12 lh-20 a-center pb-20" style="font-size: 12px; color: #dc3545; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 20px; text-align: center; padding-bottom: 20px;">
        ${cancellationNote}
      </td>
    </tr>
    `
        : ""
    }
    <!-- Questions Note -->
    <tr>
      <td class="text-14 lh-22 a-center pb-20" style="font-size: 14px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 22px; text-align: center; padding-bottom: 20px;">
        ${t.questionsNote}
      </td>
    </tr>
    <!-- Closing -->
    <tr>
      <td class="text-16 lh-26 a-center" style="font-size: 16px; color: #0a3172; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; font-weight: bold;">
        ${t.closing}
      </td>
    </tr>
  `;

  return buildEmailTemplate(
    {
      title: t.title,
      heading: t.heading,
      headerImage: "https://cdn-icons-png.flaticon.com/512/11473/11473477.png",
      headerImageAlt: t.title,
      content,
      language: "de",
    },
    company
  );
}

/**
 * Get plain text version of the lesson booked email
 */
export function lessonBookedEmailPlainText(
  data: LessonBookedEmailData,
  company: EmailCompanyData
): string {
  const {
    studentName,
    lessonDate,
    startTime,
    endTime,
    lessonType,
    instructorName,
    vehicleInfo,
    meetingLocation,
    cancellationNote,
  } = data;
  const t = translations;

  return `
${company.companyName}

${t.heading}
${"=".repeat(t.heading.length)}

${t.greeting(studentName)}

${t.description}

${t.dateLabel} ${lessonDate}
${t.timeLabel} ${startTime} - ${endTime}
${t.lessonTypeLabel} ${lessonType}
${t.instructorLabel} ${instructorName}
${vehicleInfo ? `${t.vehicleLabel} ${vehicleInfo}` : ""}
${meetingLocation ? `${t.locationLabel} ${meetingLocation}` : ""}

${t.preparationTitle}:
${t.preparationTips.map(tip => `• ${tip}`).join("\n")}

${cancellationNote || ""}

${t.questionsNote}

${t.closing}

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

export default lessonBookedEmail;
