/**
 * Exam Result Email Template
 * Sent when a student's exam result is recorded.
 */

import { buildEmailTemplate } from "./base-template.js";
import type { EmailCompanyData, ExamResultEmailData } from "./types.js";

/**
 * German strings for exam result email
 */
const translations = {
  titlePassed: "Prüfung bestanden!",
  titleFailed: "Prüfungsergebnis",
  headingPassed: "Herzlichen Glückwunsch!",
  headingFailed: "Prüfungsergebnis",
  greeting: (name: string) => `Hallo ${name},`,
  // Passed messages
  passedTheoryIntro:
    "fantastische Neuigkeiten! Du hast deine Theorieprüfung erfolgreich bestanden!",
  passedPracticalIntro:
    "fantastische Neuigkeiten! Du hast deine praktische Prüfung erfolgreich bestanden!",
  passedCongrats: "Du hast es geschafft! Wir sind stolz auf dich!",
  // Failed messages
  failedTheoryIntro:
    "leider hast du deine Theorieprüfung diesmal nicht bestanden. Aber gib nicht auf!",
  failedPracticalIntro:
    "leider hast du deine praktische Prüfung diesmal nicht bestanden. Aber gib nicht auf!",
  encouragement:
    "Viele erfolgreiche Fahrschüler haben ihre Prüfung beim zweiten Anlauf bestanden. Du schaffst das!",
  // Labels
  examTypeLabel: "Prüfung:",
  examTypeTheory: "Theorieprüfung",
  examTypePractical: "Praktische Prüfung",
  dateLabel: "Datum:",
  resultLabel: "Ergebnis:",
  resultPassed: "BESTANDEN ✓",
  resultFailed: "Nicht bestanden",
  scoreLabel: "Erreichte Punktzahl:",
  errorPointsLabel: "Fehlerpunkte:",
  // Next steps
  nextStepsTitle: "Nächste Schritte",
  defaultNextStepsPassed:
    "Dein Führerschein ist jetzt zum Greifen nah! Wir werden dich kontaktieren, um die weiteren Schritte zu besprechen.",
  defaultNextStepsFailed:
    "Wir werden einen neuen Prüfungstermin für dich vereinbaren. Nutze die Zeit, um dich noch besser vorzubereiten.",
  // Closing
  closingPassed: "Herzlichen Glückwunsch! 🎉",
  closingFailed: "Kopf hoch - beim nächsten Mal klappt es! 💪",
};

/**
 * Build a detail row
 */
function buildDetailRow(label: string, value: string, isPassed = true): string {
  const valueColor =
    label === translations.resultLabel ? (isPassed ? "#28a745" : "#dc3545") : "#282828";
  return `
    <tr>
      <td style="padding: 6px 10px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; font-size: 14px; width: 140px;">${label}</td>
      <td style="padding: 6px 10px; color: ${valueColor}; font-family: 'PT Sans', Arial, sans-serif; font-size: 14px; font-weight: bold;">${value}</td>
    </tr>
  `;
}

/**
 * Generate the exam result email HTML
 */
