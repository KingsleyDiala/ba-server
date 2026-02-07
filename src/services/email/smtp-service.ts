/**
 * SMTP Service
 * Handles sending emails via SMTP using nodemailer
 */

import nodemailer, { Transporter } from "nodemailer";
import prisma from "../../prismaClient.js";
import { decryptPassword } from "./email-encryption-service.js";
import { NotFoundError } from "../../middleware/appError.js";
import { serviceMessages } from "../../utils/service-translation-helper.js";
import { logger } from "../../utils/logger.js";
import { isExternalServicesEnabled, getEnvironment } from "../../utils/environment.js";

// =============================================================================
// Types
// =============================================================================

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  username: string;
  password: string; // Already decrypted
}

export interface TestSmtpConnectionResult {
  success: boolean;
  error?: string;
}

export interface SendEmailOptions {
  emailAccountId: string;
  to: string[];
  cc?: string[];
  bcc?: string[];
  subject: string;
  html: string;
  text?: string;
  messageId?: string;
  inReplyTo?: string;
  references?: string;
  attachments?: Array<{
    filename: string;
    content: Buffer | string;
    contentType?: string;
  }>;
}

export interface SendEmailResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

// =============================================================================
// Transport Cache
// =============================================================================

// Cache transporters to avoid creating new connections for each email
const transporterCache = new Map<string, { transporter: Transporter; createdAt: Date }>();
const TRANSPORTER_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

/**
 * Get or create a nodemailer transporter for the given SMTP config
 */
function getTransporter(config: SmtpConfig, cacheKey?: string): Transporter {
  // Check cache if a key is provided
  if (cacheKey) {
    const cached = transporterCache.get(cacheKey);
    if (cached) {
      const age = Date.now() - cached.createdAt.getTime();
      if (age < TRANSPORTER_CACHE_TTL_MS) {
        return cached.transporter;
      }
      // Expired, remove from cache
      transporterCache.delete(cacheKey);
    }
  }

  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure, // true for 465, false for other ports
    auth: {
      user: config.username,
      pass: config.password,
    },
    // Connection timeout settings
    connectionTimeout: 10000, // 10 seconds
    greetingTimeout: 10000, // 10 seconds
    socketTimeout: 30000, // 30 seconds
  });

  // Cache the transporter if a key is provided
  if (cacheKey) {
    transporterCache.set(cacheKey, { transporter, createdAt: new Date() });
  }

  return transporter;
}

/**
 * Clear the transporter cache for a specific email account
 */
export function clearTransporterCache(emailAccountId: string): void {
  transporterCache.delete(emailAccountId);
}

/**
 * Clear all cached transporters
 */
export function clearAllTransporterCache(): void {
  transporterCache.clear();
}

// =============================================================================
// SMTP Functions
// =============================================================================

/**
 * Test SMTP connection with the provided configuration
 * This function verifies that the SMTP server is reachable and credentials are valid
 *
 * @param config - SMTP configuration with already decrypted password
 * @returns Object with success status and optional error message
 */
export async function testSmtpConnection(config: SmtpConfig): Promise<TestSmtpConnectionResult> {
  try {
    const transporter = getTransporter(config);

    // Verify connection configuration
    await transporter.verify();

    logger.info(`SMTP connection test successful for ${config.host}:${config.port}`, {
      user: config.username,
    });

    return { success: true };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    logger.error(`SMTP connection test failed for ${config.host}:${config.port}`, {
      error: errorMessage,
    });

    return {
      success: false,
      error: errorMessage,
    };
  }
}

/**
 * Send an email using the specified email account's SMTP configuration
 *
 * @param options - Email options including recipient, subject, body, and attachments
 * @returns Object with success status, message ID, and optional error message
 */
