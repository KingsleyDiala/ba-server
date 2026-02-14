/**
 * Send Test Emails via SMTP
 * Uses the saved email account's SMTP credentials to send test emails directly
 * through the mail server (bypasses Resend SPF/DKIM issues).
 *
 * Usage: npx tsx src/scripts/send-test-emails-smtp.ts
 */

import nodemailer from "nodemailer";
import prisma from "../prismaClient.js";
import { decryptPassword } from "../services/email/email-encryption-service.js";

const TO_EMAIL = "k.diala@kingstine.com";

interface TestEmail {
  subject: string;
  html: string;
  text: string;
}

const testEmails: TestEmail[] = [
  // 1. Simple welcome email
  {
    subject: "Welcome to the Team!",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h2 style="color: #1a1a1a;">Welcome aboard!</h2>
        <p style="color: #333; line-height: 1.6;">Hi Kingsley,</p>
        <p style="color: #333; line-height: 1.6;">
          We're excited to have you join the team. This is a test email to verify
          that your email client is working correctly.
        </p>
        <p style="color: #333; line-height: 1.6;">
          Please take a moment to review the onboarding documents and let us know
          if you have any questions.
        </p>
        <p style="color: #333; line-height: 1.6;">Best regards,<br/>The BABM Team</p>
      </div>
    `,
    text: "Welcome aboard!\n\nHi Kingsley,\n\nWe're excited to have you join the team. This is a test email to verify that your email client is working correctly.\n\nBest regards,\nThe BABM Team",
  },

  // 2. Meeting invitation
  {
    subject: "Meeting: Q1 Planning Session - Tomorrow at 10:00 AM",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: #14B8A6; color: white; padding: 16px 20px; border-radius: 8px 8px 0 0;">
          <h2 style="margin: 0;">Meeting Invitation</h2>
        </div>
        <div style="border: 1px solid #e5e7eb; border-top: none; padding: 20px; border-radius: 0 0 8px 8px;">
          <h3 style="color: #1a1a1a; margin-top: 0;">Q1 Planning Session</h3>
          <table style="width: 100%; border-collapse: collapse;">
            <tr><td style="padding: 8px 0; color: #666; width: 100px;"><strong>Date:</strong></td><td style="padding: 8px 0; color: #333;">February 4, 2026</td></tr>
            <tr><td style="padding: 8px 0; color: #666;"><strong>Time:</strong></td><td style="padding: 8px 0; color: #333;">10:00 AM - 11:30 AM (CET)</td></tr>
            <tr><td style="padding: 8px 0; color: #666;"><strong>Location:</strong></td><td style="padding: 8px 0; color: #333;">Conference Room B / Zoom</td></tr>
          </table>
          <div style="margin-top: 16px; padding: 12px; background: #f9fafb; border-radius: 6px;">
            <p style="margin: 0; color: #333; font-size: 14px;">
              <strong>Agenda:</strong><br/>
              1. Review Q4 results<br/>
              2. Set Q1 objectives<br/>
              3. Resource allocation
            </p>
          </div>
        </div>
      </div>
    `,
    text: "Meeting Invitation\n\nQ1 Planning Session\nDate: February 4, 2026\nTime: 10:00 AM - 11:30 AM (CET)\nLocation: Conference Room B / Zoom",
  },

  // 3. Invoice email
  {
    subject: "Invoice #INV-2026-0042 - Payment Due",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="text-align: center; margin-bottom: 24px;">
          <h1 style="color: #1a1a1a; margin: 0;">INVOICE</h1>
          <p style="color: #666; margin: 4px 0;">#INV-2026-0042</p>
        </div>
        <div style="border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden;">
          <div style="padding: 16px;">
            <table style="width: 100%; border-collapse: collapse;">
              <tr style="border-bottom: 1px solid #e5e7eb;">
                <th style="text-align: left; padding: 8px 0; color: #666;">Description</th>
                <th style="text-align: right; padding: 8px 0; color: #666;">Amount</th>
              </tr>
              <tr style="border-bottom: 1px solid #e5e7eb;">
                <td style="padding: 12px 0; color: #333;">Driving Lesson (90 min) x 4</td>
                <td style="padding: 12px 0; text-align: right; color: #333;">280.00 EUR</td>
              </tr>
              <tr style="border-bottom: 1px solid #e5e7eb;">
                <td style="padding: 12px 0; color: #333;">Theory Exam Registration</td>
                <td style="padding: 12px 0; text-align: right; color: #333;">22.49 EUR</td>
              </tr>
              <tr>
                <td style="padding: 12px 0; font-weight: bold; color: #1a1a1a;">Total</td>
                <td style="padding: 12px 0; text-align: right; font-weight: bold; font-size: 18px; color: #1a1a1a;">302.49 EUR</td>
              </tr>
            </table>
          </div>
        </div>
        <p style="margin-top: 16px; color: #666; font-size: 12px; text-align: center;">Please pay within 14 days.</p>
      </div>
    `,
    text: "INVOICE #INV-2026-0042\n\nDriving Lesson (90 min) x 4: 280.00 EUR\nTheory Exam Registration: 22.49 EUR\n\nTotal: 302.49 EUR\n\nPlease pay within 14 days.",
  },

  // 4. German newsletter
  {
    subject: "Neue Funktionen: Terminbuchung & Online-Zahlung jetzt verfuegbar!",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="text-align: center; padding: 24px; background: linear-gradient(135deg, #14B8A6, #0d9488); border-radius: 12px; margin-bottom: 24px;">
          <h1 style="color: white; margin: 0; font-size: 24px;">BABM Update</h1>
          <p style="color: rgba(255,255,255,0.9); margin: 8px 0 0;">Neue Funktionen verfuegbar</p>
        </div>
        <h2 style="color: #1a1a1a;">Hallo Kingsley,</h2>
        <p style="color: #333; line-height: 1.6;">Wir freuen uns, Ihnen einige aufregende neue Funktionen vorzustellen:</p>
        <div style="margin: 20px 0;">
          <div style="padding: 16px; background: #f0fdfa; border-left: 4px solid #14B8A6; border-radius: 0 8px 8px 0; margin-bottom: 12px;">
            <h3 style="margin: 0 0 4px; color: #0d9488;">Online-Terminbuchung</h3>
            <p style="margin: 0; color: #333; font-size: 14px;">Buchen Sie Fahrstunden direkt ueber die App.</p>
          </div>
          <div style="padding: 16px; background: #f0fdfa; border-left: 4px solid #14B8A6; border-radius: 0 8px 8px 0; margin-bottom: 12px;">
            <h3 style="margin: 0 0 4px; color: #0d9488;">Online-Zahlung</h3>
            <p style="margin: 0; color: #333; font-size: 14px;">Bezahlen Sie Ihre Rechnungen bequem online.</p>
          </div>
          <div style="padding: 16px; background: #f0fdfa; border-left: 4px solid #14B8A6; border-radius: 0 8px 8px 0;">
            <h3 style="margin: 0 0 4px; color: #0d9488;">Fortschrittsuebersicht</h3>
            <p style="margin: 0; color: #333; font-size: 14px;">Sehen Sie Ihren Ausbildungsfortschritt auf einen Blick.</p>
          </div>
        </div>
      </div>
    `,
    text: "BABM Update - Neue Funktionen\n\n1. Online-Terminbuchung\n2. Online-Zahlung\n3. Fortschrittsuebersicht",
  },

  // 5. Urgent action required
  {
    subject: "Action Required: Your driving license document expires in 7 days",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; padding: 16px; margin-bottom: 20px;">
          <h2 style="color: #dc2626; margin: 0 0 8px;">Document Expiring Soon</h2>
          <p style="color: #991b1b; margin: 0;">Your First Aid Certificate will expire on <strong>February 10, 2026</strong>.</p>
        </div>
        <p style="color: #333; line-height: 1.6;">Dear Kingsley,</p>
        <p style="color: #333; line-height: 1.6;">This is a reminder that your <strong>First Aid Certificate</strong> is expiring in 7 days.</p>
        <h3 style="color: #1a1a1a;">What you need to do:</h3>
        <ol style="color: #333; line-height: 1.8;">
          <li>Schedule a new First Aid course</li>
          <li>Complete the course before your exam date</li>
          <li>Upload the new certificate to your student profile</li>
        </ol>
      </div>
    `,
    text: "Document Expiring Soon\n\nYour First Aid Certificate will expire on February 10, 2026.\n\nWhat you need to do:\n1. Schedule a new First Aid course\n2. Complete the course before your exam\n3. Upload the new certificate",
  },

  // 6. Lesson confirmation
  {
    subject: "Lesson confirmed: Feb 5, 2026 at 14:00",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; padding: 20px; text-align: center;">
          <h2 style="color: #16a34a; margin: 0 0 8px;">Lesson Confirmed</h2>
          <p style="color: #333; margin: 0;">Your driving lesson with <strong>Instructor Thomas Weber</strong> has been confirmed.</p>
        </div>
        <div style="margin-top: 16px; padding: 16px; background: #f9fafb; border-radius: 8px;">
          <table style="width: 100%;">
            <tr><td style="color: #666; padding: 4px 0;">Date:</td><td style="color: #333; text-align: right;">Wednesday, Feb 5, 2026</td></tr>
            <tr><td style="color: #666; padding: 4px 0;">Time:</td><td style="color: #333; text-align: right;">14:00 - 15:30</td></tr>
            <tr><td style="color: #666; padding: 4px 0;">Type:</td><td style="color: #333; text-align: right;">Practical Lesson (Ueberlandfahrt)</td></tr>
            <tr><td style="color: #666; padding: 4px 0;">Pickup:</td><td style="color: #333; text-align: right;">Hauptstrasse 42, Berlin</td></tr>
          </table>
        </div>
      </div>
    `,
    text: "Lesson Confirmed\n\nDate: Wednesday, Feb 5, 2026\nTime: 14:00 - 15:30\nType: Practical Lesson\nPickup: Hauptstrasse 42, Berlin",
  },

  // 7. Reply-style email
  {
    subject: "Re: Project Update - Email Client Feature",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <p style="color: #333; line-height: 1.6;">Hi Kingsley,</p>
        <p style="color: #333; line-height: 1.6;">
          Thanks for the update on the email client feature. I've reviewed the latest changes and everything looks great.
        </p>
        <ul style="color: #333; line-height: 1.8;">
          <li>Test the sync functionality with multiple email accounts</li>
          <li>Verify the three-column layout on tablet devices</li>
          <li>Check dark mode compatibility for all email components</li>
        </ul>
        <p style="color: #333; line-height: 1.6;">
          Cheers,<br/><strong>Alex Schmidt</strong><br/><span style="color: #666;">Lead Developer</span>
        </p>
        <div style="margin-top: 24px; padding-top: 16px; border-top: 1px solid #e5e7eb;">
          <p style="color: #999; font-size: 12px;">
            On Feb 2, 2026, Kingsley Diala wrote:<br/>
            <span style="color: #666; font-style: italic;">"Hey team, just finished implementing the email client connection test and sync features..."</span>
          </p>
        </div>
      </div>
    `,
    text: "Hi Kingsley,\n\nThanks for the update. Everything looks great.\n\nCheers,\nAlex Schmidt\nLead Developer",
  },

  // 8. Weekly report
  {
    subject: "Weekly Report: Student Progress Summary - KW 05/2026",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h2 style="color: #1a1a1a; border-bottom: 2px solid #14B8A6; padding-bottom: 8px;">Weekly Student Report</h2>
        <p style="color: #666; margin-bottom: 20px;">Calendar Week 05, 2026</p>
        <h3 style="color: #1a1a1a;">Top Performers</h3>
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
          <tr style="background: #f9fafb;">
            <th style="padding: 8px 12px; text-align: left; border-bottom: 2px solid #e5e7eb;">Student</th>
            <th style="padding: 8px 12px; text-align: center; border-bottom: 2px solid #e5e7eb;">Lessons</th>
            <th style="padding: 8px 12px; text-align: center; border-bottom: 2px solid #e5e7eb;">Score</th>
          </tr>
          <tr>
            <td style="padding: 8px 12px; border-bottom: 1px solid #f3f4f6;">Maria Hoffmann</td>
            <td style="padding: 8px 12px; text-align: center; border-bottom: 1px solid #f3f4f6;">12</td>
            <td style="padding: 8px 12px; text-align: center; border-bottom: 1px solid #f3f4f6;">95%</td>
          </tr>
          <tr>
            <td style="padding: 8px 12px; border-bottom: 1px solid #f3f4f6;">Lucas Fischer</td>
            <td style="padding: 8px 12px; text-align: center; border-bottom: 1px solid #f3f4f6;">10</td>
            <td style="padding: 8px 12px; text-align: center; border-bottom: 1px solid #f3f4f6;">92%</td>
          </tr>
          <tr>
            <td style="padding: 8px 12px; border-bottom: 1px solid #f3f4f6;">Anna Berger</td>
            <td style="padding: 8px 12px; text-align: center; border-bottom: 1px solid #f3f4f6;">8</td>
            <td style="padding: 8px 12px; text-align: center; border-bottom: 1px solid #f3f4f6;">88%</td>
          </tr>
        </table>
        <p style="color: #666; font-size: 12px; text-align: center;">Auto-generated report. Visit the dashboard for details.</p>
      </div>
    `,
    text: "Weekly Student Report - KW 05/2026\n\nTop Performers:\n1. Maria Hoffmann - 12 lessons - 95%\n2. Lucas Fischer - 10 lessons - 92%\n3. Anna Berger - 8 lessons - 88%",
  },
];

