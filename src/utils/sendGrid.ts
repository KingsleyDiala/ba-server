/**
 * Email utilities for password reset and other transactional emails
 * Uses Resend for email delivery
 */

import { Resend } from "resend";
import { getAccountService } from "../services/db/auth/account-service.js";
import { env } from "../config/env.js";
import { getUserService } from "../services/db/auth/userService.js";
import { getFahrschuleRecipientEmail } from "./email-utils.js";

// Initialize Resend client
const resend = new Resend(env.RESEND_API_KEY);

/**
 * Generate password reset email HTML
 */
function generatePasswordResetEmailHtml(firstName: string, resetUrl: string): string {
  return `
<!DOCTYPE html>
<html lang="de">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Passwort zurücksetzen</title>
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f5f5f5;">
  <table role="presentation" style="width: 100%; border-collapse: collapse;">
    <tr>
      <td align="center" style="padding: 40px 20px;">
        <table role="presentation" style="max-width: 600px; width: 100%; background-color: #ffffff; border-radius: 8px; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);">
          <!-- Header -->
          <tr>
            <td style="padding: 40px 40px 20px; text-align: center; border-bottom: 1px solid #eee;">
              <h1 style="margin: 0; font-size: 24px; color: #1a365d; font-weight: 600;">BA Fahrschule</h1>
            </td>
          </tr>

          <!-- Content -->
          <tr>
            <td style="padding: 40px;">
              <h2 style="margin: 0 0 20px; font-size: 20px; color: #333; font-weight: 600;">Passwort zurücksetzen</h2>
              <p style="margin: 0 0 20px; font-size: 16px; line-height: 1.6; color: #555;">
                Hallo ${firstName},
              </p>
              <p style="margin: 0 0 30px; font-size: 16px; line-height: 1.6; color: #555;">
                Sie haben eine Anfrage zum Zurücksetzen Ihres Passworts gestellt. Klicken Sie auf den Button unten, um ein neues Passwort zu erstellen.
              </p>

              <!-- Button -->
              <table role="presentation" style="width: 100%;">
                <tr>
                  <td align="center">
                    <a href="${resetUrl}" style="display: inline-block; padding: 14px 32px; background-color: #1a365d; color: #ffffff; text-decoration: none; font-size: 16px; font-weight: 600; border-radius: 6px;">
                      Passwort zurücksetzen
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin: 30px 0 0; font-size: 14px; line-height: 1.6; color: #888;">
                Dieser Link ist 1 Stunde gültig. Falls Sie diese Anfrage nicht gestellt haben, können Sie diese E-Mail ignorieren.
              </p>

              <p style="margin: 20px 0 0; font-size: 14px; line-height: 1.6; color: #888;">
                Falls der Button nicht funktioniert, kopieren Sie diesen Link in Ihren Browser:<br>
                <a href="${resetUrl}" style="color: #1a365d; word-break: break-all;">${resetUrl}</a>
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding: 20px 40px; background-color: #f9f9f9; border-top: 1px solid #eee; border-radius: 0 0 8px 8px;">
              <p style="margin: 0; font-size: 12px; color: #888; text-align: center;">
                © ${new Date().getFullYear()} BA Fahrschule. Alle Rechte vorbehalten.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}

/**
 * Generate password reset email plain text
 */
function generatePasswordResetEmailText(firstName: string, resetUrl: string): string {
  return `
Passwort zurücksetzen

Hallo ${firstName},

Sie haben eine Anfrage zum Zurücksetzen Ihres Passworts gestellt.

Bitte klicken Sie auf den folgenden Link, um ein neues Passwort zu erstellen:
${resetUrl}

Dieser Link ist 1 Stunde gültig. Falls Sie diese Anfrage nicht gestellt haben, können Sie diese E-Mail ignorieren.

---
BA Fahrschule
  `.trim();
}

/**
 * Send password reset email using Resend
 */
export const sendAccountPasswordResetEmail = async (email: string, resetToken: string) => {
  // Check if Resend is properly configured
  if (!env.RESEND_API_KEY) {
    return { status: "skipped" };
  }

  if (!env.CLIENT_URL) {
    return { status: "sent" }; // Fake success to prevent enumeration
  }

  const resetUrl = `${env.CLIENT_URL}/auth/reset-password?token=${resetToken}`;
  const fromEmail = env.RESEND_FROM_EMAIL;

  if (!fromEmail) {
    return { status: "sent" }; // Fake success to prevent enumeration
  }

  try {
    // Get account by email to personalize the email
    const account = await getAccountService({ email });

    if (!account) {
      // Don't throw error to prevent email enumeration attacks
      return { status: "sent" }; // Fake success response
    }

    const user = await getUserService({ id: account.entity_id });

    // Apply development/admin email override if configured
    const {
      email: recipientEmail,
      overridden,
      originalEmail,
    } = await getFahrschuleRecipientEmail(email);

    // Generate email content
    const html = generatePasswordResetEmailHtml(user.first_name, resetUrl);
    const text = generatePasswordResetEmailText(user.first_name, resetUrl);

    let subject = "Passwort zurücksetzen - BA Fahrschule";
    if (overridden) {
      subject = `[→ ${originalEmail}] ${subject}`;
    }

    const { data, error } = await resend.emails.send({
      from: fromEmail,
      to: recipientEmail,
      subject,
      html,
      text,
    });

    if (error) {
      return { status: "sent" }; // Fake success to prevent enumeration
    }

    return { status: "sent", messageId: data?.id };
  } catch {
    // Don't throw error to prevent email enumeration attacks
    return { status: "sent" }; // Fake success response
  }
};

// Legacy function for backward compatibility
export const sendResetPasswordEmail = async (_: { to: string; from: string }) => {
  // This function exists for backward compatibility but always returns fake success
  // to prevent email enumeration. The actual implementation should use sendAccountPasswordResetEmail
  return { status: "sent" };
};

// Note: send2FAEmailOtp is no longer needed - use sendTwoFactorEmail from email-service.ts instead

/**
 * Device info interface for security alert emails
 */
interface DeviceAlertInfo {
  device?: string;
  browser?: string;
  os?: string;
  location?: string;
  ipAddress?: string;
  timestamp: string;
}

/**
 * Generate new device login email HTML
 */
function generateNewDeviceLoginEmailHtml(firstName: string, deviceInfo: DeviceAlertInfo): string {
  const { device, browser, os, location, ipAddress, timestamp } = deviceInfo;
  const formattedTimestamp = new Date(timestamp).toLocaleString("de-DE", {
    dateStyle: "medium",
    timeStyle: "short",
  });

  return `
<!DOCTYPE html>
<html lang="de">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Neue Anmeldung erkannt</title>
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f5f5f5;">
  <table role="presentation" style="width: 100%; border-collapse: collapse;">
    <tr>
      <td align="center" style="padding: 40px 20px;">
        <table role="presentation" style="max-width: 600px; width: 100%; background-color: #ffffff; border-radius: 8px; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);">
          <!-- Header -->
          <tr>
            <td style="padding: 40px 40px 20px; text-align: center; border-bottom: 1px solid #eee;">
              <h1 style="margin: 0; font-size: 24px; color: #1a365d; font-weight: 600;">BA Fahrschule</h1>
            </td>
          </tr>

          <!-- Alert Banner -->
          <tr>
            <td style="padding: 20px 40px; background-color: #fef3c7; border-left: 4px solid #f59e0b;">
              <p style="margin: 0; font-size: 14px; color: #92400e; font-weight: 600;">
                ⚠️ Sicherheitshinweis: Neue Anmeldung erkannt
              </p>
            </td>
          </tr>

          <!-- Content -->
          <tr>
            <td style="padding: 40px;">
              <h2 style="margin: 0 0 20px; font-size: 20px; color: #333; font-weight: 600;">Hallo ${firstName},</h2>
              <p style="margin: 0 0 20px; font-size: 16px; line-height: 1.6; color: #555;">
                Wir haben eine Anmeldung bei Ihrem Konto von einem neuen Gerät festgestellt:
              </p>

              <!-- Device Info Table -->
              <table role="presentation" style="width: 100%; border-collapse: collapse; margin: 20px 0; background-color: #f9fafb; border-radius: 8px;">
                ${
                  device
                    ? `
                <tr>
                  <td style="padding: 12px 16px; font-size: 14px; color: #6b7280; border-bottom: 1px solid #e5e7eb;">Gerät</td>
                  <td style="padding: 12px 16px; font-size: 14px; color: #111827; font-weight: 500; border-bottom: 1px solid #e5e7eb;">${device}</td>
                </tr>
                `
                    : ""
                }
                ${
                  browser
                    ? `
                <tr>
                  <td style="padding: 12px 16px; font-size: 14px; color: #6b7280; border-bottom: 1px solid #e5e7eb;">Browser</td>
                  <td style="padding: 12px 16px; font-size: 14px; color: #111827; font-weight: 500; border-bottom: 1px solid #e5e7eb;">${browser}</td>
                </tr>
                `
                    : ""
                }
                ${
                  os
                    ? `
                <tr>
                  <td style="padding: 12px 16px; font-size: 14px; color: #6b7280; border-bottom: 1px solid #e5e7eb;">Betriebssystem</td>
                  <td style="padding: 12px 16px; font-size: 14px; color: #111827; font-weight: 500; border-bottom: 1px solid #e5e7eb;">${os}</td>
                </tr>
                `
                    : ""
                }
                ${
                  location
                    ? `
                <tr>
                  <td style="padding: 12px 16px; font-size: 14px; color: #6b7280; border-bottom: 1px solid #e5e7eb;">Standort</td>
                  <td style="padding: 12px 16px; font-size: 14px; color: #111827; font-weight: 500; border-bottom: 1px solid #e5e7eb;">${location}</td>
                </tr>
                `
                    : ""
                }
                ${
                  ipAddress
                    ? `
                <tr>
                  <td style="padding: 12px 16px; font-size: 14px; color: #6b7280; border-bottom: 1px solid #e5e7eb;">IP-Adresse</td>
                  <td style="padding: 12px 16px; font-size: 14px; color: #111827; font-weight: 500; border-bottom: 1px solid #e5e7eb;">${ipAddress}</td>
                </tr>
                `
                    : ""
                }
                <tr>
                  <td style="padding: 12px 16px; font-size: 14px; color: #6b7280;">Zeitpunkt</td>
                  <td style="padding: 12px 16px; font-size: 14px; color: #111827; font-weight: 500;">${formattedTimestamp}</td>
                </tr>
              </table>

              <p style="margin: 20px 0; font-size: 16px; line-height: 1.6; color: #555;">
                Wenn Sie sich kürzlich angemeldet haben, können Sie diese Nachricht ignorieren.
              </p>

              <p style="margin: 20px 0 0; font-size: 16px; line-height: 1.6; color: #dc2626; font-weight: 500;">
                Falls Sie diese Anmeldung nicht durchgeführt haben, ändern Sie bitte umgehend Ihr Passwort und überprüfen Sie Ihre Kontoaktivitäten.
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding: 20px 40px; background-color: #f9f9f9; border-top: 1px solid #eee; border-radius: 0 0 8px 8px;">
              <p style="margin: 0; font-size: 12px; color: #888; text-align: center;">
                © ${new Date().getFullYear()} BA Fahrschule. Alle Rechte vorbehalten.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}

