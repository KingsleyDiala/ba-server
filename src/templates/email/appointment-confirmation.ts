/**
 * Appointment Confirmation/Reminder Email Template
 * Professional, mobile-responsive email template for appointment confirmations and reminders.
 * Uses the shared base template for consistent header/footer across all emails.
 */

import { buildEmailTemplate } from "./base-template.js";
import { escapeHtml } from "./helpers.js";
import { emailTheme } from "./theme.js";
import type { EmailCompanyData, AppointmentConfirmationEmailData } from "./types.js";

/**
 * German strings for appointment emails (German-only)
 */
const translations = {
  confirmationTitle: "Termin bestätigt!",
  reminderTitle: "Terminerinnerung!",
  confirmationHeading: "Termin bestätigt",
  reminderHeading: "Terminerinnerung",
  confirmationIntro: (name: string) =>
    `Hallo ${name}, dein Fahrstunden-Termin wurde erfolgreich gebucht!`,
  reminderIntro: (name: string, _period: string) =>
    `Hallo ${name}, dein Fahrstunden-Termin steht bevor!`,
  reminderNote: (period: string) =>
    `Dies ist eine freundliche Erinnerung an deinen ${period} Termin. Bitte komm pünktlich und bring deinen Führerschein mit.`,
  confirmationNote: "Bitte komm pünktlich und bring deinen Führerschein mit.",
  instructorLabel: "Fahrlehrer:",
  classLabel: "Klasse:",
  vehicleLabel: "Fahrzeug:",
  locationLabel: "Treffpunkt:",
  notesLabel: "Hinweise:",
  tipsTitle: "Wichtige Hinweise:",
  tips: [
    "Bitte komm 10 Minuten vor Termin",
    "Bring deinen Führerschein und Ausweis mit",
    "Bei Verspätung oder Ausfall kontaktiere uns rechtzeitig",
  ],
  addToCalendar: "Zum Kalender hinzufügen:",
  cantMakeIt: "Termin absagen?",
  cantMakeItNote:
    "Falls du den Termin nicht wahrnehmen kannst, storniere bitte rechtzeitig über die App oder kontaktiere uns.",
  lookingForward: "Wir freuen uns auf deine Fahrstunde!",
  viewOnMap: "Auf Karte anzeigen",
};

const { colors } = emailTheme;

/**
 * Generate the appointment confirmation/reminder email HTML
 */
