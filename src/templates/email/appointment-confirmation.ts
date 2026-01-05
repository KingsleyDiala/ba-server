/**
 * Appointment Confirmation/Reminder Email Template
 * Professional, mobile-responsive email template for appointment confirmations and reminders.
 */

import type { EmailCompanyData, AppointmentConfirmationEmailData } from "./types.js";

/**
 * German strings for appointment emails
 */
const translations = {
  de: {
    confirmationTitle: "Termin bestätigt!",
    reminderTitle: "Terminerinnerung!",
    confirmationHeading: "Termin bestätigt",
    reminderHeading: "Terminerinnerung",
    confirmationIntro: (name: string) =>
      `Hallo ${name}, Ihr Fahrstunden-Termin wurde erfolgreich gebucht!`,
    reminderIntro: (name: string, _period: string) =>
      `Hallo ${name}, Ihr Fahrstunden-Termin steht bevor!`,
    reminderNote: (period: string) =>
      `Dies ist eine freundliche Erinnerung an Ihren ${period} Termin. Bitte kommen Sie pünktlich und bringen Sie Ihren Führerschein mit.`,
    confirmationNote: "Bitte kommen Sie pünktlich und bringen Sie Ihren Führerschein mit.",
    instructorLabel: "Fahrlehrer:",
    classLabel: "Klasse:",
    vehicleLabel: "Fahrzeug:",
    locationLabel: "Treffpunkt:",
    notesLabel: "Hinweise:",
    tipsTitle: "Wichtige Hinweise:",
    tips: [
      "Bitte kommen Sie 10 Minuten vor Termin",
      "Bringen Sie Ihren Führerschein und Ausweis mit",
      "Bei Verspätung oder Ausfall kontaktieren Sie uns rechtzeitig",
    ],
    addToCalendar: "Zum Kalender hinzufügen:",
    cantMakeIt: "Termin absagen?",
    cantMakeItNote:
      "Falls Sie den Termin nicht wahrnehmen können, stornieren Sie bitte rechtzeitig über die App oder kontaktieren Sie uns.",
    lookingForward: "Wir freuen uns auf Ihre Fahrstunde!",
    viewOnMap: "Auf Karte anzeigen",
    downloadApp: "App herunterladen",
    followUs: "Folgen Sie uns",
    needHelp: "Fragen? Kontaktieren Sie uns:",
  },
  en: {
    confirmationTitle: "Appointment confirmed!",
    reminderTitle: "Appointment reminder!",
    confirmationHeading: "Appointment confirmed",
    reminderHeading: "Appointment reminder",
    confirmationIntro: (name: string) =>
      `Hello ${name}, your driving lesson has been successfully booked!`,
    reminderIntro: (name: string, _period: string) =>
      `Hello ${name}, your driving lesson is coming up!`,
    reminderNote: (period: string) =>
      `This is a friendly reminder about your ${period} appointment. Please arrive on time and bring your driver's license.`,
    confirmationNote: "Please arrive on time and bring your driver's license.",
    instructorLabel: "Instructor:",
    classLabel: "Class:",
    vehicleLabel: "Vehicle:",
    locationLabel: "Meeting point:",
    notesLabel: "Notes:",
    tipsTitle: "Important notes:",
    tips: [
      "Please arrive 10 minutes before your appointment",
      "Bring your driver's license and ID",
      "Contact us promptly if you'll be late or can't attend",
    ],
    addToCalendar: "Add to calendar:",
    cantMakeIt: "Can't make it?",
    cantMakeItNote: "If you can't attend, please cancel in time via the app or contact us.",
    lookingForward: "We look forward to seeing you!",
    viewOnMap: "View on map",
    downloadApp: "Download app",
    followUs: "Follow us",
    needHelp: "Questions? Contact us:",
  },
};

/**
 * Generate the appointment confirmation/reminder email HTML
 */