export function examResultEmail(data: ExamResultEmailData, company: EmailCompanyData): string {
  const { studentName, examType, examDate, passed, score, errorPoints, nextSteps } = data;
  const t = translations;

  const title = passed ? t.titlePassed : t.titleFailed;
  const heading = passed ? t.headingPassed : t.headingFailed;
  const intro = passed
    ? examType === "theory"
      ? t.passedTheoryIntro
      : t.passedPracticalIntro
    : examType === "theory"
      ? t.failedTheoryIntro
      : t.failedPracticalIntro;
  const examTypeName = examType === "theory" ? t.examTypeTheory : t.examTypePractical;
  const resultText = passed ? t.resultPassed : t.resultFailed;
  const defaultNextSteps = passed ? t.defaultNextStepsPassed : t.defaultNextStepsFailed;
  const nextStepsText = nextSteps || defaultNextSteps;
  const closing = passed ? t.closingPassed : t.closingFailed;

  const boxBgColor = passed ? "#d4edda" : "#f8d7da";
  const boxBorderColor = passed ? "#28a745" : "#dc3545";
  const headerImage = passed
    ? "https://cdn-icons-png.flaticon.com/512/9470/9470047.png" // Trophy
    : "https://cdn-icons-png.flaticon.com/512/18605/18605343.png"; // Clipboard

  const content = `
    <!-- Greeting -->
    <tr>
      <td class="text-16 lh-26 a-center pb-15" style="font-size: 16px; color: #282828; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; padding-bottom: 15px;">
        ${t.greeting(studentName)}
      </td>
    </tr>
    <!-- Intro -->
    <tr>
      <td class="text-16 lh-26 a-center pb-25" style="font-size: 16px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; padding-bottom: 25px;">
        ${intro}
      </td>
    </tr>
    <!-- Result Details Box -->
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: ${boxBgColor}; border-radius: 10px; border-left: 4px solid ${boxBorderColor};">
          <tr>
            <td style="padding: 20px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                ${buildDetailRow(t.examTypeLabel, examTypeName, passed)}
                ${buildDetailRow(t.dateLabel, examDate, passed)}
                ${buildDetailRow(t.resultLabel, resultText, passed)}
                ${score !== undefined && examType === "theory" ? buildDetailRow(t.scoreLabel, `${score}%`, passed) : ""}
                ${errorPoints !== undefined && examType === "theory" ? buildDetailRow(t.errorPointsLabel, `${errorPoints}`, passed) : ""}
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    ${
      passed
        ? `
    <!-- Congrats Message -->
    <tr>
      <td class="text-16 lh-26 a-center pb-20" style="font-size: 16px; color: #28a745; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; padding-bottom: 20px; font-weight: bold;">
        ${t.passedCongrats}
      </td>
    </tr>
    `
        : `
    <!-- Encouragement Message -->
    <tr>
      <td class="text-14 lh-22 a-center pb-20" style="font-size: 14px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 22px; text-align: center; padding-bottom: 20px;">
        ${t.encouragement}
      </td>
    </tr>
    `
    }
    <!-- Next Steps Section -->
    <tr>
      <td class="pb-20" style="padding-bottom: 20px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f8f9fa; border-radius: 10px;">
          <tr>
            <td style="padding: 20px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="font-size: 16px; font-weight: bold; color: #282828; font-family: 'PT Sans', Arial, sans-serif; padding-bottom: 10px;">
                    ${t.nextStepsTitle}
                  </td>
                </tr>
                <tr>
                  <td style="font-size: 14px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; line-height: 22px;">
                    ${nextStepsText}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <!-- Closing -->
    <tr>
      <td class="text-18 lh-26 a-center" style="font-size: 18px; color: ${passed ? "#28a745" : "#0a3172"}; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; font-weight: bold;">
        ${closing}
      </td>
    </tr>
  `;

  return buildEmailTemplate(
    {
      title,
      heading,
      headerImage,
      headerImageAlt: title,
      content,
      language: "de",
    },
    company
  );
}

/**
 * Get plain text version of the exam result email
 */
export function examResultEmailPlainText(
  data: ExamResultEmailData,
  company: EmailCompanyData
): string {
  const { studentName, examType, examDate, passed, score, errorPoints, nextSteps } = data;
  const t = translations;

  const heading = passed ? t.headingPassed : t.headingFailed;
  const intro = passed
    ? examType === "theory"
      ? t.passedTheoryIntro
      : t.passedPracticalIntro
    : examType === "theory"
      ? t.failedTheoryIntro
      : t.failedPracticalIntro;
  const examTypeName = examType === "theory" ? t.examTypeTheory : t.examTypePractical;
  const resultText = passed ? t.resultPassed : t.resultFailed;
  const defaultNextSteps = passed ? t.defaultNextStepsPassed : t.defaultNextStepsFailed;
  const nextStepsText = nextSteps || defaultNextSteps;
  const closing = passed ? t.closingPassed : t.closingFailed;

  return `
${company.companyName}

${heading}
${"=".repeat(heading.length)}

${t.greeting(studentName)}

${intro}

${t.examTypeLabel} ${examTypeName}
${t.dateLabel} ${examDate}
${t.resultLabel} ${resultText}
${score !== undefined && examType === "theory" ? `${t.scoreLabel} ${score}%` : ""}
${errorPoints !== undefined && examType === "theory" ? `${t.errorPointsLabel} ${errorPoints}` : ""}

${passed ? t.passedCongrats : t.encouragement}

${t.nextStepsTitle}:
${nextStepsText}

${closing}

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

export default examResultEmail;