/**
 * Generate new device login email plain text
 */
function generateNewDeviceLoginEmailText(firstName: string, deviceInfo: DeviceAlertInfo): string {
  const { device, browser, os, location, ipAddress, timestamp } = deviceInfo;
  const formattedTimestamp = new Date(timestamp).toLocaleString("de-DE", {
    dateStyle: "medium",
    timeStyle: "short",
  });

  const details = [
    device && `Gerät: ${device}`,
    browser && `Browser: ${browser}`,
    os && `Betriebssystem: ${os}`,
    location && `Standort: ${location}`,
    ipAddress && `IP-Adresse: ${ipAddress}`,
    `Zeitpunkt: ${formattedTimestamp}`,
  ]
    .filter(Boolean)
    .join("\n");

  return `
Neue Anmeldung erkannt

Hallo ${firstName},

Wir haben eine Anmeldung bei Ihrem Konto von einem neuen Gerät festgestellt:

${details}

Wenn Sie sich kürzlich angemeldet haben, können Sie diese Nachricht ignorieren.

ACHTUNG: Falls Sie diese Anmeldung nicht durchgeführt haben, ändern Sie bitte umgehend Ihr Passwort und überprüfen Sie Ihre Kontoaktivitäten.

---
BA Fahrschule
  `.trim();
}

