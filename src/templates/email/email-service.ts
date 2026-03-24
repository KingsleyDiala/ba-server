/**
 * Email Service
 * Central service for rendering and sending emails using inline templates.
 * Fetches company settings for branding consistency.
 * Uses Resend for email delivery.
 */

import { Resend } from "resend";
import { getCompanySettings } from "../../services/db/fahrschule/companySettings.js";
import { getFahrschuleRecipientEmail } from "../../utils/email-utils.js";
import { getEmailCompatibleLogoUrl } from "../../utils/svg-to-png.js";
import { env } from "../../config/env.js";
import { twoFactorCodeEmail, twoFactorCodeEmailPlainText } from "./two-factor-code.js";
import { passwordResetCodeEmail, passwordResetCodeEmailPlainText } from "./password-reset-code.js";
import type { EmailCompanyData, TwoFactorEmailData } from "./types.js";

// Initialize Resend client
const resend = new Resend(env.RESEND_API_KEY);

/**
 * Fetch company settings and transform to email template format
 * Converts SVG logos to PNG for email compatibility (most email clients don't support SVG)
 */
async function getEmailCompanyData(): Promise<EmailCompanyData> {
  const settings = await getCompanySettings();

  // Build logo URL from file if available
  // Convert SVG to PNG for email compatibility (most email clients don't support SVG)
  const originalLogoUrl = settings.logo_file?.url ?? null;
  const logoUrl = await getEmailCompatibleLogoUrl(originalLogoUrl);

  // Build full address
  const addressParts = [settings.address, settings.postcode, settings.city, settings.country]
    .filter(Boolean)
    .join(", ");

  return {
    companyName: settings.company_name,
    companyLogo: logoUrl,
    companyWebsite: settings.company_website,
    companyEmail: settings.company_email,
    companyAddress: addressParts || null,
    companyPhoneOne: settings.company_phone_1,
    companyPhoneTwo: settings.company_phone_2,
    facebookUrl: settings.facebook_url,
    instagramUrl: settings.instagram_url,
    twitterUrl: settings.twitter_url,
    linkedinUrl: settings.linkedin_url,
  };
}

/**
 * Send email using Resend with inline HTML template
 */
async function sendEmail(options: {
  to: string;
  subject: string;
  html: string;
  text?: string;
  attachments?: Array<{ filename: string; content: Buffer | string }>;
}): Promise<{ status: "sent" | "skipped"; messageId?: string }> {
  const { to, subject, html, text, attachments } = options;

  // Check if Resend is configured
  if (!env.RESEND_API_KEY) {
    return { status: "skipped" };
  }

  const fromEmail = env.RESEND_FROM_EMAIL;
  if (!fromEmail) {
    return { status: "skipped" };
  }

  // Apply development/admin email override if configured
  const {
    email: recipientEmail,
    overridden,
    originalEmail,
  } = await getFahrschuleRecipientEmail(to);
  const finalSubject = overridden ? `[→ ${originalEmail}] ${subject}` : subject;

  try {
    const { data, error } = await resend.emails.send({
      from: fromEmail,
      to: recipientEmail,
      subject: finalSubject,
      html,
      text: text || undefined,
      ...(attachments && attachments.length > 0 && { attachments }),
    });

    if (error) {
      // Return sent to prevent enumeration attacks
      return { status: "sent" };
    }

    return { status: "sent", messageId: data?.id };
  } catch {
    // Return sent to prevent enumeration attacks
    return { status: "sent" };
  }
}

/**
 * Send 2FA verification code email
 */
export async function sendTwoFactorEmail(
  email: string,
  code: string,
  options: {
    language?: "de" | "en";
    expiryMinutes?: number;
    firstName?: string;
  } = {}
): Promise<{ status: "sent" | "skipped" }> {
  const { language = "de", expiryMinutes = 10, firstName } = options;

  try {
    // Get company branding
    const companyData = await getEmailCompanyData();

    // Build email data
    const emailData: TwoFactorEmailData = {
      code,
      expiryMinutes,
      firstName,
      language,
    };

    // Render templates
    const html = twoFactorCodeEmail(emailData, companyData);
    const text = twoFactorCodeEmailPlainText(emailData, companyData);

    // German-only subject
    const subject = "Ihr Bestätigungscode";

    // Send email
    const result = await sendEmail({
      to: email,
      subject,
      html,
      text,
    });

    return { status: result.status };
  } catch {
    // Return sent to prevent enumeration
    return { status: "sent" };
  }
}

/**
 * Send password reset code email (mobile flow)
 */
export async function sendPasswordResetCodeTemplateEmail(
  email: string,
  code: string,
  firstName: string
): Promise<{ status: "sent" | "skipped" }> {
  try {
    const companyData = await getEmailCompanyData();

    const html = passwordResetCodeEmail({ firstName, code, expiryMinutes: 15 }, companyData);
    const text = passwordResetCodeEmailPlainText(
      { firstName, code, expiryMinutes: 15 },
      companyData
    );

    const result = await sendEmail({
      to: email,
      subject: "Ihr Passwort-Code - " + companyData.companyName,
      html,
      text,
    });

    return { status: result.status };
  } catch {
    return { status: "sent" };
  }
}

// Export for use in other modules
export { getEmailCompanyData, sendEmail };
export type { EmailCompanyData, TwoFactorEmailData };
