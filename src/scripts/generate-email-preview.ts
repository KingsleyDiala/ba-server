/**
 * Email Preview Generator Script
 * Generates preview HTML files for consolidated payment reminder emails
 *
 * Usage: npx tsx src/scripts/generate-email-preview.ts
 */

import { writeFileSync, mkdirSync } from "fs";
import { join } from "path";
import {
  consolidatedPaymentReminderEmail,
  type ConsolidatedReminderEmailData,
  type EmailCompanyData,
} from "../templates/email/index.js";

// Output directory for preview files
const OUTPUT_DIR = join(process.cwd(), "email-previews");

// Sample company data (based on typical fahrschule settings)
const sampleCompanyData: EmailCompanyData = {
  companyName: "Fahrschule Beispiel",
  companyLogo: "https://via.placeholder.com/150x50?text=Fahrschule+Logo",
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

// Sample invoices for student
const studentInvoices = [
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
];

// Sample student groups for benefactor
const benefactorStudentGroups = [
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
];

/**
 * Generate a single preview file
 */
function generatePreview(
  filename: string,
  data: ConsolidatedReminderEmailData,
  company: EmailCompanyData
): void {
  const html = consolidatedPaymentReminderEmail(data, company);
  const filepath = join(OUTPUT_DIR, filename);
  writeFileSync(filepath, html, "utf-8");
  console.log(`✅ Generated: ${filepath}`);
}

/**
 * Main function to generate all preview files
 */
function generateAllPreviews(): void {
  // Create output directory if it doesn't exist
  try {
    mkdirSync(OUTPUT_DIR, { recursive: true });
  } catch {
    // Directory already exists
  }

  console.log("\n📧 Generating Consolidated Payment Reminder Email Previews...\n");

  // Student previews (all 4 reminder levels)
  const studentData: ConsolidatedReminderEmailData = {
    recipientType: "student",
    recipientName: "Max Mustermann",
    totalOutstanding: "365,00 €",
    invoiceCount: 2,
    reminderLevel: 1,
    branchName: "Fahrschule Beispiel",
    invoices: studentInvoices,
  };

  // Generate student emails for all 4 reminder levels
  for (let level = 1; level <= 4; level++) {
    generatePreview(
      `student-reminder-level-${level}.html`,
      { ...studentData, reminderLevel: level as 1 | 2 | 3 | 4 },
      sampleCompanyData
    );
  }

  // Benefactor preview (level 2 to show moderate urgency)
  const benefactorData: ConsolidatedReminderEmailData = {
    recipientType: "benefactor",
    recipientName: "Firma ABC GmbH",
    totalOutstanding: "745,00 €",
    invoiceCount: 3,
    reminderLevel: 2,
    branchName: "Fahrschule Beispiel",
    studentGroups: benefactorStudentGroups,
  };

  generatePreview("benefactor-reminder-level-2.html", benefactorData, sampleCompanyData);

  // Benefactor preview (level 4 - final notice)
  generatePreview(
    "benefactor-reminder-level-4.html",
    { ...benefactorData, reminderLevel: 4 },
    sampleCompanyData
  );

  // Single invoice preview
  const singleInvoiceData: ConsolidatedReminderEmailData = {
    recipientType: "student",
    recipientName: "Lisa Müller",
    totalOutstanding: "245,00 €",
    invoiceCount: 1,
    reminderLevel: 1,
    branchName: "Fahrschule Beispiel",
    invoices: [studentInvoices[0]],
  };

  generatePreview("student-single-invoice.html", singleInvoiceData, sampleCompanyData);

  console.log("\n✨ Done! Preview files generated in:", OUTPUT_DIR);
  console.log("\n📂 Open the HTML files in a browser to see the email templates.");
}

// Run the script
generateAllPreviews();
