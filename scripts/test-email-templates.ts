/**
 * Email Template Testing Script
 * Sends test emails one at a time for visual review
 *
 * Usage: npx tsx scripts/test-email-templates.ts [template-number]
 *
 * Templates:
 * 1. Bestätigungscode
 * 2. Willkommen
 * 3. Passwort festlegen
 * 4. E-Mail bestätigt
 * 5. Datenschutz
 * 6. Passwort geändert
 * 7. Passwort zurücksetzen
 * 8. Rechnung
 * 9. Zahlungserinnerung
 * 10. Gutschrift
 * 11. Rechnung storniert
 * 12. Fahrstunde gebucht
 * 13. Fahrstundenerinnerung
 * 14. Fahrstunde storniert
 * 15. Prüfung gebucht
 * 16. Prüfungsergebnis
 * 17. Dokument genehmigt
 * 18. Dokument abgelehnt
 * 19. Bewertungsübersicht
 */

import { Resend } from "resend";
import { env } from "../src/config/env.js";
import { getRecipientEmail } from "../src/utils/email-utils.js";
import { getEmailCompanyData } from "../src/templates/email/email-service.js";

// Import all email templates
import {
  twoFactorCodeEmail,
  twoFactorCodeEmailPlainText,
} from "../src/templates/email/two-factor-code.js";
import {
  studentWelcomeEmail,
  studentWelcomeEmailPlainText,
} from "../src/templates/email/student-welcome.js";
import {
  setPasswordEmail,
  setPasswordEmailPlainText,
} from "../src/templates/email/set-password.js";
import {
  emailVerifiedEmail,
  emailVerifiedEmailPlainText,
} from "../src/templates/email/email-verified.js";
import { datenschutzEmail, datenschutzEmailPlainText } from "../src/templates/email/datenschutz.js";
import {
  passwordChangedEmail,
  passwordChangedEmailPlainText,
} from "../src/templates/email/password-changed.js";
import {
  resetPasswordEmail,
  resetPasswordEmailPlainText,
} from "../src/templates/email/resetPassword.js";
import { invoiceEmail, invoiceEmailPlainText } from "../src/templates/email/invoice.js";
import {
  paymentReminderEmail,
  paymentReminderEmailPlainText,
} from "../src/templates/email/payment-reminder.js";
import { creditNoteEmail, creditNoteEmailPlainText } from "../src/templates/email/credit-note.js";
import {
  invoiceVoidEmail,
  invoiceVoidEmailPlainText,
} from "../src/templates/email/invoice-void.js";
import {
  lessonBookedEmail,
  lessonBookedEmailPlainText,
} from "../src/templates/email/lesson-booked.js";
import {
  lessonReminderEmail,
  lessonReminderEmailPlainText,
} from "../src/templates/email/lesson-reminder.js";
import {
  lessonCancelledEmail,
  lessonCancelledEmailPlainText,
} from "../src/templates/email/lesson-cancelled.js";
import { examBookedEmail, examBookedEmailPlainText } from "../src/templates/email/exam-booked.js";
import { examResultEmail, examResultEmailPlainText } from "../src/templates/email/exam-result.js";
import {
  documentApprovedEmail,
  documentApprovedEmailPlainText,
} from "../src/templates/email/document-approved.js";
import {
  documentRejectedEmail,
  documentRejectedEmailPlainText,
} from "../src/templates/email/document-rejected.js";
import {
  adminRatingDigestEmail,
  adminRatingDigestEmailPlainText,
} from "../src/templates/email/admin-rating-digest.js";

import type { EmailCompanyData } from "../src/templates/email/types.js";

// Initialize Resend
const resend = new Resend(env.RESEND_API_KEY);

// Test recipient email
const TEST_EMAIL = "dialakingsley2@gmail.com";

// Company data will be fetched from database
let companyData: EmailCompanyData;

