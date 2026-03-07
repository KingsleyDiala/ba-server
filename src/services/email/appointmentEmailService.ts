/**
 * Appointment Email Service
 * Handles sending appointment confirmation and reminder emails via Resend
 */

import { Resend } from "resend";
import { format } from "date-fns";
import { de } from "date-fns/locale";
import { env } from "../../config/env.js";
import prisma from "../../prismaClient.js";
import { getFahrschuleRecipientEmail } from "../../utils/email-utils.js";
import { logger } from "../../utils/logger.js";
import { getEmailCompanyData } from "../../templates/email/index.js";
import { getInvoicePDFService } from "../db/fahrschule/invoiceService.js";
import {
  appointmentConfirmationEmail,
  appointmentConfirmationEmailPlainText,
} from "../../templates/email/appointment-confirmation.js";
import type { AppointmentConfirmationEmailData } from "../../templates/email/types.js";

// Initialize Resend client
const resend = new Resend(env.RESEND_API_KEY);

interface AppointmentConfirmationEmailOptions {
  appointmentId: string;
  studentId: string;
  invoiceId?: string;
  attachInvoice?: boolean;
}

interface AppointmentReminderEmailOptions {
  appointmentId: string;
  studentId: string;
  /** Hours until the appointment (e.g., 24, 48) */
  hoursUntil?: number;
}

interface EmailResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

/**
 * Check if Resend is properly configured
 */
function isConfigured(): boolean {
  return !!(env.RESEND_API_KEY && env.RESEND_FROM_EMAIL);
}

/**
 * Check if student has email notifications enabled for lesson confirmations
 */
async function hasEmailConfirmationsEnabled(studentId: string): Promise<boolean> {
  try {
    // Get the student's account
    const account = await prisma.account.findFirst({
      where: {
        entity_type: "STUDENT",
        entity_id: studentId,
        is_active: true,
      },
      include: {
        notification_preference: true,
      },
    });

    if (!account) {
      return false;
    }

    // Check notification preferences
    const prefs = account.notification_preference;

    // If no preferences exist, default to true (send emails)
    if (!prefs) {
      return true;
    }

    // Check if email is enabled globally AND lesson confirmations specifically
    return prefs.email_enabled && prefs.email_lesson_confirmations;
  } catch (error) {
    logger.error("Error checking email preferences", error as Error);
    // Default to true on error to not miss important emails
    return true;
  }
}

/**
 * Generate calendar links for the appointment
 */
function generateCalendarLinks(
  title: string,
  startDate: Date,
  endDate: Date,
  location: string,
  description: string
): {
  googleCalendarLink: string;
  outlookCalendarLink: string;
  appleCalendarLink: string;
} {
  // Format dates for calendar URLs
  const formatDate = (date: Date) => date.toISOString().replace(/-|:|\.\d+/g, "");

  const startStr = formatDate(startDate);
  const endStr = formatDate(endDate);

  // Google Calendar
  const googleParams = new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    dates: `${startStr}/${endStr}`,
    location: location,
    details: description,
  });
  const googleCalendarLink = `https://calendar.google.com/calendar/render?${googleParams.toString()}`;

  // Outlook Calendar (web)
  const outlookParams = new URLSearchParams({
    path: "/calendar/action/compose",
    rru: "addevent",
    subject: title,
    startdt: startDate.toISOString(),
    enddt: endDate.toISOString(),
    location: location,
    body: description,
  });
  const outlookCalendarLink = `https://outlook.live.com/calendar/0/deeplink/compose?${outlookParams.toString()}`;

  // Apple Calendar (webcal - downloads .ics file)
  // For simplicity, we'll use a data URI that creates an .ics file
  const appleCalendarLink = `data:text/calendar;charset=utf-8,${encodeURIComponent(`BEGIN:VCALENDAR
VERSION:2.0
BEGIN:VEVENT
DTSTART:${startStr}
DTEND:${endStr}
SUMMARY:${title}
LOCATION:${location}
DESCRIPTION:${description.replace(/\n/g, "\\n")}
END:VEVENT
END:VCALENDAR`)}`;

  return { googleCalendarLink, outlookCalendarLink, appleCalendarLink };
}

/**
 * Build common email data from appointment
 */