export function appointmentConfirmationEmail(
  data: AppointmentConfirmationEmailData,
  company: EmailCompanyData
): string {
  const lang = data.language || "de";
  const t = translations[lang];
  const isReminder = data.emailType === "reminder";

  const title = isReminder ? t.reminderTitle : t.confirmationTitle;
  const heading = isReminder ? t.reminderHeading : t.confirmationHeading;
  const intro = isReminder
    ? t.reminderIntro(data.studentFirstName, data.reminderPeriod || "bevorstehenden")
    : t.confirmationIntro(data.studentFirstName);
  const note = isReminder
    ? t.reminderNote(data.reminderPeriod || "bevorstehenden")
    : t.confirmationNote;

  // Build vehicle info string
  const vehicleInfo = data.vehicleName
    ? data.vehicleLicensePlate
      ? `${data.vehicleName} (${data.vehicleLicensePlate})`
      : data.vehicleName
    : "";

  // Build class info string
  const classInfo =
    data.className && data.classCategory
      ? `${data.className} - ${data.classCategory}`
      : data.className || "";

  // Build calendar buttons section
  const calendarButtons = buildCalendarButtons(data, t);

  // Build social links section
  const socialLinks = buildSocialLinks(company);

  return `
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <!--[if gte mso 9]>
  <xml>
    <o:OfficeDocumentSettings>
      <o:AllowPNG/>
      <o:PixelsPerInch>96</o:PixelsPerInch>
    </o:OfficeDocumentSettings>
  </xml>
  <![endif]-->
  <meta http-equiv="Content-type" content="text/html; charset=utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
  <meta http-equiv="X-UA-Compatible" content="IE=edge" />
  <meta name="format-detection" content="date=no" />
  <meta name="format-detection" content="address=no" />
  <meta name="format-detection" content="telephone=no" />
  <meta name="x-apple-disable-message-reformatting" />
  <!--[if !mso]><!-->
  <link href="https://fonts.googleapis.com/css?family=PT+Sans:400,400i,700,700i&display=swap" rel="stylesheet" />
  <!--<![endif]-->
  <title>${title}</title>
  <!--[if gte mso 9]>
  <style type="text/css" media="all">
    sup { font-size: 100% !important; }
  </style>
  <![endif]-->
  <style type="text/css" media="screen">
    body { padding: 0 !important; margin: 0 auto !important; display: block !important; min-width: 100% !important; width: 100% !important; background: #f4ecfa; -webkit-text-size-adjust: none; }
    a { color: #0a3172; text-decoration: none; }
    p { padding: 0 !important; margin: 0 !important; }
    img { margin: 0 !important; -ms-interpolation-mode: bicubic; }
    a[x-apple-data-detectors] { color: inherit !important; text-decoration: inherit !important; font-size: inherit !important; font-family: inherit !important; font-weight: inherit !important; line-height: inherit !important; }
    .btn-16 a { display: block; padding: 15px 35px; text-decoration: none; }
    .btn-20 a { display: block; padding: 15px 35px; text-decoration: none; }
    .l-white a { color: #ffffff; }
    .l-black a { color: #282828; }
    .l-grey a { color: #6e6e6e; }
    .l-purple a { color: #0a3172; }
    .gradient { background: linear-gradient(to right, #25a0d5 0%, #0a3172 100%); }
    .btn-secondary { border-radius: 10px; background: linear-gradient(to right, #25a0d5 0%, #0a3172 100%); }
    @media only screen and (max-device-width: 480px), only screen and (max-width: 480px) {
      .mpx-10 { padding-left: 10px !important; padding-right: 10px !important; }
      .mpx-15 { padding-left: 15px !important; padding-right: 15px !important; }
      u + .body .gwfw { width: 100% !important; width: 100vw !important; }
      .td, .m-shell { width: 100% !important; min-width: 100% !important; }
      .mt-left { text-align: left !important; }
      .mt-center { text-align: center !important; }
      .mt-right { text-align: right !important; }
      .me-left { margin-right: auto !important; }
      .me-center { margin: 0 auto !important; }
      .me-right { margin-left: auto !important; }
      .mh-auto { height: auto !important; }
      .mw-auto { width: auto !important; }
      .fluid-img img { width: 100% !important; max-width: 100% !important; height: auto !important; }
      .column, .column-top, .column-dir-top { float: left !important; width: 100% !important; display: block !important; }
      .m-hide { display: none !important; width: 0 !important; height: 0 !important; font-size: 0 !important; line-height: 0 !important; min-height: 0 !important; }
      .m-block { display: block !important; }
      .mw-15 { width: 15px !important; }
      .mw-2p { width: 2% !important; }
      .mw-32p { width: 32% !important; }
      .mw-49p { width: 49% !important; }
      .mw-50p { width: 50% !important; }
      .mw-100p { width: 100% !important; }
      .mmt-0 { margin-top: 0 !important; }
      .appointment-card { margin: 15px 0 !important; padding: 15px !important; }
      .appointment-date-mobile { text-align: center !important; margin-bottom: 15px !important; }
      .appointment-time-mobile { text-align: center !important; margin-bottom: 20px !important; }
      .appointment-detail-mobile { margin-bottom: 15px !important; padding-bottom: 15px !important; border-bottom: 1px solid #e9ecef !important; }
      .appointment-detail-mobile:last-child { border-bottom: none !important; margin-bottom: 0 !important; }
      .calendar-buttons-mobile { width: 100% !important; }
      .calendar-btn-mobile { width: 100% !important; margin-bottom: 10px !important; min-width: auto !important; }
      .calendar-btn-mobile table { width: 100% !important; }
      .mobile-small-text { font-size: 12px !important; line-height: 16px !important; }
      .mobile-center { text-align: center !important; }
      .mobile-padding { padding: 10px !important; }
      .mobile-margin-bottom { margin-bottom: 15px !important; }
    }
  </style>
</head>
<body class="body" style="padding: 0 !important; margin: 0 auto !important; display: block !important; min-width: 100% !important; width: 100% !important; background: #f4ecfa; -webkit-text-size-adjust: none;">
<div>
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="margin: 0; padding: 0; width: 100%; height: 100%" bgcolor="#f4ecfa" class="gwfw">
    <tr>
      <td style="margin: 0; padding: 0; width: 100%; height: 100%" align="center" valign="top">
        <table width="600" border="0" cellspacing="0" cellpadding="0" class="m-shell">
          <tr>
            <td class="td" style="width: 600px; min-width: 600px; font-size: 0pt; line-height: 0pt; padding: 0; margin: 0; font-weight: normal;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td class="mpx-10">
                    <!-- Top -->
                    <table width="100%" border="0" cellspacing="0" cellpadding="0">
                      <tr>
                        <td class="text-12 c-grey l-grey a-right py-20" style="font-size: 12px; line-height: 16px; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; color: #6e6e6e; text-align: right; padding-top: 20px; padding-bottom: 20px;">
                          ${company.companyWebsite ? `<a href="${company.companyWebsite}" target="_blank" class="link c-grey" style="text-decoration: none; color: #6e6e6e"><span class="link c-grey" style="text-decoration: none; color: #6e6e6e">${company.companyName}</span></a>` : `<span style="color: #6e6e6e">${company.companyName}</span>`}
                        </td>
                      </tr>
                    </table>
                    <!-- END Top -->

                    <!-- Container -->
                    <table width="100%" border="0" cellspacing="0" cellpadding="0">
                      <tr>
                        <td class="gradient pt-10" style="border-radius: 10px 10px 0 0; padding-top: 10px;" bgcolor="#0a3172">
                          <table width="100%" border="0" cellspacing="0" cellpadding="0">
                            <tr>
                              <td style="border-radius: 10px 10px 0 0" bgcolor="#ffffff">
                                <!-- Logo -->
                                <table width="100%" border="0" cellspacing="0" cellpadding="0">
                                  <tr>
                                    <td class="img-center p-30 px-15" style="font-size: 0pt; line-height: 0pt; text-align: center; padding: 30px; padding-left: 15px; padding-right: 15px;">
                                      ${company.companyLogo ? `${company.companyWebsite ? `<a href="${company.companyWebsite}" target="_blank">` : ""}<img src="${company.companyLogo}" width="212" height="auto" border="0" alt="${company.companyName || "Logo"}" />${company.companyWebsite ? "</a>" : ""}` : ""}
                                    </td>
                                  </tr>
                                </table>
                                <!-- END Logo -->

                                <!-- Main -->
                                <table width="100%" border="0" cellspacing="0" cellpadding="0">
                                  <tr>
                                    <td class="px-50 mpx-15" style="padding-left: 50px; padding-right: 50px;">
                                      <!-- Section - Intro -->
                                      <table width="100%" border="0" cellspacing="0" cellpadding="0">
                                        <tr>
                                          <td class="pb-50" style="padding-bottom: 50px">
                                            <table width="100%" border="0" cellspacing="0" cellpadding="0">
                                              <tr>
                                                <td class="fluid-img img-center pb-50" style="font-size: 0pt; line-height: 0pt; text-align: center; padding-bottom: 50px;">
                                                  <img src="${isReminder ? "https://cdn-icons-png.flaticon.com/512/18349/18349414.png" : "https://cdn-icons-png.flaticon.com/512/190/190411.png"}" width="auto" height="200" border="0" alt="${heading}" />
                                                </td>
                                              </tr>
                                              <tr>
                                                <td class="title-36 a-center pb-15" style="font-size: 36px; line-height: 40px; color: #282828; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; text-align: center; padding-bottom: 15px;">
                                                  <strong>${title}</strong>
                                                </td>
                                              </tr>
                                              <tr>
                                                <td class="title-22 a-center pb-15" style="font-size: 22px; line-height: 26px; color: #282828; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; text-align: center; padding-bottom: 15px;">
                                                  ${intro}
                                                </td>
                                              </tr>
                                              <tr>
                                                <td class="text-16 lh-26 a-center pb-25" style="font-size: 16px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; padding-bottom: 25px;">
                                                  ${note}
                                                </td>
                                              </tr>
                                              <tr>
                                                <td class="pb-30" style="padding-bottom: 30px;">
                                                  <table width="100%" border="0" cellspacing="0" cellpadding="0">
                                                    <tr>
                                                      <td class="img" height="1" bgcolor="#ebebeb" style="font-size: 0pt; line-height: 0pt; text-align: left;">&nbsp;</td>
                                                    </tr>
                                                  </table>
                                                </td>
                                              </tr>
                                              <tr>
                                                <td class="pb-30" style="padding-bottom: 30px;">
                                                  <!-- Appointment Details Card -->
                                                  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background: #f8f9fa; border-radius: 12px; border-left: 4px solid #25a0d5;">
                                                    <tr>
                                                      <td style="padding: 25px;">
                                                        <table width="100%" border="0" cellspacing="0" cellpadding="0">
                                                          <!-- Date and Time Row -->
                                                          <tr>
                                                            <td style="padding-bottom: 20px;">
                                                              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                                                                <tr>
                                                                  <th class="column-top" valign="top" width="80" style="font-size: 0pt; line-height: 0pt; padding: 0; margin: 0; font-weight: normal; vertical-align: top;">
                                                                    <table border="0" cellspacing="0" cellpadding="0" style="background: #25a0d5; border-radius: 8px; text-align: center; width: 70px;">
                                                                      <tr>
                                                                        <td style="padding: 12px; color: white; font-weight: bold; font-size: 12px; font-family: 'PT Sans', Arial, sans-serif;">
                                                                          ${data.appointmentDay}<br />
                                                                          <span style="font-size: 18px;">${data.appointmentDate}</span><br />
                                                                          ${data.appointmentMonth}
                                                                        </td>
                                                                      </tr>
                                                                    </table>
                                                                  </th>
                                                                  <th class="column-top" valign="top" width="20" style="font-size: 0pt; line-height: 0pt; padding: 0; margin: 0; font-weight: normal; vertical-align: top;"></th>
                                                                  <th class="column-top" valign="top" style="font-size: 0pt; line-height: 0pt; padding: 0; margin: 0; font-weight: normal; vertical-align: top;">
                                                                    <table width="100%" border="0" cellspacing="0" cellpadding="0">
                                                                      <tr>
                                                                        <td class="title-20 pb-5" style="font-size: 20px; line-height: 24px; color: #282828; font-family: 'PT Sans', Arial, sans-serif; text-align: left; min-width: auto !important; padding-bottom: 5px;">
                                                                          <strong>${data.appointmentStartTime} - ${data.appointmentEndTime}</strong>
                                                                        </td>
                                                                      </tr>
                                                                      <tr>
                                                                        <td class="text-16" style="font-size: 16px; line-height: 20px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; text-align: left; min-width: auto !important;">
                                                                          ${data.appointmentType}
                                                                        </td>
                                                                      </tr>
                                                                    </table>
                                                                  </th>
                                                                </tr>
                                                              </table>
                                                            </td>
                                                          </tr>
                                                          <!-- Instructor Row -->
                                                          <tr>
                                                            <td class="mobile-stack" style="padding: 10px 0; border-top: 1px solid #e9ecef;">
                                                              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                                                                <tr>
                                                                  <th class="column-top mobile-full-width" valign="top" width="240" style="font-size: 0pt; line-height: 0pt; padding: 0; margin: 0; font-weight: normal; vertical-align: top;">
                                                                    <table width="100%" border="0" cellspacing="0" cellpadding="0">
                                                                      <tr>
                                                                        <td class="title-16 pb-5 mobile-text-14" style="font-size: 16px; line-height: 20px; color: #282828; font-family: 'PT Sans', Arial, sans-serif; text-align: left; min-width: auto !important; padding-bottom: 5px;">
                                                                          <strong>${t.instructorLabel}</strong>
                                                                        </td>
                                                                      </tr>
                                                                      <tr>
                                                                        <td class="text-14 mobile-text-13" style="font-size: 14px; line-height: 18px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; text-align: left; min-width: auto !important;">
                                                                          ${data.instructorFirstName} ${data.instructorLastName}
                                                                        </td>
                                                                      </tr>
                                                                    </table>
                                                                  </th>
                                                                  <th class="column-top mpb-15" valign="top" width="20" style="font-size: 0pt; line-height: 0pt; padding: 0; margin: 0; font-weight: normal; vertical-align: top;"></th>
                                                                  ${
                                                                    classInfo
                                                                      ? `
                                                                  <th class="column-top mobile-full-width" valign="top" width="240" style="font-size: 0pt; line-height: 0pt; padding: 0; margin: 0; font-weight: normal; vertical-align: top;">
                                                                    <table width="100%" border="0" cellspacing="0" cellpadding="0">
                                                                      <tr>
                                                                        <td class="title-16 pb-5 mobile-text-14" style="font-size: 16px; line-height: 20px; color: #282828; font-family: 'PT Sans', Arial, sans-serif; text-align: left; min-width: auto !important; padding-bottom: 5px;">
                                                                          <strong>${t.classLabel}</strong>
                                                                        </td>
                                                                      </tr>
                                                                      <tr>
                                                                        <td class="text-14 mobile-text-13" style="font-size: 14px; line-height: 18px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; text-align: left; min-width: auto !important;">
                                                                          ${classInfo}
                                                                        </td>
                                                                      </tr>
                                                                    </table>
                                                                  </th>
                                                                  `
                                                                      : ""
                                                                  }
                                                                </tr>
                                                              </table>
                                                            </td>
                                                          </tr>
                                                          ${
                                                            vehicleInfo
                                                              ? `
                                                          <!-- Vehicle Row -->
                                                          <tr>
                                                            <td style="padding: 10px 0; border-top: 1px solid #e9ecef;">
                                                              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                                                                <tr>
                                                                  <td class="title-16 pb-5" style="font-size: 16px; line-height: 20px; color: #282828; font-family: 'PT Sans', Arial, sans-serif; text-align: left; min-width: auto !important; padding-bottom: 5px;">
                                                                    <strong>${t.vehicleLabel}</strong>
                                                                  </td>
                                                                </tr>
                                                                <tr>
                                                                  <td class="text-14" style="font-size: 14px; line-height: 18px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; text-align: left; min-width: auto !important;">
                                                                    ${vehicleInfo}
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
                                                            <td style="padding: 10px 0; border-top: 1px solid #e9ecef;">
                                                              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                                                                <tr>
                                                                  <td class="title-16 pb-5" style="font-size: 16px; line-height: 20px; color: #282828; font-family: 'PT Sans', Arial, sans-serif; text-align: left; min-width: auto !important; padding-bottom: 5px;">
                                                                    <strong>${t.locationLabel}</strong>
                                                                  </td>
                                                                </tr>
                                                                <tr>
                                                                  <td class="text-14" style="font-size: 14px; line-height: 18px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; text-align: left; min-width: auto !important;">
                                                                    ${data.appointmentLocation}
                                                                    <a href="https://maps.google.com/?q=${encodeURIComponent(data.appointmentLocation)}" target="_blank" style="color: #25a0d5; margin-left: 10px; font-size: 12px;">${t.viewOnMap} &rarr;</a>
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
                                                            <td style="padding: 10px 0; border-top: 1px solid #e9ecef;">
                                                              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                                                                <tr>
                                                                  <td class="title-16 pb-5" style="font-size: 16px; line-height: 20px; color: #282828; font-family: 'PT Sans', Arial, sans-serif; text-align: left; min-width: auto !important; padding-bottom: 5px;">
                                                                    <strong>${t.notesLabel}</strong>
                                                                  </td>
                                                                </tr>
                                                                <tr>
                                                                  <td class="text-14" style="font-size: 14px; line-height: 18px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; text-align: left; min-width: auto !important;">
                                                                    ${data.appointmentNotes}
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
                                                  <!-- END Appointment Details Card -->
                                                </td>
                                              </tr>

                                              <!-- Calendar Buttons -->
                                              ${calendarButtons}

                                              <!-- Tips Section -->
                                              <tr>
                                                <td class="pb-30" style="padding-bottom: 30px;">
                                                  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #fff3cd; border-radius: 10px; border: 1px solid #ffc107;">
                                                    <tr>
                                                      <td style="padding: 20px;">
                                                        <table width="100%" border="0" cellspacing="0" cellpadding="0">
                                                          <tr>
                                                            <td style="font-size: 16px; font-weight: bold; color: #856404; font-family: 'PT Sans', Arial, sans-serif; padding-bottom: 12px;">
                                                              ${t.tipsTitle}
                                                            </td>
                                                          </tr>
                                                          ${t.tips
                                                            .map(
                                                              tip => `
                                                          <tr>
                                                            <td style="font-size: 14px; color: #856404; font-family: 'PT Sans', Arial, sans-serif; padding: 4px 0 4px 15px;">
                                                              &bull; ${tip}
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
                                                <td class="pb-30" style="padding-bottom: 30px;">
                                                  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f8f9fa; border-radius: 10px;">
                                                    <tr>
                                                      <td style="padding: 20px; text-align: center;">
                                                        <table width="100%" border="0" cellspacing="0" cellpadding="0">
                                                          <tr>
                                                            <td style="font-size: 16px; font-weight: bold; color: #dc3545; font-family: 'PT Sans', Arial, sans-serif; padding-bottom: 8px; text-align: center;">
                                                              ${t.cantMakeIt}
                                                            </td>
                                                          </tr>
                                                          <tr>
                                                            <td style="font-size: 14px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; text-align: center;">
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
                                                <td class="text-18 lh-26 a-center pb-30" style="font-size: 18px; color: #0a3172; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; line-height: 26px; text-align: center; padding-bottom: 30px; font-weight: bold;">
                                                  ${t.lookingForward}
                                                </td>
                                              </tr>
                                            </table>
                                          </td>
                                        </tr>
                                      </table>
                                      <!-- END Section - Intro -->
                                    </td>
                                  </tr>
                                </table>
                                <!-- END Main -->
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>
                    <!-- END Container -->

                    <!-- Footer -->
                    <table width="100%" border="0" cellspacing="0" cellpadding="0">
                      <tr>
                        <td class="p-30 mpx-15" style="padding: 30px;">
                          <table width="100%" border="0" cellspacing="0" cellpadding="0">
                            <!-- App Download -->
                            ${
                              company.appStoreUrl || company.googlePlayUrl
                                ? `
                            <tr>
                              <td class="pb-20" style="padding-bottom: 20px; text-align: center;">
                                <table border="0" cellspacing="0" cellpadding="0" align="center">
                                  <tr>
                                    <td style="font-size: 14px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; padding-bottom: 10px; text-align: center;">
                                      ${t.downloadApp}
                                    </td>
                                  </tr>
                                  <tr>
                                    <td style="text-align: center;">
                                      ${company.appStoreUrl ? `<a href="${company.appStoreUrl}" target="_blank" style="margin-right: 10px;"><img src="https://upload.wikimedia.org/wikipedia/commons/3/3c/Download_on_the_App_Store_Badge.svg" width="120" height="40" alt="App Store" border="0" /></a>` : ""}
                                      ${company.googlePlayUrl ? `<a href="${company.googlePlayUrl}" target="_blank"><img src="https://upload.wikimedia.org/wikipedia/commons/7/78/Google_Play_Store_badge_EN.svg" width="135" height="40" alt="Google Play" border="0" /></a>` : ""}
                                    </td>
                                  </tr>
                                </table>
                              </td>
                            </tr>
                            `
                                : ""
                            }

                            <!-- Social Links -->
                            ${socialLinks}

                            <!-- Contact Info -->
                            <tr>
                              <td class="text-14 a-center pb-10" style="font-size: 14px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; text-align: center; padding-bottom: 10px;">
                                ${t.needHelp}
                              </td>
                            </tr>
                            <tr>
                              <td class="text-14 a-center l-grey" style="font-size: 14px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; text-align: center;">
                                ${company.companyPhoneOne ? `<a href="tel:${company.companyPhoneOne}" style="color: #0a3172; text-decoration: none;">${company.companyPhoneOne}</a>` : ""}
                                ${company.companyPhoneOne && company.companyEmail ? " | " : ""}
                                ${company.companyEmail ? `<a href="mailto:${company.companyEmail}" style="color: #0a3172; text-decoration: none;">${company.companyEmail}</a>` : ""}
                              </td>
                            </tr>
                            <tr>
                              <td class="text-12 a-center pt-10" style="font-size: 12px; color: #999999; font-family: 'PT Sans', Arial, sans-serif; text-align: center; padding-top: 10px;">
                                ${company.companyAddress || ""}
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>
                    <!-- END Footer -->
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</div>
</body>
</html>
`.trim();
}

/**
 * Build calendar buttons section
 */
function buildCalendarButtons(
  data: AppointmentConfirmationEmailData,
  t: typeof translations.de
): string {
  if (!data.googleCalendarLink && !data.outlookCalendarLink && !data.appleCalendarLink) {
    return "";
  }

  return `
    <tr>
      <td class="pb-30" style="padding-bottom: 30px;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0">
          <tr>
            <td class="text-14 a-center pb-15" style="font-size: 14px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif; text-align: center; padding-bottom: 15px;">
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
                  <td class="calendar-btn-mobile" style="padding: 0 5px;">
                    <table border="0" cellspacing="0" cellpadding="0" style="background: #ffffff; border: 1px solid #e0e0e0; border-radius: 8px;">
                      <tr>
                        <td style="padding: 10px 20px;">
                          <a href="${data.googleCalendarLink}" target="_blank" style="text-decoration: none; color: #282828; font-family: 'PT Sans', Arial, sans-serif; font-size: 13px; display: flex; align-items: center;">
                            <img src="https://cdn-icons-png.flaticon.com/512/2991/2991148.png" width="20" height="20" alt="Google" style="margin-right: 8px;" />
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
                  <td class="calendar-btn-mobile" style="padding: 0 5px;">
                    <table border="0" cellspacing="0" cellpadding="0" style="background: #ffffff; border: 1px solid #e0e0e0; border-radius: 8px;">
                      <tr>
                        <td style="padding: 10px 20px;">
                          <a href="${data.outlookCalendarLink}" target="_blank" style="text-decoration: none; color: #282828; font-family: 'PT Sans', Arial, sans-serif; font-size: 13px; display: flex; align-items: center;">
                            <img src="https://cdn-icons-png.flaticon.com/512/732/732223.png" width="20" height="20" alt="Outlook" style="margin-right: 8px;" />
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
                  <td class="calendar-btn-mobile" style="padding: 0 5px;">
                    <table border="0" cellspacing="0" cellpadding="0" style="background: #ffffff; border: 1px solid #e0e0e0; border-radius: 8px;">
                      <tr>
                        <td style="padding: 10px 20px;">
                          <a href="${data.appleCalendarLink}" target="_blank" style="text-decoration: none; color: #282828; font-family: 'PT Sans', Arial, sans-serif; font-size: 13px; display: flex; align-items: center;">
                            <img src="https://cdn-icons-png.flaticon.com/512/0/747.png" width="20" height="20" alt="Apple" style="margin-right: 8px;" />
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
 * Build social links section
 */
function buildSocialLinks(company: EmailCompanyData): string {
  const hasAnyLink =
    company.facebookUrl || company.instagramUrl || company.twitterUrl || company.linkedinUrl;

  if (!hasAnyLink) {
    return "";
  }

  return `
    <tr>
      <td class="pb-20" style="padding-bottom: 20px; text-align: center;">
        <table border="0" cellspacing="0" cellpadding="0" align="center">
          <tr>
            ${company.facebookUrl ? `<td style="padding: 0 8px;"><a href="${company.facebookUrl}" target="_blank"><img src="https://cdn-icons-png.flaticon.com/512/733/733547.png" width="24" height="24" alt="Facebook" border="0" /></a></td>` : ""}
            ${company.instagramUrl ? `<td style="padding: 0 8px;"><a href="${company.instagramUrl}" target="_blank"><img src="https://cdn-icons-png.flaticon.com/512/733/733558.png" width="24" height="24" alt="Instagram" border="0" /></a></td>` : ""}
            ${company.twitterUrl ? `<td style="padding: 0 8px;"><a href="${company.twitterUrl}" target="_blank"><img src="https://cdn-icons-png.flaticon.com/512/733/733579.png" width="24" height="24" alt="Twitter" border="0" /></a></td>` : ""}
            ${company.linkedinUrl ? `<td style="padding: 0 8px;"><a href="${company.linkedinUrl}" target="_blank"><img src="https://cdn-icons-png.flaticon.com/512/733/733561.png" width="24" height="24" alt="LinkedIn" border="0" /></a></td>` : ""}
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
  const lang = data.language || "de";
  const t = translations[lang];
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

${t.needHelp}
${company.companyPhoneOne || ""} | ${company.companyEmail || ""}
${company.companyAddress || ""}
  `.trim();
}

export default appointmentConfirmationEmail;