// Template definitions with dummy data
const templates = [
  {
    name: "Bestätigungscode",
    subject: "Ihr Bestätigungscode",
    getData: () => ({
      code: "847293",
      expiryMinutes: 10,
      firstName: "Max",
      language: "de" as const,
    }),
    render: (data: any) => twoFactorCodeEmail(data, companyData),
    renderPlain: (data: any) => twoFactorCodeEmailPlainText(data, companyData),
  },
  {
    name: "Willkommen",
    subject: "Willkommen bei der Fahrschule!",
    getData: () => ({
      firstName: "Max",
      lastName: "Mustermann",
      instructorName: "Hans Schmidt",
      licenseClass: "B (PKW)",
      startDate: "15. Januar 2025",
      language: "de" as const,
    }),
    render: (data: any) => studentWelcomeEmail(data, companyData),
    renderPlain: (data: any) => studentWelcomeEmailPlainText(data, companyData),
  },
  {
    name: "Passwort festlegen",
    subject: "Passwort festlegen",
    getData: () => ({
      firstName: "Max",
      resetLink: "https://fahrschule-musterstadt.de/set-password?token=abc123",
      expiryHours: 24,
      language: "de" as const,
    }),
    render: (data: any) => setPasswordEmail(data, companyData),
    renderPlain: (data: any) => setPasswordEmailPlainText(data, companyData),
  },
  {
    name: "E-Mail bestätigt",
    subject: "E-Mail bestätigt",
    getData: () => ({
      firstName: "Max",
      loginLink: "https://fahrschule-musterstadt.de/login",
      language: "de" as const,
    }),
    render: (data: any) => emailVerifiedEmail(data, companyData),
    renderPlain: (data: any) => emailVerifiedEmailPlainText(data, companyData),
  },
  {
    name: "Datenschutz",
    subject: "Datenschutzerklärung",
    getData: () => ({
      firstName: "Max",
      lastName: "Mustermann",
      documentLink: "https://fahrschule-musterstadt.de/datenschutz.pdf",
      language: "de" as const,
    }),
    render: (data: any) => datenschutzEmail(data, companyData),
    renderPlain: (data: any) => datenschutzEmailPlainText(data, companyData),
  },
  {
    name: "Passwort geändert",
    subject: "Passwort geändert",
    getData: () => ({
      firstName: "Max",
      changedAt: new Date().toLocaleString("de-DE"),
      supportEmail: "support@fahrschule-musterstadt.de",
      language: "de" as const,
    }),
    render: (data: any) => passwordChangedEmail(data, companyData),
    renderPlain: (data: any) => passwordChangedEmailPlainText(data, companyData),
  },
  {
    name: "Passwort zurücksetzen",
    subject: "Passwort zurücksetzen",
    getData: () => ({
      name: "Max",
      resetUrl: "https://fahrschule-musterstadt.de/reset-password?token=xyz789",
      expiryHours: 24,
      language: "de" as const,
    }),
    render: (data: any) => resetPasswordEmail(data, companyData),
    renderPlain: (data: any) => resetPasswordEmailPlainText(data, companyData),
  },
  {
    name: "Rechnung",
    subject: "Ihre Rechnung #2025-001",
    getData: () => ({
      recipientName: "Max Mustermann",
      invoiceNumber: "2025-001",
      totalAmount: "1.250,00",
      dueDate: "29. Januar 2025",
      branchName: "Fahrschule Musterstadt",
      language: "de" as const,
    }),
    render: (data: any) => invoiceEmail(data, companyData),
    renderPlain: (data: any) => invoiceEmailPlainText(data, companyData),
  },
  {
    name: "Zahlungserinnerung",
    subject: "Zahlungserinnerung - Rechnung #2025-001",
    getData: () => ({
      recipientName: "Max Mustermann",
      invoiceNumber: "2025-001",
      balanceDue: "1.250,00",
      dueDate: "29. Januar 2025",
      reminderLevel: 2 as 1 | 2 | 3 | 4,
      branchName: "Fahrschule Musterstadt",
      language: "de" as const,
    }),
    render: (data: any) => paymentReminderEmail(data, companyData),
    renderPlain: (data: any) => paymentReminderEmailPlainText(data, companyData),
  },
  {
    name: "Gutschrift",
    subject: "Gutschrift #GS-2025-001",
    getData: () => ({
      recipientName: "Max Mustermann",
      creditNoteNumber: "GS-2025-001",
      creditAmount: "90,00",
      originalInvoiceNumber: "2025-001",
      branchName: "Fahrschule Musterstadt",
      language: "de" as const,
    }),
    render: (data: any) => creditNoteEmail(data, companyData),
    renderPlain: (data: any) => creditNoteEmailPlainText(data, companyData),
  },
  {
    name: "Rechnung storniert",
    subject: "Rechnung #2025-001 storniert",
    getData: () => ({
      recipientName: "Max Mustermann",
      invoiceNumber: "2025-001",
      voidReason: "Fehlerhafte Rechnungsdaten",
      branchName: "Fahrschule Musterstadt",
      language: "de" as const,
    }),
    render: (data: any) => invoiceVoidEmail(data, companyData),
    renderPlain: (data: any) => invoiceVoidEmailPlainText(data, companyData),
  },
  {
    name: "Fahrstunde gebucht",
    subject: "Fahrstunde gebucht - 20. Januar 2025",
    getData: () => ({
      studentName: "Max",
      lessonType: "Übungsfahrt",
      lessonDate: "20. Januar 2025",
      startTime: "14:00",
      endTime: "15:30",
      instructorName: "Hans Schmidt",
      vehicleInfo: "VW Golf 8 (B-FS 1234)",
      meetingLocation: "Fahrschule Musterstadt, Musterstraße 123",
      cancellationNote: "Bitte pünktlich erscheinen",
      language: "de" as const,
    }),
    render: (data: any) => lessonBookedEmail(data, companyData),
    renderPlain: (data: any) => lessonBookedEmailPlainText(data, companyData),
  },
  {
    name: "Fahrstundenerinnerung",
    subject: "Erinnerung: Fahrstunde morgen um 14:00 Uhr",
    getData: () => ({
      studentName: "Max",
      lessonType: "Übungsfahrt",
      lessonDate: "20. Januar 2025",
      startTime: "14:00",
      endTime: "15:30",
      instructorName: "Hans Schmidt",
      vehicleInfo: "VW Golf 8 (B-FS 1234)",
      meetingLocation: "Fahrschule Musterstadt, Musterstraße 123",
      hoursUntilLesson: 24,
      language: "de" as const,
    }),
    render: (data: any) => lessonReminderEmail(data, companyData),
    renderPlain: (data: any) => lessonReminderEmailPlainText(data, companyData),
  },
  {
    name: "Fahrstunde storniert",
    subject: "Fahrstunde storniert - 20. Januar 2025",
    getData: () => ({
      studentName: "Max",
      lessonType: "Übungsfahrt",
      lessonDate: "20. Januar 2025",
      startTime: "14:00",
      endTime: "15:30",
      instructorName: "Hans Schmidt",
      cancelledBy: "instructor" as "student" | "instructor" | "admin",
      cancellationReason: "Krankheit des Fahrlehrers",
      language: "de" as const,
    }),
    render: (data: any) => lessonCancelledEmail(data, companyData),
    renderPlain: (data: any) => lessonCancelledEmailPlainText(data, companyData),
  },
  {
    name: "Prüfung gebucht",
    subject: "Prüfung angemeldet - Praktische Prüfung Klasse B",
    getData: () => ({
      studentName: "Max",
      examType: "practical" as "theory" | "practical",
      examDate: "15. Februar 2025",
      examTime: "09:00 Uhr",
      examLocation: "TÜV Musterstadt, Prüfstraße 1",
      whatToBring: ["Personalausweis"],
      language: "de" as const,
    }),
    render: (data: any) => examBookedEmail(data, companyData),
    renderPlain: (data: any) => examBookedEmailPlainText(data, companyData),
  },
  {
    name: "Prüfungsergebnis",
    subject: "Prüfungsergebnis - Praktische Prüfung Klasse B",
    getData: () => ({
      studentName: "Max",
      examType: "practical" as "theory" | "practical",
      examDate: "15. Februar 2025",
      passed: true,
      nextSteps:
        "Führerscheinantrag beim Bürgeramt abholen. Führerschein wird in ca. 2-3 Wochen per Post zugestellt.",
      language: "de" as const,
    }),
    render: (data: any) => examResultEmail(data, companyData),
    renderPlain: (data: any) => examResultEmailPlainText(data, companyData),
  },
  {
    name: "Dokument genehmigt",
    subject: "Dokument genehmigt: Ausbildungsvertrag",
    getData: () => ({
      studentName: "Max",
      documentType: "Ausbildungsvertrag",
      approvalDate: "15. Januar 2025",
      nextSteps: "Der Vertrag ist nun gültig. Du kannst mit der Ausbildung beginnen.",
      language: "de" as const,
    }),
    render: (data: any) => documentApprovedEmail(data, companyData),
    renderPlain: (data: any) => documentApprovedEmailPlainText(data, companyData),
  },
  {
    name: "Dokument abgelehnt",
    subject: "Dokument abgelehnt: Sehtestbescheinigung",
    getData: () => ({
      studentName: "Max",
      documentType: "Sehtestbescheinigung",
      rejectionReason: "Das Dokument ist abgelaufen. Bitte reiche eine aktuelle Bescheinigung ein.",
      resubmitInstructions: "Gehe auf dein Profil und lade das Dokument erneut hoch.",
      language: "de" as const,
    }),
    render: (data: any) => documentRejectedEmail(data, companyData),
    renderPlain: (data: any) => documentRejectedEmailPlainText(data, companyData),
  },
  {
    name: "Bewertungsübersicht",
    subject: "Wöchentliche Bewertungsübersicht",
    getData: () => ({
      weekStart: "08. Januar 2025",
      weekEnd: "15. Januar 2025",
      totalLowRatings: 3,
      instructorDigests: [
        {
          instructorName: "Hans Schmidt",
          lowRatings: [
            {
              rating: 2,
              lessonDate: new Date("2025-01-10"),
              studentName: "Lisa Beispiel",
              feedback: "Fahrlehrer war ungeduldig",
            },
          ],
        },
        {
          instructorName: "Peter Weber",
          lowRatings: [
            {
              rating: 1,
              lessonDate: new Date("2025-01-12"),
              studentName: "Tom Muster",
              feedback: "Sehr unfreundlich",
            },
            {
              rating: 2,
              lessonDate: new Date("2025-01-14"),
              studentName: "Anna Test",
              feedback: null,
            },
          ],
        },
      ],
      language: "de" as const,
    }),
    render: (data: any) => adminRatingDigestEmail(data, companyData),
    renderPlain: (data: any) => adminRatingDigestEmailPlainText(data, companyData),
  },
];

