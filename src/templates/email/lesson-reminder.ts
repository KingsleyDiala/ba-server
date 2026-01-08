/**
 * Lesson Reminder Email Template
 * Sent 24 hours before a scheduled driving lesson.
 */

import { buildEmailTemplate } from "./base-template.js";
import { buildDetailRow, escapeHtml } from "./helpers.js";
import { emailTheme } from "./theme.js";
import type { EmailCompanyData, LessonReminderEmailData } from "./types.js";

/**
 * German strings for lesson reminder email
 */
const translations = {
  title: "Erinnerung: Fahrstunde",
  heading: "Terminerinnerung",
  greeting: (name: string) => `Hallo ${name},`,
  reminderIntro: (hours: number) =>
    `dies ist eine freundliche Erinnerung an deine Fahrstunde in ${hours} Stunden.`,
  dateLabel: "Datum:",
  timeLabel: "Uhrzeit:",
  lessonTypeLabel: "Art:",
  instructorLabel: "Fahrlehrer:",
  vehicleLabel: "Fahrzeug:",
  locationLabel: "Treffpunkt:",
  checklistTitle: "Nicht vergessen",
  checklist: [
    "Führerschein/Ausweis mitnehmen",
    "Bequeme Schuhe tragen",
    "Pünktlich am Treffpunkt sein",
    "Ausreichend Wasser dabei haben",
  ],
  cantMakeIt:
    "Falls du den Termin nicht wahrnehmen kannst, storniere bitte rechtzeitig über die App.",
  seeYou: "Wir sehen uns bald!",
};

/**
 * Generate the lesson reminder email HTML
 */
export function lessonReminderEmail(
  data: LessonReminderEmailData,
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
    hoursUntilLesson,
  } = data;
  const t = translations;
  const { colors } = emailTheme;

  const content = `
    <!-- Greeting -->
    <tr>
      <td class="text-16 lh-26 a-center pb-15" style="font-size: 16px; color: ${colors.text.primary}; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; padding-bottom: 15px;">
        ${t.greeting(escapeHtml(studentName))}
      </td>
    </tr>
    <!-- Reminder Intro -->
    <tr>
      <td class="text-16 lh-26 a-center pb-25" style="font-size: 16px; color: ${colors.text.secondary}; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; padding-bottom: 25px;">
        ${t.reminderIntro(hoursUntilLesson)}
      </td>
    </tr>
    <!-- Lesson Details Box -->
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: ${colors.warning.bg}; border-radius: 10px; border-left: 4px solid ${colors.warning.border};">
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
    <!-- Checklist Section -->
    <tr>
      <td class="pb-20" style="padding-bottom: 20px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: ${colors.neutral.bg}; border-radius: 10px;">
          <tr>
            <td style="padding: 20px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="font-size: 16px; font-weight: bold; color: ${colors.text.primary}; font-family: 'PT Sans', Arial, sans-serif; padding-bottom: 10px;">
                    ✓ ${t.checklistTitle}
                  </td>
                </tr>
                ${t.checklist
                  .map(
                    item => `
                <tr>
                  <td style="font-size: 14px; color: ${colors.text.secondary}; font-family: 'PT Sans', Arial, sans-serif; padding: 8px 0 8px 15px; line-height: 20px;">
                    ☐ ${item}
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
    <!-- Can't Make It Note -->
    <tr>
      <td class="text-12 lh-20 a-center pb-20" style="font-size: 12px; color: ${colors.text.error}; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 20px; text-align: center; padding-bottom: 20px;">
        ${t.cantMakeIt}
      </td>
    </tr>
    <!-- Closing -->
    <tr>
      <td class="text-16 lh-26 a-center" style="font-size: 16px; color: ${colors.text.brand}; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; font-weight: bold;">
        ${t.seeYou}
      </td>
    </tr>
  `;

  return buildEmailTemplate(
    {
      title: t.title,
      heading: t.heading,
      headerImage: "https://cdn-icons-png.flaticon.com/512/6308/6308960.png",
      headerImageAlt: t.title,
      content,
      language: "de",
    },
    company
  );
}

/**
 * Get plain text version of the lesson reminder email
 */
export function lessonReminderEmailPlainText(
  data: LessonReminderEmailData,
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
    hoursUntilLesson,
  } = data;
  const t = translations;

  return `
${company.companyName}

${t.heading}
${"=".repeat(t.heading.length)}

${t.greeting(studentName)}

${t.reminderIntro(hoursUntilLesson)}

${t.dateLabel} ${lessonDate}
${t.timeLabel} ${startTime} - ${endTime}
${t.lessonTypeLabel} ${lessonType}
${t.instructorLabel} ${instructorName}
${vehicleInfo ? `${t.vehicleLabel} ${vehicleInfo}` : ""}
${meetingLocation ? `${t.locationLabel} ${meetingLocation}` : ""}

${t.checklistTitle}:
${t.checklist.map(item => `☐ ${item}`).join("\n")}

${t.cantMakeIt}

${t.seeYou}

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

export default lessonReminderEmail;