export async function sendEmail(options: SendEmailOptions): Promise<SendEmailResult> {
  const { emailAccountId, to, cc, bcc, subject, html, text, attachments } = options;

  // Environment check: Only send emails in production and staging
  if (!isExternalServicesEnabled()) {
    logger.info(`[SMTP] Email sending skipped in ${getEnvironment()} environment`, {
      to,
      subject,
      emailAccountId,
    });
    return {
      success: false,
      error: `Email sending is disabled in ${getEnvironment()} environment. This feature only runs in production and staging.`,
    };
  }

  try {
    // Fetch the email account configuration
    const emailAccount = await prisma.emailAccount.findFirst({
      where: {
        id: emailAccountId,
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

    if (!emailAccount) {
      throw new NotFoundError(serviceMessages.validation.recordNotFound("EmailAccount"));
    }

    // Decrypt the SMTP password
    let smtpPassword: string;
    try {
      smtpPassword = decryptPassword(emailAccount.smtp_password_encrypted);
    } catch (decryptError) {
      const errorMessage =
        decryptError instanceof Error ? decryptError.message : "Password decryption failed";
      logger.error(`Failed to decrypt SMTP password for account ${emailAccountId}`, {
        error: errorMessage,
      });
      return {
        success: false,
        error: `Failed to decrypt SMTP credentials: ${errorMessage}`,
      };
    }

    // Build SMTP config
    const smtpConfig: SmtpConfig = {
      host: emailAccount.smtp_host,
      port: emailAccount.smtp_port,
      secure: emailAccount.smtp_secure,
      username: emailAccount.smtp_username,
      password: smtpPassword,
    };

    // Get or create transporter (with caching)
    const transporter = getTransporter(smtpConfig, emailAccountId);

    // Build the "from" address
    const fromAddress = emailAccount.name
      ? `"${emailAccount.name}" <${emailAccount.email_address}>`
      : emailAccount.email_address;

    // Prepare nodemailer attachments
    const nodemailerAttachments = attachments?.map(attachment => ({
      filename: attachment.filename,
      content: attachment.content,
      contentType: attachment.contentType,
    }));

    // Send the email
    const info = await transporter.sendMail({
      from: fromAddress,
      to: to.join(", "),
      cc: cc?.join(", "),
      bcc: bcc?.join(", "),
      subject,
      html,
      text: text || undefined, // Use undefined instead of empty string
      attachments: nodemailerAttachments,
    });

    logger.info(`Email sent successfully via ${emailAccount.smtp_host}`, {
      messageId: info.messageId,
    });

    return {
      success: true,
      messageId: info.messageId,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown error";

    // Clear the transporter cache if there was a connection error
    if (
      errorMessage.includes("ECONNREFUSED") ||
      errorMessage.includes("ETIMEDOUT") ||
      errorMessage.includes("ENOTFOUND") ||
      errorMessage.includes("authentication") ||
      errorMessage.includes("AUTH")
    ) {
      clearTransporterCache(emailAccountId);
    }

    logger.error(`Failed to send email via account ${emailAccountId}`, {
      error: errorMessage,
    });

    return {
      success: false,
      error: errorMessage,
    };
  }
}

/**
 * Test SMTP connection for a specific email account (by ID)
 * Fetches the account from the database and decrypts credentials
 *
 * @param emailAccountId - The ID of the email account to test
 * @returns Object with success status and optional error message
 */
export async function testSmtpConnectionByAccountId(
  emailAccountId: string
): Promise<TestSmtpConnectionResult> {
  try {
    // Fetch the email account configuration
    const emailAccount = await prisma.emailAccount.findFirst({
      where: {
        id: emailAccountId,
        deleted_at: null,
      },
      select: {
        smtp_host: true,
        smtp_port: true,
        smtp_secure: true,
        smtp_username: true,
        smtp_password_encrypted: true,
      },
    });

    if (!emailAccount) {
      return {
        success: false,
        error: serviceMessages.validation.recordNotFound("EmailAccount"),
      };
    }

    // Decrypt the SMTP password
    let smtpPassword: string;
    try {
      smtpPassword = decryptPassword(emailAccount.smtp_password_encrypted);
    } catch (decryptError) {
      const errorMessage =
        decryptError instanceof Error ? decryptError.message : "Password decryption failed";
      return {
        success: false,
        error: `Failed to decrypt SMTP credentials: ${errorMessage}`,
      };
    }

    // Test the connection
    return await testSmtpConnection({
      host: emailAccount.smtp_host,
      port: emailAccount.smtp_port,
      secure: emailAccount.smtp_secure,
      username: emailAccount.smtp_username,
      password: smtpPassword,
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    logger.error(`Failed to test SMTP connection for account ${emailAccountId}`, {
      error: errorMessage,
    });

    return {
      success: false,
      error: errorMessage,
    };
  }
}