async function sendTestEmail(templateIndex: number): Promise<void> {
  if (templateIndex < 1 || templateIndex > templates.length) {
    console.error(`Invalid template number. Please use 1-${templates.length}`);
    console.log("\nAvailable templates:");
    templates.forEach((t, i) => console.log(`  ${i + 1}. ${t.name}`));
    process.exit(1);
  }

  // Fetch real company data from database
  console.log("\nFetching company data from database...");
  companyData = await getEmailCompanyData();
  console.log(`Company: ${companyData.companyName}`);
  console.log(`Logo: ${companyData.companyLogo ? "✓" : "✗ (not set)"}`);

  const template = templates[templateIndex - 1];
  console.log(`\nSending test email: ${template.name}`);
  console.log(`Subject: ${template.subject}`);

  const data = template.getData();
  const html = template.render(data);
  const text = template.renderPlain(data);

  const recipientEmail = getRecipientEmail(TEST_EMAIL);
  console.log(`To: ${recipientEmail}`);

  if (!env.RESEND_API_KEY) {
    console.error("RESEND_API_KEY is not configured. Cannot send email.");
    process.exit(1);
  }

  try {
    const { data: result, error } = await resend.emails.send({
      from: env.RESEND_FROM_EMAIL,
      to: recipientEmail,
      subject: `[TEST] ${template.name} - ${template.subject}`,
      html,
      text,
    });

    if (error) {
      console.error("Failed to send email:", error);
      process.exit(1);
    }

    console.log(`\n✅ Email sent successfully!`);
    console.log(`Message ID: ${result?.id}`);
    console.log(`\nCheck your inbox at: ${recipientEmail}`);
    console.log(`\nTo test the next template, run:`);
    console.log(`  npx tsx scripts/test-email-templates.ts ${templateIndex + 1}`);
  } catch (error) {
    console.error("Error sending email:", error);
    process.exit(1);
  }
}

// Main execution
const templateNumber = parseInt(process.argv[2] || "1", 10);

console.log("=".repeat(50));
console.log("Email Template Tester");
console.log("=".repeat(50));

if (process.argv[2] === "list") {
  console.log("\nAvailable templates:");
  templates.forEach((t, i) => console.log(`  ${i + 1}. ${t.name}`));
  console.log(`\nUsage: npx tsx scripts/test-email-templates.ts [1-${templates.length}]`);
  process.exit(0);
}

sendTestEmail(templateNumber);
