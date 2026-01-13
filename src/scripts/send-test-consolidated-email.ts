/**
 * Send Test Consolidated Payment Reminder Emails
 * Sends both student and benefactor versions to the DEV_EMAIL_OVERRIDE address
 *
 * Usage: npx tsx src/scripts/send-test-consolidated-email.ts
 */

import { Resend } from "resend";
import { env } from "../config/env.js";
import {
  consolidatedPaymentReminderEmail,
  consolidatedPaymentReminderEmailPlainText,
  type ConsolidatedReminderEmailData,
  type EmailCompanyData,
} from "../templates/email/index.js";
import { getRecipientEmail } from "../utils/email-utils.js";

// Initialize Resend
const resend = new Resend(env.RESEND_API_KEY);

// Sample company data
const sampleCompanyData: EmailCompanyData = {
  companyName: "Fahrschule Beispiel",
  companyLogo: "https://cdn-icons-png.flaticon.com/512/2554/2554936.png",
  companyWebsite: "https://fahrschule-beispiel.de",
  companyEmail: "info@fahrschule-beispiel.de",
  companyAddress: "Musterstraße 123, 12345 Berlin",
  companyPhoneOne: "+49 30 12345678",
  companyPhoneTwo: null,
  facebookUrl: "https://facebook.com/fahrschule",
  instagramUrl: "https://instagram.com/fahrschule",
  twitterUrl: null,
  linkedinUrl: null,
  appStoreUrl: "https://apps.apple.com/app/fahrschule-beispiel",
  googlePlayUrl: "https://play.google.com/store/apps/details?id=de.fahrschule",
};

// Sample student data (Level 2 - Second Reminder)
const studentData: ConsolidatedReminderEmailData = {
  recipientType: "student",
  recipientName: "Max Mustermann",
  totalOutstanding: "365,00 €",
  invoiceCount: 2,
  reminderLevel: 2,
  branchName: "Fahrschule Beispiel",
  invoices: [
    {
      invoiceId: "inv-001",
      invoiceNumber: "RE-2025-00045",
      issueDate: "15.11.2024",
      dueDate: "15.12.2024",
      balanceDue: "245,00 €",
      daysOverdue: 28,
    },
    {
      invoiceId: "inv-002",
      invoiceNumber: "RE-2025-00052",
      issueDate: "01.12.2024",
      dueDate: "31.12.2024",
      balanceDue: "120,00 €",
      daysOverdue: 12,
    },
  ],
};

// Sample benefactor data (Level 2 - Second Reminder)
const benefactorData: ConsolidatedReminderEmailData = {
  recipientType: "benefactor",
  recipientName: "Firma ABC GmbH",
  totalOutstanding: "745,00 €",
  invoiceCount: 3,
  reminderLevel: 2,
  branchName: "Fahrschule Beispiel",
  studentGroups: [
    {
      studentId: "student-001",
      studentName: "Max Mustermann",
      invoices: [
        {
          invoiceId: "inv-101",
          invoiceNumber: "RE-2025-00045",
          issueDate: "15.11.2024",
          dueDate: "15.12.2024",
          balanceDue: "245,00 €",
          daysOverdue: 28,
        },
        {
          invoiceId: "inv-102",
          invoiceNumber: "RE-2025-00052",
          issueDate: "01.12.2024",
          dueDate: "31.12.2024",
          balanceDue: "180,00 €",
          daysOverdue: 12,
        },
      ],
      subtotal: "425,00 €",
    },
    {
      studentId: "student-002",
      studentName: "Anna Schmidt",
      invoices: [
        {
          invoiceId: "inv-201",
          invoiceNumber: "RE-2025-00048",
          issueDate: "20.11.2024",
          dueDate: "20.12.2024",
          balanceDue: "320,00 €",
          daysOverdue: 23,
        },
      ],
      subtotal: "320,00 €",
    },
  ],
};

/**
 * Send a test email
 */
async function sendTestEmail(
  data: ConsolidatedReminderEmailData,
  company: EmailCompanyData,
  label: string
): Promise<void> {
  const recipientEmail = getRecipientEmail("test@example.com");
  const invoiceWord = data.invoiceCount === 1 ? "Rechnung" : "Rechnungen";
  const subject = `[TEST] 2. Zahlungserinnerung - ${data.invoiceCount} ${invoiceWord} (${label})`;

  console.log(`\n📧 Sending ${label} email to: ${recipientEmail}`);

  try {
    const result = await resend.emails.send({
      from: env.RESEND_FROM_EMAIL,
      to: recipientEmail,
      subject,
      html: consolidatedPaymentReminderEmail(data, company),
      text: consolidatedPaymentReminderEmailPlainText(data, company),
    });

    if (result.error) {
      console.error(`❌ Failed to send ${label} email:`, result.error);
    } else {
      console.log(`✅ ${label} email sent successfully!`);
      console.log(`   Email ID: ${result.data?.id}`);
    }
  } catch (error) {
    console.error(`❌ Error sending ${label} email:`, error);
  }
}

/**
 * Main function
 */
async function main(): Promise<void> {
  console.log("=".repeat(60));
  console.log("📬 Consolidated Payment Reminder Email Test");
  console.log("=".repeat(60));

  const targetEmail = getRecipientEmail("test@example.com");
  console.log(`\n🎯 Target email: ${targetEmail}`);
  console.log(`📤 From: ${env.RESEND_FROM_EMAIL}`);

  // Send student version
  await sendTestEmail(studentData, sampleCompanyData, "Student Version");

  // Wait a bit between emails
  await new Promise(resolve => setTimeout(resolve, 1000));

  // Send benefactor version
  await sendTestEmail(benefactorData, sampleCompanyData, "Benefactor Version");

  console.log("\n" + "=".repeat(60));
  console.log("✨ Done! Check your inbox for both test emails.");
  console.log("=".repeat(60));
}

// Run
main().catch(console.error);