async function buildEmailData(
  appointmentId: string,
  emailType: "confirmation" | "reminder",
  reminderPeriod?: string
): Promise<{
  emailData: AppointmentConfirmationEmailData;
  student: any;
  company: any;
  branchName: string;
} | null> {
  // Fetch appointment with all related data
  const appointment = await prisma.trainingAppointment.findUnique({
    where: { id: appointmentId },
    include: {
      student: {
        include: {
          branch: true,
        },
      },
      instructor: true,
      class: true,
      vehicle: true,
      product: true,
    },
  });

  if (!appointment) {
    return null;
  }

  const student = appointment.student;
  if (!student?.email) {
    return null;
  }

  // Get company data for email template
  const company = await getEmailCompanyData();
  const branchName = student.branch?.name || company.companyName || "Fahrschule";

  // Format appointment details
  const startDate = new Date(appointment.start);
  const endDate = new Date(appointment.end);

  const appointmentFullDate = format(startDate, "EEEE, d. MMMM yyyy", { locale: de });
  const appointmentDay = format(startDate, "EEE", { locale: de });
  const appointmentDate = format(startDate, "d");
  const appointmentMonth = format(startDate, "MMM", { locale: de });
  const appointmentStartTime = format(startDate, "HH:mm");
  const appointmentEndTime = format(endDate, "HH:mm");
  const appointmentType = appointment.product?.name || appointment.type || "Fahrstunde";

  const instructorFirstName = appointment.instructor?.first_name || "Ihr";
  const instructorLastName = appointment.instructor?.last_name || "Fahrlehrer";

  const location = appointment.notes || student.branch?.address || company.companyAddress || "";

  // Generate calendar links
  const calendarDescription = `${appointmentType} mit ${instructorFirstName} ${instructorLastName}${appointment.class ? ` - ${appointment.class.name}` : ""}`;
  const calendarLinks = generateCalendarLinks(
    `Fahrstunde - ${branchName}`,
    startDate,
    endDate,
    location,
    calendarDescription
  );

  const emailData: AppointmentConfirmationEmailData = {
    studentFirstName: student.first_name,
    emailType,
    reminderPeriod,
    appointmentDay,
    appointmentDate,
    appointmentMonth,
    appointmentFullDate,
    appointmentStartTime,
    appointmentEndTime,
    appointmentType,
    instructorFirstName,
    instructorLastName,
    className: appointment.class?.name,
    classCategory: appointment.class?.category,
    vehicleName: appointment.vehicle?.brand
      ? `${appointment.vehicle.brand} ${appointment.vehicle.model || ""}`
      : appointment.vehicle?.name,
    vehicleLicensePlate: appointment.vehicle?.license_plate || undefined,
    appointmentLocation: location || undefined,
    appointmentNotes: appointment.notes || undefined,
    googleCalendarLink: calendarLinks.googleCalendarLink,
    outlookCalendarLink: calendarLinks.outlookCalendarLink,
    appleCalendarLink: calendarLinks.appleCalendarLink,
    branchName,
    language: "de",
  };

  return { emailData, student, company, branchName };
}

/**
 * Send appointment confirmation email to student
 */
async function sendAppointmentConfirmationEmail(
  options: AppointmentConfirmationEmailOptions
): Promise<EmailResult> {
  const { appointmentId, studentId, invoiceId, attachInvoice = false } = options;

  // Check configuration
  if (!isConfigured()) {
    logger.warn("Resend not configured. Appointment confirmation email not sent.");
    if (process.env.NODE_ENV === "development") {
      logger.debug("Development Mode - Appointment email would be sent", { appointmentId });
    }
    return { success: false, error: "Resend not configured" };
  }

  // Check if student has email confirmations enabled
  const emailEnabled = await hasEmailConfirmationsEnabled(studentId);
  if (!emailEnabled) {
    return { success: true, messageId: "skipped-disabled" };
  }

  try {
    const result = await buildEmailData(appointmentId, "confirmation");
    if (!result) {
      return { success: false, error: "Appointment or student not found" };
    }

    const { emailData, student, company, branchName } = result;

    // Build email content using new template
    const html = appointmentConfirmationEmail(emailData, company);
    const text = appointmentConfirmationEmailPlainText(emailData, company);

    // Build email subject
    let subject = `✅ Termin bestätigt: ${emailData.appointmentFullDate} um ${emailData.appointmentStartTime} - ${branchName}`;

    // Apply development/admin email override if configured
    const {
      email: recipientEmail,
      overridden,
      originalEmail,
    } = await getFahrschuleRecipientEmail(student.email);
    const finalRecipient = recipientEmail;
    if (overridden) {
      subject = `[→ ${originalEmail}] ${subject}`;
    }

    // Prepare attachments
    const attachments: { content: Buffer; filename: string }[] = [];

    // Attach invoice PDF if requested and available
    if (attachInvoice && invoiceId) {
      try {
        const pdfBuffer = await getInvoicePDFService(invoiceId);
        if (pdfBuffer) {
          // Get invoice number for filename
          const invoice = await prisma.trainingInvoice.findUnique({
            where: { id: invoiceId },
            select: { invoice_number_formatted: true },
          });
          const invoiceNumber = invoice?.invoice_number_formatted || "Rechnung";
          attachments.push({
            content: pdfBuffer,
            filename: `${invoiceNumber.replace(/[^a-zA-Z0-9-]/g, "_")}.pdf`,
          });
        }
      } catch (error) {
        logger.error("Failed to attach invoice PDF", error as Error);
        // Continue sending email without attachment
      }
    }

    // Send email via Resend
    const { data, error } = await resend.emails.send({
      from: env.RESEND_FROM_EMAIL,
      to: finalRecipient,
      subject,
      html,
      text,
      attachments: attachments.length > 0 ? attachments : undefined,
    });

    if (error) {
      logger.error("Resend error", {
        name: error.name,
        message: error.message,
      });
      return {
        success: false,
        error: error.message || "Failed to send email",
      };
    }

    return { success: true, messageId: data?.id };
  } catch (error: any) {
    logger.error("Failed to send appointment confirmation email", { error: error.message });

    return {
      success: false,
      error: error.message || "Failed to send email",
    };
  }
}

