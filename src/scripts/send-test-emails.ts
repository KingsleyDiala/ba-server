/**
 * Send Test Emails Script
 * Sends multiple diverse test emails to a target address for testing the email client.
 *
 * Usage: npx tsx src/scripts/send-test-emails.ts
 */

import { Resend } from "resend";
import { env } from "../config/env.js";

const resend = new Resend(env.RESEND_API_KEY);
const FROM_EMAIL = env.RESEND_FROM_EMAIL;
const TO_EMAIL = "k.diala@kingstine.com";

interface TestEmail {
  subject: string;
  html: string;
  text: string;
  tags?: Array<{ name: string; value: string }>;
}

const testEmails: TestEmail[] = [
  // 1. Simple plain-text style email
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
    text: "Welcome aboard!\n\nHi Kingsley,\n\nWe're excited to have you join the team. This is a test email to verify that your email client is working correctly.\n\nPlease take a moment to review the onboarding documents and let us know if you have any questions.\n\nBest regards,\nThe BABM Team",
  },

  // 2. Meeting invitation style
  {
    subject: "Meeting: Q1 Planning Session - Tomorrow at 10:00 AM",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: #14B8A6; color: white; padding: 16px 20px; border-radius: 8px 8px 0 0;">
          <h2 style="margin: 0;">📅 Meeting Invitation</h2>
        </div>
        <div style="border: 1px solid #e5e7eb; border-top: none; padding: 20px; border-radius: 0 0 8px 8px;">
          <h3 style="color: #1a1a1a; margin-top: 0;">Q1 Planning Session</h3>
          <table style="width: 100%; border-collapse: collapse;">
            <tr>
              <td style="padding: 8px 0; color: #666; width: 100px;"><strong>Date:</strong></td>
              <td style="padding: 8px 0; color: #333;">February 4, 2026</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #666;"><strong>Time:</strong></td>
              <td style="padding: 8px 0; color: #333;">10:00 AM - 11:30 AM (CET)</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #666;"><strong>Location:</strong></td>
              <td style="padding: 8px 0; color: #333;">Conference Room B / Zoom</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #666;"><strong>Organizer:</strong></td>
              <td style="padding: 8px 0; color: #333;">Sarah Mueller</td>
            </tr>
          </table>
          <div style="margin-top: 16px; padding: 12px; background: #f9fafb; border-radius: 6px;">
            <p style="margin: 0; color: #333; font-size: 14px;">
              <strong>Agenda:</strong><br/>
              1. Review Q4 results<br/>
              2. Set Q1 objectives<br/>
              3. Resource allocation<br/>
              4. Timeline discussion
            </p>
          </div>
          <div style="margin-top: 20px; text-align: center;">
            <a href="#" style="display: inline-block; padding: 10px 24px; background: #14B8A6; color: white; border-radius: 6px; text-decoration: none; margin-right: 8px;">Accept</a>
            <a href="#" style="display: inline-block; padding: 10px 24px; background: #ef4444; color: white; border-radius: 6px; text-decoration: none;">Decline</a>
          </div>
        </div>
      </div>
    `,
    text: "Meeting Invitation\n\nQ1 Planning Session\nDate: February 4, 2026\nTime: 10:00 AM - 11:30 AM (CET)\nLocation: Conference Room B / Zoom\nOrganizer: Sarah Mueller\n\nAgenda:\n1. Review Q4 results\n2. Set Q1 objectives\n3. Resource allocation\n4. Timeline discussion",
  },

  // 3. Invoice / receipt email
  {
    subject: "Invoice #INV-2026-0042 - Payment Due",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="text-align: center; margin-bottom: 24px;">
          <h1 style="color: #1a1a1a; margin: 0;">INVOICE</h1>
          <p style="color: #666; margin: 4px 0;">#INV-2026-0042</p>
        </div>
        <div style="border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden;">
          <div style="padding: 16px; background: #f9fafb; border-bottom: 1px solid #e5e7eb;">
            <table style="width: 100%;">
              <tr>
                <td style="color: #666;">Issue Date:</td>
                <td style="text-align: right; color: #333;">February 3, 2026</td>
              </tr>
              <tr>
                <td style="color: #666;">Due Date:</td>
                <td style="text-align: right; color: #ef4444; font-weight: bold;">February 17, 2026</td>
              </tr>
            </table>
          </div>
          <div style="padding: 16px;">
            <table style="width: 100%; border-collapse: collapse;">
              <tr style="border-bottom: 1px solid #e5e7eb;">
                <th style="text-align: left; padding: 8px 0; color: #666;">Description</th>
                <th style="text-align: right; padding: 8px 0; color: #666;">Amount</th>
              </tr>
              <tr style="border-bottom: 1px solid #e5e7eb;">
                <td style="padding: 12px 0; color: #333;">Driving Lesson (90 min) x 4</td>
                <td style="padding: 12px 0; text-align: right; color: #333;">€280.00</td>
              </tr>
              <tr style="border-bottom: 1px solid #e5e7eb;">
                <td style="padding: 12px 0; color: #333;">Theory Exam Registration</td>
                <td style="padding: 12px 0; text-align: right; color: #333;">€22.49</td>
              </tr>
              <tr style="border-bottom: 1px solid #e5e7eb;">
                <td style="padding: 12px 0; color: #333;">Learning Material (Online Access)</td>
                <td style="padding: 12px 0; text-align: right; color: #333;">€49.99</td>
              </tr>
              <tr>
                <td style="padding: 12px 0; font-weight: bold; color: #1a1a1a;">Total</td>
                <td style="padding: 12px 0; text-align: right; font-weight: bold; color: #1a1a1a; font-size: 18px;">€352.48</td>
              </tr>
            </table>
          </div>
        </div>
        <div style="margin-top: 20px; text-align: center;">
          <a href="#" style="display: inline-block; padding: 12px 32px; background: #14B8A6; color: white; border-radius: 6px; text-decoration: none; font-weight: bold;">Pay Now</a>
        </div>
        <p style="margin-top: 16px; color: #666; font-size: 12px; text-align: center;">
          📎 Invoice PDF attached • Please pay within 14 days
        </p>
      </div>
    `,
    text: "INVOICE #INV-2026-0042\n\nIssue Date: February 3, 2026\nDue Date: February 17, 2026\n\nDriving Lesson (90 min) x 4: €280.00\nTheory Exam Registration: €22.49\nLearning Material (Online Access): €49.99\n\nTotal: €352.48\n\nPlease pay within 14 days.",
  },

  // 4. Newsletter / update email
  {
    subject: "🚗 Neue Funktionen: Terminbuchung & Online-Zahlung jetzt verfügbar!",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="text-align: center; padding: 24px; background: linear-gradient(135deg, #14B8A6, #0d9488); border-radius: 12px; margin-bottom: 24px;">
          <h1 style="color: white; margin: 0; font-size: 24px;">BABM Update</h1>
          <p style="color: rgba(255,255,255,0.9); margin: 8px 0 0;">Neue Funktionen verfügbar</p>
        </div>
        <h2 style="color: #1a1a1a;">Hallo Kingsley,</h2>
        <p style="color: #333; line-height: 1.6;">
          Wir freuen uns, Ihnen einige aufregende neue Funktionen vorzustellen, die ab sofort verfügbar sind:
        </p>
        <div style="margin: 20px 0;">
          <div style="padding: 16px; background: #f0fdfa; border-left: 4px solid #14B8A6; border-radius: 0 8px 8px 0; margin-bottom: 12px;">
            <h3 style="margin: 0 0 4px; color: #0d9488;">📅 Online-Terminbuchung</h3>
            <p style="margin: 0; color: #333; font-size: 14px;">Buchen Sie Fahrstunden direkt über die App – verfügbare Zeiten werden in Echtzeit angezeigt.</p>
          </div>
          <div style="padding: 16px; background: #f0fdfa; border-left: 4px solid #14B8A6; border-radius: 0 8px 8px 0; margin-bottom: 12px;">
            <h3 style="margin: 0 0 4px; color: #0d9488;">💳 Online-Zahlung</h3>
            <p style="margin: 0; color: #333; font-size: 14px;">Bezahlen Sie Ihre Rechnungen bequem online per Kreditkarte oder SEPA-Lastschrift.</p>
          </div>
          <div style="padding: 16px; background: #f0fdfa; border-left: 4px solid #14B8A6; border-radius: 0 8px 8px 0;">
            <h3 style="margin: 0 0 4px; color: #0d9488;">📊 Fortschrittsübersicht</h3>
            <p style="margin: 0; color: #333; font-size: 14px;">Sehen Sie Ihren Ausbildungsfortschritt auf einen Blick mit der neuen Übersichtsseite.</p>
          </div>
        </div>
        <p style="color: #666; font-size: 13px; text-align: center; margin-top: 24px;">
          © 2026 BABM Fahrschulverwaltung • Alle Rechte vorbehalten
        </p>
      </div>
    `,
    text: "BABM Update - Neue Funktionen verfügbar\n\nHallo Kingsley,\n\nWir freuen uns, Ihnen einige aufregende neue Funktionen vorzustellen:\n\n1. Online-Terminbuchung\n2. Online-Zahlung\n3. Fortschrittsübersicht\n\n© 2026 BABM Fahrschulverwaltung",
  },

  // 5. Urgent / action required email
  {
    subject: "⚠️ Action Required: Your driving license document expires in 7 days",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; padding: 16px; margin-bottom: 20px;">
          <h2 style="color: #dc2626; margin: 0 0 8px;">⚠️ Document Expiring Soon</h2>
          <p style="color: #991b1b; margin: 0;">Your First Aid Certificate will expire on <strong>February 10, 2026</strong>.</p>
        </div>
        <p style="color: #333; line-height: 1.6;">Dear Kingsley,</p>
        <p style="color: #333; line-height: 1.6;">
          This is a reminder that your <strong>First Aid Certificate</strong> is expiring in 7 days.
          This document is required for your driving license application and must be valid at the
          time of your practical exam.
        </p>
        <h3 style="color: #1a1a1a;">What you need to do:</h3>
        <ol style="color: #333; line-height: 1.8;">
          <li>Schedule a new First Aid course</li>
          <li>Complete the course before your exam date</li>
          <li>Upload the new certificate to your student profile</li>
        </ol>
        <div style="margin-top: 20px; text-align: center;">
          <a href="#" style="display: inline-block; padding: 12px 32px; background: #dc2626; color: white; border-radius: 6px; text-decoration: none; font-weight: bold;">Update Document Now</a>
        </div>
        <p style="margin-top: 16px; color: #666; font-size: 12px; text-align: center;">
          If you have already renewed this document, please upload it to your profile and disregard this email.
        </p>
      </div>
    `,
    text: "⚠️ Document Expiring Soon\n\nYour First Aid Certificate will expire on February 10, 2026.\n\nDear Kingsley,\n\nThis is a reminder that your First Aid Certificate is expiring in 7 days.\n\nWhat you need to do:\n1. Schedule a new First Aid course\n2. Complete the course before your exam date\n3. Upload the new certificate to your student profile",
  },

  // 6. Short notification email
  {
    subject: "Lesson confirmed: Feb 5, 2026 at 14:00",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; padding: 20px; text-align: center;">
          <div style="font-size: 48px; margin-bottom: 8px;">✅</div>
          <h2 style="color: #16a34a; margin: 0 0 8px;">Lesson Confirmed</h2>
          <p style="color: #333; margin: 0;">
            Your driving lesson with <strong>Instructor Thomas Weber</strong> has been confirmed.
          </p>
        </div>
        <div style="margin-top: 16px; padding: 16px; background: #f9fafb; border-radius: 8px;">
          <table style="width: 100%;">
            <tr><td style="color: #666; padding: 4px 0;">Date:</td><td style="color: #333; text-align: right;">Wednesday, Feb 5, 2026</td></tr>
            <tr><td style="color: #666; padding: 4px 0;">Time:</td><td style="color: #333; text-align: right;">14:00 - 15:30</td></tr>
            <tr><td style="color: #666; padding: 4px 0;">Type:</td><td style="color: #333; text-align: right;">Practical Lesson (Überlandfahrt)</td></tr>
            <tr><td style="color: #666; padding: 4px 0;">Pickup:</td><td style="color: #333; text-align: right;">Hauptstraße 42, Berlin</td></tr>
          </table>
        </div>
        <p style="color: #666; font-size: 13px; margin-top: 16px; text-align: center;">
          Need to cancel? Please notify us at least 24 hours in advance.
        </p>
      </div>
    `,
    text: "Lesson Confirmed\n\nYour driving lesson with Instructor Thomas Weber has been confirmed.\n\nDate: Wednesday, Feb 5, 2026\nTime: 14:00 - 15:30\nType: Practical Lesson (Überlandfahrt)\nPickup: Hauptstraße 42, Berlin\n\nNeed to cancel? Please notify us at least 24 hours in advance.",
  },

  // 7. Team collaboration email (reply-style)
  {
    subject: "Re: Project Update - Email Client Feature",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <p style="color: #333; line-height: 1.6;">Hi Kingsley,</p>
        <p style="color: #333; line-height: 1.6;">
          Thanks for the update on the email client feature. I've reviewed the latest changes and everything looks great.
          The connection test fix was exactly what we needed.
        </p>
        <p style="color: #333; line-height: 1.6;">
          A few things to consider for next steps:
        </p>
        <ul style="color: #333; line-height: 1.8;">
          <li>Test the sync functionality with multiple email accounts</li>
          <li>Verify the three-column layout on tablet devices</li>
          <li>Check dark mode compatibility for all email components</li>
          <li>Add keyboard shortcuts for power users</li>
        </ul>
        <p style="color: #333; line-height: 1.6;">
          Let me know if you need any help with the testing. I'm available all afternoon.
        </p>
        <p style="color: #333; line-height: 1.6;">
          Cheers,<br/>
          <strong>Alex Schmidt</strong><br/>
          <span style="color: #666;">Lead Developer</span>
        </p>
        <div style="margin-top: 24px; padding-top: 16px; border-top: 1px solid #e5e7eb;">
          <p style="color: #999; font-size: 12px;">
            On Feb 2, 2026, Kingsley Diala wrote:<br/>
            <span style="color: #666; font-style: italic;">
              "Hey team, just finished implementing the email client connection test and sync features.
              The IMAP/SMTP integration is working well with PrivateEmail..."
            </span>
          </p>
        </div>
      </div>
    `,
    text: "Hi Kingsley,\n\nThanks for the update on the email client feature. I've reviewed the latest changes and everything looks great.\n\nA few things to consider for next steps:\n- Test the sync functionality with multiple email accounts\n- Verify the three-column layout on tablet devices\n- Check dark mode compatibility\n- Add keyboard shortcuts for power users\n\nCheers,\nAlex Schmidt\nLead Developer",
  },

  // 8. Formatted report email with tables
  {
    subject: "Weekly Report: Student Progress Summary - KW 05/2026",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h2 style="color: #1a1a1a; border-bottom: 2px solid #14B8A6; padding-bottom: 8px;">📊 Weekly Student Report</h2>
        <p style="color: #666; margin-bottom: 20px;">Calendar Week 05, 2026 • Generated on Feb 3, 2026</p>

        <h3 style="color: #1a1a1a;">Overview</h3>
        <div style="display: flex; gap: 12px; margin-bottom: 20px;">
          <div style="flex: 1; background: #f0fdfa; border-radius: 8px; padding: 16px; text-align: center;">
            <div style="font-size: 28px; font-weight: bold; color: #14B8A6;">42</div>
            <div style="font-size: 12px; color: #666;">Active Students</div>
          </div>
          <div style="flex: 1; background: #f0fdf4; border-radius: 8px; padding: 16px; text-align: center;">
            <div style="font-size: 28px; font-weight: bold; color: #16a34a;">8</div>
            <div style="font-size: 12px; color: #666;">Exams Passed</div>
          </div>
          <div style="flex: 1; background: #fef2f2; border-radius: 8px; padding: 16px; text-align: center;">
            <div style="font-size: 28px; font-weight: bold; color: #dc2626;">3</div>
            <div style="font-size: 12px; color: #666;">Cancellations</div>
          </div>
        </div>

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
            <td style="padding: 8px 12px; text-align: center; border-bottom: 1px solid #f3f4f6;">⭐ 95%</td>
          </tr>
          <tr>
            <td style="padding: 8px 12px; border-bottom: 1px solid #f3f4f6;">Lucas Fischer</td>
            <td style="padding: 8px 12px; text-align: center; border-bottom: 1px solid #f3f4f6;">10</td>
            <td style="padding: 8px 12px; text-align: center; border-bottom: 1px solid #f3f4f6;">⭐ 92%</td>
          </tr>
          <tr>
            <td style="padding: 8px 12px; border-bottom: 1px solid #f3f4f6;">Anna Berger</td>
            <td style="padding: 8px 12px; text-align: center; border-bottom: 1px solid #f3f4f6;">8</td>
            <td style="padding: 8px 12px; text-align: center; border-bottom: 1px solid #f3f4f6;">⭐ 88%</td>
          </tr>
        </table>

        <p style="color: #666; font-size: 12px; text-align: center;">
          This report was auto-generated. For detailed analytics, visit the dashboard.
        </p>
      </div>
    `,
    text: "Weekly Student Report - KW 05/2026\n\nOverview:\n- Active Students: 42\n- Exams Passed: 8\n- Cancellations: 3\n\nTop Performers:\n1. Maria Hoffmann - 12 lessons - 95%\n2. Lucas Fischer - 10 lessons - 92%\n3. Anna Berger - 8 lessons - 88%",
  },
];

async function sendTestEmails() {
  console.log(`\n📧 Sending ${testEmails.length} test emails to ${TO_EMAIL}`);
  console.log(`📤 From: ${FROM_EMAIL}\n`);

  let successCount = 0;
  let failCount = 0;

  for (let i = 0; i < testEmails.length; i++) {
    const email = testEmails[i];
    const emailNum = i + 1;

    try {
      console.log(`[${emailNum}/${testEmails.length}] Sending: "${email.subject}"`);

      const { data, error } = await resend.emails.send({
        from: FROM_EMAIL,
        to: TO_EMAIL,
        subject: email.subject,
        html: email.html,
        text: email.text,
      });

      if (error) {
        console.error(`  ❌ Failed: ${error.message}`);
        failCount++;
      } else {
        console.log(`  ✅ Sent (ID: ${data?.id})`);
        successCount++;
      }

      // Small delay between emails to avoid rate limiting
      if (i < testEmails.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 1000));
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
}

sendTestEmails().catch(console.error);