async function main() {
  console.log("\n🔍 Looking for saved email accounts...\n");

  // Find an active email account for kingstine.com
  const account = await prisma.emailAccount.findFirst({
    where: {
      email_address: { contains: "kingstine.com" },
      deleted_at: null,
      is_active: true,
    },
    select: {
      id: true,
      email_address: true,
      name: true,
      smtp_host: true,
      smtp_port: true,
      smtp_secure: true,
      smtp_username: true,
      smtp_password_encrypted: true,
    },
  });

  if (!account) {
    console.error("❌ No active kingstine.com email account found in the database.");
    console.error("   Please save the email account first, then re-run this script.");
    await prisma.$disconnect();
    process.exit(1);
  }

  console.log(`✅ Found account: ${account.name} <${account.email_address}>`);
  console.log(
    `   SMTP: ${account.smtp_host}:${account.smtp_port} (secure: ${account.smtp_secure})\n`
  );

  // Decrypt the SMTP password
  let password: string;
  try {
    password = decryptPassword(account.smtp_password_encrypted);
    console.log("🔑 Password decrypted successfully\n");
  } catch (err) {
    console.error("❌ Failed to decrypt SMTP password:", err instanceof Error ? err.message : err);
    await prisma.$disconnect();
    process.exit(1);
  }

  // Create nodemailer transporter
  const transporter = nodemailer.createTransport({
    host: account.smtp_host,
    port: account.smtp_port,
    secure: account.smtp_secure,
    auth: {
      user: account.smtp_username,
      pass: password,
    },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 30000,
  });

  // Verify SMTP connection
  try {
    await transporter.verify();
    console.log("✅ SMTP connection verified\n");
  } catch (err) {
    console.error("❌ SMTP connection failed:", err instanceof Error ? err.message : err);
    await prisma.$disconnect();
    process.exit(1);
  }

  // Send test emails
  console.log(`📧 Sending ${testEmails.length} test emails to ${TO_EMAIL}\n`);

  let successCount = 0;
  let failCount = 0;

  for (let i = 0; i < testEmails.length; i++) {
    const email = testEmails[i];
    const emailNum = i + 1;

    try {
      console.log(`[${emailNum}/${testEmails.length}] Sending: "${email.subject}"`);

      const info = await transporter.sendMail({
        from: `${account.name} <${account.email_address}>`,
        to: TO_EMAIL,
        subject: email.subject,
        html: email.html,
        text: email.text,
      });

      console.log(`  ✅ Sent (Message-ID: ${info.messageId})`);
      successCount++;

      // Small delay between emails
      if (i < testEmails.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 1500));
      }
    } catch (err) {
      console.error(`  ❌ Error: ${err instanceof Error ? err.message : String(err)}`);
      failCount++;
    }
  }

  console.log(
    `\n📊 Results: ${successCount} sent, ${failCount} failed out of ${testEmails.length} total`
  );
  console.log("Done!\n");

  await prisma.$disconnect();
}

main().catch(async err => {
  console.error("Fatal error:", err);
  await prisma.$disconnect();
  process.exit(1);
});