/**
 * Send appointment reminder email to student
 */
async function sendAppointmentReminderEmail(
  options: AppointmentReminderEmailOptions
): Promise<EmailResult> {
  const { appointmentId, studentId, hoursUntil = 24 } = options;

  // Check configuration
  if (!isConfigured()) {
    logger.warn("Resend not configured. Appointment reminder email not sent.");
    return { success: false, error: "Resend not configured" };
  }

  // Check if student has email confirmations enabled
  const emailEnabled = await hasEmailConfirmationsEnabled(studentId);
  if (!emailEnabled) {
    return { success: true, messageId: "skipped-disabled" };
  }

  try {
    // Build reminder period string
    let reminderPeriod: string;
    if (hoursUntil === 24) {
      reminderPeriod = "morgigen";
    } else if (hoursUntil === 48) {
      reminderPeriod = "übermorgen stattfindenden";
    } else if (hoursUntil < 24) {
      reminderPeriod = `in ${hoursUntil} Stunden stattfindenden`;
    } else {
      const days = Math.round(hoursUntil / 24);
      reminderPeriod = `in ${days} Tagen stattfindenden`;
    }

    const result = await buildEmailData(appointmentId, "reminder", reminderPeriod);
    if (!result) {
      return { success: false, error: "Appointment or student not found" };
    }

    const { emailData, student, company, branchName } = result;

    // Build email content using new template
    const html = appointmentConfirmationEmail(emailData, company);
    const text = appointmentConfirmationEmailPlainText(emailData, company);

    // Build email subject
    let subject = `⏰ Terminerinnerung: ${emailData.appointmentFullDate} um ${emailData.appointmentStartTime} - ${branchName}`;

    // Apply development/admin email override if configured
    const {
      email: reminderRecipientEmail,
      overridden: reminderOverridden,
      originalEmail: reminderOriginalEmail,
    } = await getFahrschuleRecipientEmail(student.email);
    const finalRecipient = reminderRecipientEmail;
    if (reminderOverridden) {
      subject = `[→ ${reminderOriginalEmail}] ${subject}`;
    }

    // Send email via Resend
    const { data, error } = await resend.emails.send({
      from: env.RESEND_FROM_EMAIL,
      to: finalRecipient,
      subject,
      html,
      text,
    });

    if (error) {
      logger.error("Resend error", {
        name: error.name,
        message: error.message,
      });
      return {
        success: false,
        error: error.message || "Failed to send email",
      };
    }

    return { success: true, messageId: data?.id };
  } catch (error: any) {
    logger.error("Failed to send appointment reminder email", { error: error.message });

    return {
      success: false,
      error: error.message || "Failed to send email",
    };
  }
}

export {
  sendAppointmentConfirmationEmail,
  sendAppointmentReminderEmail,
  hasEmailConfirmationsEnabled,
  isConfigured,
  type AppointmentConfirmationEmailOptions,
  type AppointmentReminderEmailOptions,
  type EmailResult,
};