/**
 * Send new device login alert email
 */
export const sendNewDeviceLoginEmail = async (
  accountId: string,
  deviceInfo: DeviceAlertInfo
): Promise<{ status: string; messageId?: string }> => {
  // Check if Resend is properly configured
  if (!env.RESEND_API_KEY) {
    return { status: "skipped" };
  }

  const fromEmail = env.RESEND_FROM_EMAIL;
  if (!fromEmail) {
    return { status: "skipped" };
  }

  try {
    const account = await getAccountService({ id: accountId });
    if (!account) {
      return { status: "skipped" };
    }

    const user = await getUserService({ id: account.entity_id });
    if (!user) {
      return { status: "skipped" };
    }

    // Apply development/admin email override if configured
    const {
      email: recipientEmail,
      overridden: deviceOverridden,
      originalEmail: deviceOriginalEmail,
    } = await getFahrschuleRecipientEmail(account.email);

    // Generate email content
    const html = generateNewDeviceLoginEmailHtml(user.first_name, deviceInfo);
    const text = generateNewDeviceLoginEmailText(user.first_name, deviceInfo);

    let subject = "Sicherheitshinweis: Neue Anmeldung bei Ihrem Konto - BA Fahrschule";
    if (deviceOverridden) {
      subject = `[→ ${deviceOriginalEmail}] ${subject}`;
    }

    const { data, error } = await resend.emails.send({
      from: fromEmail,
      to: recipientEmail,
      subject,
      html,
      text,
    });

    if (error) {
      console.error("Failed to send new device login email:", error);
      return { status: "failed" };
    }

    return { status: "sent", messageId: data?.id };
  } catch (error) {
    console.error("Error sending new device login email:", error);
    return { status: "failed" };
  }
};