export function appointmentConfirmationEmail(
  data: AppointmentConfirmationEmailData,
  company: EmailCompanyData
): string {
  const t = translations;
  const isReminder = data.emailType === "reminder";

  const title = isReminder ? t.reminderTitle : t.confirmationTitle;
  const heading = isReminder ? t.reminderHeading : t.confirmationHeading;
  const intro = isReminder
    ? t.reminderIntro(escapeHtml(data.studentFirstName), data.reminderPeriod || "bevorstehenden")
    : t.confirmationIntro(escapeHtml(data.studentFirstName));
  const note = isReminder
    ? t.reminderNote(data.reminderPeriod || "bevorstehenden")
    : t.confirmationNote;

  // Build vehicle info string
  const vehicleInfo = data.vehicleName
    ? data.vehicleLicensePlate
      ? `${escapeHtml(data.vehicleName)} (${escapeHtml(data.vehicleLicensePlate)})`
      : escapeHtml(data.vehicleName)
    : "";

  // Build class info string
  const classInfo =
    data.className && data.classCategory
      ? `${escapeHtml(data.className)} - ${escapeHtml(data.classCategory)}`
      : data.className
        ? escapeHtml(data.className)
        : "";

  // Build calendar buttons section
  const calendarButtons = buildCalendarButtons(data, t);

  const content = `
    <!-- Intro Text -->
    <tr>
      <td class="text-16 lh-26 a-center pb-15" style="font-size: 16px; color: ${colors.text.primary}; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; padding-bottom: 15px;">
        ${intro}
      </td>
    </tr>
    <tr>
      <td class="text-16 lh-26 a-center pb-25" style="font-size: 16px; color: ${colors.text.secondary}; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; padding-bottom: 25px;">
        ${note}
      </td>
    </tr>
    <!-- Divider -->
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0">
          <tr>
            <td class="img" height="1" bgcolor="#ebebeb" style="font-size: 0pt; line-height: 0pt;">&nbsp;</td>
          </tr>
        </table>
      </td>
    </tr>
    <!-- Appointment Details Card -->
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: ${colors.info.bg}; border-radius: 10px; border-left: 4px solid ${colors.info.border};">
          <tr>
            <td style="padding: 20px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <!-- Date and Time Row -->
                <tr>
                  <td style="padding-bottom: 15px;">
                    <table width="100%" border="0" cellspacing="0" cellpadding="0">
                      <tr>
                        <td valign="top" width="70" style="padding: 0; margin: 0; vertical-align: top;">
                          <table border="0" cellspacing="0" cellpadding="0" style="background: #25a0d5; border-radius: 8px; text-align: center; width: 65px;">
                            <tr>
                              <td style="padding: 10px; color: white; font-weight: bold; font-size: 11px; font-family: 'PT Sans', Arial, sans-serif;">
                                ${escapeHtml(data.appointmentDay)}<br />
                                <span style="font-size: 18px;">${escapeHtml(data.appointmentDate)}</span><br />
                                ${escapeHtml(data.appointmentMonth)}
                              </td>
                            </tr>
                          </table>
                        </td>
                        <td valign="top" style="padding-left: 15px; vertical-align: top;">
                          <table width="100%" border="0" cellspacing="0" cellpadding="0">
                            <tr>
                              <td style="font-size: 18px; line-height: 22px; color: ${colors.text.primary}; font-family: 'PT Sans', Arial, sans-serif; padding-bottom: 4px;">
                                <strong>${escapeHtml(data.appointmentStartTime)} - ${escapeHtml(data.appointmentEndTime)}</strong>
                              </td>
                            </tr>
                            <tr>
                              <td style="font-size: 14px; line-height: 18px; color: ${colors.text.secondary}; font-family: 'PT Sans', Arial, sans-serif;">
                                ${escapeHtml(data.appointmentType)}
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                <!-- Instructor Row -->
                <tr>
                  <td style="padding: 8px 0; border-top: 1px solid #e9ecef;">
                    <table width="100%" border="0" cellspacing="0" cellpadding="0">
                      <tr>
                        <td style="font-size: 14px; color: ${colors.text.secondary}; font-family: 'PT Sans', Arial, sans-serif; padding-bottom: 2px;">
                          <strong style="color: ${colors.text.primary};">${t.instructorLabel}</strong>
                          <span style="margin-left: 8px;">${escapeHtml(data.instructorFirstName)} ${escapeHtml(data.instructorLastName)}</span>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                ${
                  classInfo
                    ? `
                <!-- Class Row -->
                <tr>
                  <td style="padding: 8px 0; border-top: 1px solid #e9ecef;">
                    <table width="100%" border="0" cellspacing="0" cellpadding="0">
                      <tr>
                        <td style="font-size: 14px; color: ${colors.text.secondary}; font-family: 'PT Sans', Arial, sans-serif;">
                          <strong style="color: ${colors.text.primary};">${t.classLabel}</strong>
                          <span style="margin-left: 8px;">${classInfo}</span>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                `
                    : ""
                }
                ${
                  vehicleInfo
                    ? `
                <!-- Vehicle Row -->
                <tr>
                  <td style="padding: 8px 0; border-top: 1px solid #e9ecef;">
                    <table width="100%" border="0" cellspacing="0" cellpadding="0">
                      <tr>
                        <td style="font-size: 14px; color: ${colors.text.secondary}; font-family: 'PT Sans', Arial, sans-serif;">
                          <strong style="color: ${colors.text.primary};">${t.vehicleLabel}</strong>
                          <span style="margin-left: 8px;">${vehicleInfo}</span>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                `
                    : ""
                }
                ${
                  data.appointmentLocation
                    ? `
                <!-- Location Row -->
                <tr>
                  <td style="padding: 8px 0; border-top: 1px solid #e9ecef;">
                    <table width="100%" border="0" cellspacing="0" cellpadding="0">
                      <tr>
                        <td style="font-size: 14px; color: ${colors.text.secondary}; font-family: 'PT Sans', Arial, sans-serif;">
                          <strong style="color: ${colors.text.primary};">${t.locationLabel}</strong>
                          <span style="margin-left: 8px;">${escapeHtml(data.appointmentLocation)}</span>
                        </td>
                      </tr>
                      <tr>
                        <td style="padding-top: 4px;">
                          <a href="https://maps.google.com/?q=${encodeURIComponent(data.appointmentLocation)}" target="_blank" style="color: #25a0d5; font-size: 12px; font-family: 'PT Sans', Arial, sans-serif; text-decoration: none;">${t.viewOnMap} &rarr;</a>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                `
                    : ""
                }
                ${
                  data.appointmentNotes
                    ? `
                <!-- Notes Row -->
                <tr>
                  <td style="padding: 8px 0; border-top: 1px solid #e9ecef;">
                    <table width="100%" border="0" cellspacing="0" cellpadding="0">
                      <tr>
                        <td style="font-size: 14px; color: ${colors.text.secondary}; font-family: 'PT Sans', Arial, sans-serif;">
                          <strong style="color: ${colors.text.primary};">${t.notesLabel}</strong>
                        </td>
                      </tr>
                      <tr>
                        <td style="font-size: 14px; line-height: 20px; color: ${colors.text.secondary}; font-family: 'PT Sans', Arial, sans-serif; padding-top: 4px; word-wrap: break-word; word-break: break-word; overflow-wrap: break-word;">
                          ${escapeHtml(data.appointmentNotes)}
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                `
                    : ""
                }
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- Calendar Buttons -->
    ${calendarButtons}

    <!-- Tips Section -->
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: ${colors.warning.bg}; border-radius: 10px; border: 1px solid ${colors.warning.border};">
          <tr>
            <td style="padding: 20px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="font-size: 16px; font-weight: bold; color: #856404; font-family: 'PT Sans', Arial, sans-serif; padding-bottom: 10px;">
                    ${t.tipsTitle}
                  </td>
                </tr>
                ${t.tips
                  .map(
                    tip => `
                <tr>
                  <td style="font-size: 14px; line-height: 20px; color: #856404; font-family: 'PT Sans', Arial, sans-serif; padding: 4px 0 4px 15px;">
                    &bull; ${escapeHtml(tip)}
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

    <!-- Can't Make It Section -->
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: ${colors.neutral.bg}; border-radius: 10px;">
          <tr>
            <td style="padding: 20px; text-align: center;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="font-size: 16px; font-weight: bold; color: ${colors.text.error}; font-family: 'PT Sans', Arial, sans-serif; padding-bottom: 8px; text-align: center;">
                    ${t.cantMakeIt}
                  </td>
                </tr>
                <tr>
                  <td style="font-size: 14px; line-height: 20px; color: ${colors.text.secondary}; font-family: 'PT Sans', Arial, sans-serif; text-align: center; word-wrap: break-word; word-break: break-word; overflow-wrap: break-word;">
                    ${t.cantMakeItNote}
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
      <td class="text-16 lh-26 a-center" style="font-size: 16px; color: ${colors.text.brand}; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; font-weight: bold;">
        ${t.lookingForward}
      </td>
    </tr>
  `;

  return buildEmailTemplate(
    {
      title,
      heading,
      headerImage: isReminder
        ? "https://cdn-icons-png.flaticon.com/512/18349/18349414.png"
        : "https://cdn-icons-png.flaticon.com/512/190/190411.png",
      headerImageAlt: heading,
      headerImageHeight: 100,
      content,
      language: "de",
    },
    company
  );
}

/**
 * Build calendar buttons section
 */
function buildCalendarButtons(
  data: AppointmentConfirmationEmailData,
  t: typeof translations
): string {
  if (!data.googleCalendarLink && !data.outlookCalendarLink && !data.appleCalendarLink) {
    return "";
  }

  return `
    <tr>
      <td class="pb-25" style="padding-bottom: 25px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0">
          <tr>
            <td class="text-14 a-center pb-15" style="font-size: 14px; color: ${colors.text.secondary}; font-family: 'PT Sans', Arial, sans-serif; text-align: center; padding-bottom: 15px;">
              ${t.addToCalendar}
            </td>
          </tr>
          <tr>
            <td align="center">
              <table border="0" cellspacing="0" cellpadding="0">
                <tr>
                  ${
                    data.googleCalendarLink
                      ? `
                  <td style="padding: 0 5px;">
                    <table border="0" cellspacing="0" cellpadding="0" style="background: #ffffff; border: 1px solid #e0e0e0; border-radius: 8px;">
                      <tr>
                        <td style="padding: 10px 16px;">
                          <a href="${data.googleCalendarLink}" target="_blank" style="text-decoration: none; color: ${colors.text.primary}; font-family: 'PT Sans', Arial, sans-serif; font-size: 13px;">
                            Google
                          </a>
                        </td>
                      </tr>
                    </table>
                  </td>
                  `
                      : ""
                  }
                  ${
                    data.outlookCalendarLink
                      ? `
                  <td style="padding: 0 5px;">
                    <table border="0" cellspacing="0" cellpadding="0" style="background: #ffffff; border: 1px solid #e0e0e0; border-radius: 8px;">
                      <tr>
                        <td style="padding: 10px 16px;">
                          <a href="${data.outlookCalendarLink}" target="_blank" style="text-decoration: none; color: ${colors.text.primary}; font-family: 'PT Sans', Arial, sans-serif; font-size: 13px;">
                            Outlook
                          </a>
                        </td>
                      </tr>
                    </table>
                  </td>
                  `
                      : ""
                  }
                  ${
                    data.appleCalendarLink
                      ? `
                  <td style="padding: 0 5px;">
                    <table border="0" cellspacing="0" cellpadding="0" style="background: #ffffff; border: 1px solid #e0e0e0; border-radius: 8px;">
                      <tr>
                        <td style="padding: 10px 16px;">
                          <a href="${data.appleCalendarLink}" target="_blank" style="text-decoration: none; color: ${colors.text.primary}; font-family: 'PT Sans', Arial, sans-serif; font-size: 13px;">
                            Apple
                          </a>
                        </td>
                      </tr>
                    </table>
                  </td>
                  `
                      : ""
                  }
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  `;
}

/**
 * Get plain text version of the appointment confirmation email
 */
export function appointmentConfirmationEmailPlainText(
  data: AppointmentConfirmationEmailData,
  company: EmailCompanyData
): string {
  const t = translations;
  const isReminder = data.emailType === "reminder";

  const heading = isReminder ? t.reminderHeading : t.confirmationHeading;
  const intro = isReminder
    ? t.reminderIntro(data.studentFirstName, data.reminderPeriod || "bevorstehenden")
    : t.confirmationIntro(data.studentFirstName);
  const note = isReminder
    ? t.reminderNote(data.reminderPeriod || "bevorstehenden")
    : t.confirmationNote;

  const vehicleInfo = data.vehicleName
    ? data.vehicleLicensePlate
      ? `${data.vehicleName} (${data.vehicleLicensePlate})`
      : data.vehicleName
    : "";

  const classInfo =
    data.className && data.classCategory
      ? `${data.className} - ${data.classCategory}`
      : data.className || "";

  return `
${company.companyName}

${heading}
${"=".repeat(heading.length)}

${intro}

${note}

---

${data.appointmentFullDate}
${data.appointmentStartTime} - ${data.appointmentEndTime}
${data.appointmentType}

${t.instructorLabel} ${data.instructorFirstName} ${data.instructorLastName}
${classInfo ? `${t.classLabel} ${classInfo}` : ""}
${vehicleInfo ? `${t.vehicleLabel} ${vehicleInfo}` : ""}
${data.appointmentLocation ? `${t.locationLabel} ${data.appointmentLocation}` : ""}
${data.appointmentNotes ? `${t.notesLabel} ${data.appointmentNotes}` : ""}

---

${t.tipsTitle}
${t.tips.map(tip => `* ${tip}`).join("\n")}

${t.cantMakeIt}
${t.cantMakeItNote}

${t.lookingForward}

---
${company.companyAddress || ""}
${company.companyEmail || ""}
${company.companyWebsite || ""}
  `.trim();
}

export default appointmentConfirmationEmail;
