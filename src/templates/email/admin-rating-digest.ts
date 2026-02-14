/**
 * Admin Rating Digest Email Template
 * Sent weekly to admins with a summary of low ratings (1-2 stars).
 */

import { format } from "date-fns";
import { de } from "date-fns/locale";
import { buildEmailTemplate } from "./base-template.js";
import { escapeHtml, renderStars, truncateText } from "./helpers.js";
import { emailTheme } from "./theme.js";
import type { EmailCompanyData, AdminRatingDigestEmailData } from "./types.js";

/**
 * German strings for admin rating digest email
 */
const translations = {
  title: "Wochenbericht: Niedrige Bewertungen",
  headingWithIssues: "Wochenbericht",
  headingNoIssues: "Keine niedrigen Bewertungen",
  periodLabel: "Zeitraum:",
  totalRatingsLabel: "Gesamtanzahl niedriger Bewertungen:",
  instructorsLabel: "Betroffene Fahrlehrer:",
  detailsHeading: "Details nach Fahrlehrer",
  lowRatingsCount: (count: number) => `${count} niedrige Bewertung${count === 1 ? "" : "en"}`,
  lessonLabel: "Fahrstunde:",
  studentLabel: "Student:",
  noIssuesMessage:
    "Es wurden keine Bewertungen mit 1-2 Sternen in der vergangenen Woche abgegeben.",
  congratsNote: "Weiter so!",
};

/**
 * Format a date for display
 */
function formatDate(date: Date): string {
  return format(date, "EEEE, d. MMMM yyyy", { locale: de });
}

/**
 * Generate the admin rating digest email HTML
 */
export function adminRatingDigestEmail(
  data: AdminRatingDigestEmailData,
  company: EmailCompanyData
): string {
  const { weekStart, weekEnd, totalLowRatings, instructorDigests } = data;
  const t = translations;
  const { colors } = emailTheme;

  const hasIssues = instructorDigests.length > 0;
  const heading = hasIssues ? t.headingWithIssues : t.headingNoIssues;

  // Build summary section
  const summaryContent = `
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: ${colors.summaryBox.bg}; border-radius: 10px;">
          <tr>
            <td style="padding: 20px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="font-size: 14px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; padding: 6px; line-height: 20px;">
                    <strong>${t.periodLabel}</strong> ${weekStart} - ${weekEnd}
                  </td>
                </tr>
                <tr>
                  <td style="font-size: 14px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; padding: 6px; line-height: 20px;">
                    <strong>${t.totalRatingsLabel}</strong> ${totalLowRatings}
                  </td>
                </tr>
                <tr>
                  <td style="font-size: 14px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; padding: 6px; line-height: 20px;">
                    <strong>${t.instructorsLabel}</strong> ${instructorDigests.length}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  `;

  let detailsContent = "";

  if (!hasIssues) {
    // No issues - show success message
    detailsContent = `
      <tr>
        <td class="pb-20" style="padding-bottom: 20px;">
          <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f0fff4; border-radius: 10px; border-left: 4px solid #38a169;">
            <tr>
              <td style="padding: 30px; text-align: center;">
                <div style="font-size: 18px; color: #38a169; font-family: 'PT Sans', Arial, sans-serif; font-weight: bold; padding-bottom: 10px;">
                  ${t.noIssuesMessage}
                </div>
                <div style="font-size: 14px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif;">
                  ${t.congratsNote}
                </div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    `;
  } else {
    // Build instructor details
    detailsContent = `
      <tr>
        <td style="font-size: 16px; font-weight: bold; color: #282828; font-family: 'PT Sans', Arial, sans-serif; padding-bottom: 15px;">
          ${t.detailsHeading}
        </td>
      </tr>
    `;

    for (const instructor of instructorDigests) {
      detailsContent += `
        <tr>
          <td class="pb-20" style="padding-bottom: 20px;">
            <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: ${colors.instructorCard.bg}; border-radius: 10px; border: 1px solid ${colors.instructorCard.border};">
              <tr>
                <td style="padding: 15px;">
                  <table width="100%" border="0" cellspacing="0" cellpadding="0">
                    <tr>
                      <td style="font-size: 16px; font-weight: bold; color: #2d3748; font-family: 'PT Sans', Arial, sans-serif; padding: 6px; line-height: 20px;">
                        ${escapeHtml(instructor.instructorName)}
                      </td>
                    </tr>
                    <tr>
                      <td style="font-size: 12px; color: ${colors.text.muted}; font-family: 'PT Sans', Arial, sans-serif; padding: 6px 6px 15px 6px; line-height: 20px;">
                        ${t.lowRatingsCount(instructor.lowRatings.length)}
                      </td>
                    </tr>
      `;

      for (const rating of instructor.lowRatings) {
        const formattedDate = formatDate(rating.lessonDate);
        const feedbackText = rating.feedback ? truncateText(rating.feedback, 200) : "";

        detailsContent += `
                    <tr>
                      <td style="padding: 10px; background-color: ${colors.ratingBox.bg}; border-left: 3px solid ${colors.ratingBox.border}; margin-bottom: 10px;">
                        <table width="100%" border="0" cellspacing="0" cellpadding="0">
                          <tr>
                            <td style="font-size: 14px; font-family: 'PT Sans', Arial, sans-serif; padding: 6px; line-height: 20px;">
                              ${renderStars(rating.rating)}
                            </td>
                          </tr>
                          <tr>
                            <td style="font-size: 12px; color: ${colors.text.muted}; font-family: 'PT Sans', Arial, sans-serif; padding: 6px; line-height: 20px;">
                              ${t.lessonLabel} ${formattedDate} | ${t.studentLabel} ${escapeHtml(rating.studentName)}
                            </td>
                          </tr>
                          ${
                            feedbackText
                              ? `
                          <tr>
                            <td style="font-size: 13px; font-style: italic; color: #4a5568; font-family: 'PT Sans', Arial, sans-serif; padding: 6px; line-height: 20px; word-break: break-word;">
                              "${escapeHtml(feedbackText)}"
                            </td>
                          </tr>
                          `
                              : ""
                          }
                        </table>
                      </td>
                    </tr>
                    <tr><td style="height: 10px;"></td></tr>
        `;
      }

      detailsContent += `
                  </table>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      `;
    }
  }

  const content = summaryContent + detailsContent;

  return buildEmailTemplate(
    {
      title: t.title,
      heading,
      headerImage: "https://cdn-icons-png.flaticon.com/512/3696/3696798.png",
      headerImageAlt: t.title,
      content,
      language: "de",
    },
    company
  );
}

