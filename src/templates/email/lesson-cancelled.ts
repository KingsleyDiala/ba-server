/**
 * Lesson Cancelled Email Template
 * Sent when a driving lesson is cancelled.
 */

import { buildEmailTemplate } from "./base-template.js";
import type { EmailCompanyData, LessonCancelledEmailData } from "./types.js";

/**
 * German strings for lesson cancelled email
 */
const translations = {
  title: "Fahrstunde abgesagt",
  heading: "Termin abgesagt",
  greeting: (name: string) => `Hallo ${name},`,
  descriptionByStudent:
    "deine Fahrstunde wurde wie gewünscht abgesagt. Hier sind die Details des stornierten Termins:",
  descriptionByInstructor:
    "leider muss deine Fahrstunde abgesagt werden. Dein Fahrlehrer hat den Termin storniert.",
  descriptionByAdmin:
    "leider muss deine Fahrstunde abgesagt werden. Der Termin wurde vom Büro storniert.",
  dateLabel: "Datum:",
  timeLabel: "Uhrzeit:",
  lessonTypeLabel: "Art:",
  instructorLabel: "Fahrlehrer:",
  reasonLabel: "Grund:",
  noReasonGiven: "Kein Grund angegeben",
  rebookNote: "Du kannst jederzeit über die App einen neuen Termin buchen.",
  questionsNote: "Bei Fragen wende dich gerne an uns.",
  apologyNote: "Wir entschuldigen uns für die Unannehmlichkeiten.",
};

/**
 * Build a detail row for the lesson info
 */
function buildDetailRow(label: string, value: string): string {
  return `
    <tr>
      <td style="padding: 6px 10px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; font-size: 14px; width: 120px;">${label}</td>
      <td style="padding: 6px 10px; color: #282828; font-family: 'PT Sans', Arial, sans-serif; font-size: 14px;">${value}</td>
    </tr>
  `;
}

/**
 * Generate the lesson cancelled email HTML
 */
export function lessonCancelledEmail(
  data: LessonCancelledEmailData,
  company: EmailCompanyData
): string {
  const {
    studentName,
    lessonDate,
    startTime,
    endTime,
    lessonType,
    instructorName,
    cancellationReason,
    cancelledBy,
  } = data;
  const t = translations;

  const description =
    cancelledBy === "student"
      ? t.descriptionByStudent
      : cancelledBy === "instructor"
        ? t.descriptionByInstructor
        : t.descriptionByAdmin;

  const showApology = cancelledBy !== "student";
  const reason = cancellationReason || t.noReasonGiven;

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
    <!-- Cancelled Lesson Details Box -->
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f8d7da; border-radius: 10px; border-left: 4px solid #dc3545;">
          <tr>
            <td style="padding: 20px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                ${buildDetailRow(t.dateLabel, lessonDate)}
                ${buildDetailRow(t.timeLabel, `${startTime} - ${endTime}`)}
                ${buildDetailRow(t.lessonTypeLabel, lessonType)}
                ${buildDetailRow(t.instructorLabel, instructorName)}
                ${cancelledBy !== "student" ? buildDetailRow(t.reasonLabel, reason) : ""}
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    ${
      showApology
        ? `
    <!-- Apology Note -->
    <tr>
      <td class="text-14 lh-22 a-center pb-20" style="font-size: 14px; color: #dc3545; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 22px; text-align: center; padding-bottom: 20px; font-weight: bold;">
        ${t.apologyNote}
      </td>
    </tr>
    `
        : ""
    }
    <!-- Rebook Note -->
    <tr>
      <td class="text-14 lh-22 a-center pb-20" style="font-size: 14px; color: #0a3172; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 22px; text-align: center; padding-bottom: 20px; font-weight: bold;">
        ${t.rebookNote}
      </td>
    </tr>
    <!-- Questions Note -->
    <tr>
      <td class="text-14 lh-22 a-center" style="font-size: 14px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 22px; text-align: center;">
        ${t.questionsNote}
      </td>
    </tr>
  `;

  return buildEmailTemplate(
    {
      title: t.title,
      heading: t.heading,
      headerImage: "https://cdn-icons-png.flaticon.com/512/11746/11746765.png",
      headerImageAlt: t.title,
      content,
      language: "de",
    },
    company
  );
}

/**
 * Get plain text version of the lesson cancelled email
 */
export function lessonCancelledEmailPlainText(
  data: LessonCancelledEmailData,
  company: EmailCompanyData
): string {
  const {
    studentName,
    lessonDate,
    startTime,
    endTime,
    lessonType,
    instructorName,
    cancellationReason,
    cancelledBy,
  } = data;
  const t = translations;

  const description =
    cancelledBy === "student"
      ? t.descriptionByStudent
      : cancelledBy === "instructor"
        ? t.descriptionByInstructor
        : t.descriptionByAdmin;

  const reason = cancellationReason || t.noReasonGiven;

  return `
${company.companyName}

${t.heading}
${"=".repeat(t.heading.length)}

${t.greeting(studentName)}

${description}

${t.dateLabel} ${lessonDate}
${t.timeLabel} ${startTime} - ${endTime}
${t.lessonTypeLabel} ${lessonType}
${t.instructorLabel} ${instructorName}
${cancelledBy !== "student" ? `${t.reasonLabel} ${reason}` : ""}

${cancelledBy !== "student" ? t.apologyNote + "\n" : ""}
${t.rebookNote}

${t.questionsNote}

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

export default lessonCancelledEmail;
