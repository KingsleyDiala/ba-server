import { Resend } from "resend";
import { env } from "../../config/env.js";
import { getFahrschuleRecipientEmail } from "../../utils/email-utils.js";
import {
  costEstimateEmail,
  costEstimateEmailPlainText,
  getEmailCompanyData,
} from "../../templates/email/index.js";
import { format } from "date-fns";
import { de, enUS } from "date-fns/locale";
import { logger } from "../../utils/logger.js";

/**
 * Cost Estimate Email Service
 * Handles sending cost estimate emails via Resend
 */

// Initialize Resend client
const resend = new Resend(env.RESEND_API_KEY);

interface SendCostEstimateEmailOptions {
  toEmail: string;
  recipientName: string;
  estimateNumber: string;
  totalAmount: string;
  className: string;
  validUntil: Date;
  pdfUrl: string;
  pdfBuffer?: Buffer;
  customMessage?: string;
  language?: "de" | "en";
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
 * Send cost estimate email with PDF attachment
 */
export async function sendCostEstimateEmail(
  options: SendCostEstimateEmailOptions
): Promise<EmailResult> {
  const {
    toEmail,
    recipientName,
    estimateNumber,
    totalAmount,
    className,
    validUntil,
    pdfUrl,
    pdfBuffer,
    customMessage,
    language = "de",
  } = options;

  // Check configuration
  if (!isConfigured()) {
    logger.warn("Resend not configured. Cost estimate email not sent.");
    if (process.env.NODE_ENV === "development") {
      logger.info("Development Mode - Cost estimate email would be sent:", {
        to: toEmail,
        estimateNumber,
        totalAmount,
        pdfUrl,
      });
    }
    return { success: false, error: "Resend not configured" };
  }

  try {
    // Get company data for email template
    const company = await getEmailCompanyData();

    // Format the valid until date
    const formattedValidUntil = format(new Date(validUntil), "dd.MM.yyyy", {
      locale: language === "de" ? de : enUS,
    });

    // Format total amount for display (ensure proper German format)
    const formattedTotalAmount = totalAmount.includes(",")
      ? totalAmount
      : parseFloat(totalAmount).toLocaleString("de-DE", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });

    // Build email content
    const emailData = {
      recipientName,
      estimateNumber,
      totalAmount: formattedTotalAmount,
      className,
      validUntil: formattedValidUntil,
      branchName: company.companyName,
      customMessage,
      language,
    };

    const html = costEstimateEmail(emailData, company);
    const text = costEstimateEmailPlainText(emailData, company);

    // Build subject
    let subject =
      language === "de"
        ? `Kostenvoranschlag ${estimateNumber} - ${company.companyName}`
        : `Cost Estimate ${estimateNumber} - ${company.companyName}`;

    // Apply development/admin email override if configured
    const {
      email: recipientEmail,
      overridden,
      originalEmail,
    } = await getFahrschuleRecipientEmail(toEmail);
    const finalRecipient = recipientEmail;
    if (overridden) {
      subject = `[→ ${originalEmail}] ${subject}`;
    }

    logger.info(`Sending cost estimate email to: ${finalRecipient}`);

    // Prepare attachments - either use provided buffer or fetch from URL
    let attachments: { content: Buffer; filename: string }[] | undefined;

    if (pdfBuffer) {
      attachments = [
        {
          content: pdfBuffer,
          filename: `${estimateNumber}.pdf`,
        },
      ];
    } else if (pdfUrl) {
      // Fetch PDF from URL
      try {
        const response = await fetch(pdfUrl);
        if (response.ok) {
          const arrayBuffer = await response.arrayBuffer();
          attachments = [
            {
              content: Buffer.from(arrayBuffer),
              filename: `${estimateNumber}.pdf`,
            },
          ];
        } else {
          logger.warn("Failed to fetch PDF from URL, sending without attachment");
        }
      } catch (fetchError) {
        logger.warn("Error fetching PDF:", fetchError);
        // Continue without attachment
      }
    }

    // Send email via Resend
    const { data, error } = await resend.emails.send({
      from: env.RESEND_FROM_EMAIL,
      to: finalRecipient,
      subject,
      html,
      text,
      attachments,
    });

    if (error) {
      logger.error("Resend error:", {
        name: error.name,
        message: error.message,
      });
      return {
        success: false,
        error: error.message || "Failed to send email",
      };
    }

    logger.info(`Cost estimate email sent successfully. Message ID: ${data?.id}`);

    return { success: true, messageId: data?.id };
  } catch (error: any) {
    logger.error("Failed to send cost estimate email:", error.message);

    return {
      success: false,
      error: error.message || "Failed to send email",
    };
  }
}

export { isConfigured, type SendCostEstimateEmailOptions, type EmailResult };