/**
 * Get plain text version of the admin rating digest email
 */
export function adminRatingDigestEmailPlainText(
  data: AdminRatingDigestEmailData,
  company: EmailCompanyData
): string {
  const { weekStart, weekEnd, totalLowRatings, instructorDigests } = data;
  const t = translations;

  const hasIssues = instructorDigests.length > 0;
  const heading = hasIssues ? t.headingWithIssues : t.headingNoIssues;

  let details = "";

  if (!hasIssues) {
    details = `\n${t.noIssuesMessage}\n${t.congratsNote}`;
  } else {
    details = `\n${t.detailsHeading}\n${"=".repeat(t.detailsHeading.length)}\n`;

    for (const instructor of instructorDigests) {
      details += `\n${instructor.instructorName}\n`;
      details += `${t.lowRatingsCount(instructor.lowRatings.length)}\n`;

      for (const rating of instructor.lowRatings) {
        const formattedDate = formatDate(rating.lessonDate);
        const stars = "★".repeat(rating.rating) + "☆".repeat(5 - rating.rating);

        details += `\n  ${stars} (${rating.rating}/5)\n`;
        details += `  ${t.lessonLabel} ${formattedDate}\n`;
        details += `  ${t.studentLabel} ${rating.studentName}\n`;

        if (rating.feedback) {
          details += `  "${rating.feedback}"\n`;
        }
      }
    }
  }

  return `
${company.companyName}

${heading}
${"=".repeat(heading.length)}

${t.periodLabel} ${weekStart} - ${weekEnd}
${t.totalRatingsLabel} ${totalLowRatings}
${t.instructorsLabel} ${instructorDigests.length}
${details}

---
${company.companyAddress || ""}
${company.companyEmail || ""}
${company.companyWebsite || ""}
  `.trim();
}

export default adminRatingDigestEmail;
