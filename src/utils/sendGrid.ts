import sgMail from "@sendgrid/mail";
import { getAccountService } from "../services/db/auth/account-service.js";
import { env } from "../config/env.js";
import { getUserService } from "../services/db/auth/userService.js";

export const sendAccountPasswordResetEmail = async (email: string, resetToken: string) => {
  // Check if SendGrid is properly configured
  if (!env.SENDGRID_API_KEY) {
    console.warn("SENDGRID_API_KEY not configured. Password reset email not sent.");

    // In development, log the reset link for testing
    if (process.env.NODE_ENV === "development") {
      const resetUrl = `${env.CLIENT_URL}/auth/reset-password?token=${resetToken}`;
      console.log("🔗 Development Mode - Password Reset Link:", resetUrl);
      console.log("📧 Recipient:", email);
    }

    return { status: "skipped" };
  }

  if (!env.SENDGRID_RESET_PASSWORD_TEMPLATE_ID) {
    console.warn("SENDGRID_TEMPLATE_ID not configured. Cannot send dynamic template email.");
    return { status: "sent" }; // Fake success to prevent enumeration
  }

  if (!env.CLIENT_URL) {
    console.warn("CLIENT_URL not configured. Cannot generate reset link.");
    return { status: "sent" }; // Fake success to prevent enumeration
  }

  const resetUrl = `${env.CLIENT_URL}/auth/reset-password?token=${resetToken}`;

  // Use environment variable for sender email or fallback to default
  // In production, this email MUST be verified in SendGrid
  const senderEmail = process.env.SENDGRID_SENDER_EMAIL;

  if (!senderEmail) {
    console.error("SENDGRID_SENDER_EMAIL not configured. This is required for sending emails.");
    console.error(
      "Please set SENDGRID_SENDER_EMAIL environment variable with a verified email address."
    );
    return { status: "sent" }; // Fake success to prevent enumeration
  }

  try {
    // Get account by email to personalize the email
    const account = await getAccountService({ email });

    if (!account) {
      // Don't throw error to prevent email enumeration attacks
      console.info(`Password reset requested for non-existent account: ${email}`);
      return { status: "sent" }; // Fake success response
    }

    const user = await getUserService({ id: account.entity_id });

    // Prepare dynamic template data
    const templateData = {
      first_name: user.first_name,
      secure_link: resetUrl,
      email: email,
      // Add any additional data your template might need
      company: "BA Business Manager",
      supportEmail: senderEmail,
      // Also try common alternative naming conventions
      firstName: user.first_name,
      secureLink: resetUrl,
      resetLink: resetUrl,
      user_name: user.first_name,
      userName: user.first_name,
    };

    const msg = {
      to: email,
      from: senderEmail,
      templateId: env.SENDGRID_RESET_PASSWORD_TEMPLATE_ID,
      dynamicTemplateData: templateData,
    };

    sgMail.setApiKey(env.SENDGRID_API_KEY);

    // Log the message being sent for debugging
    console.log("📧 SendGrid Message:", JSON.stringify(msg, null, 2));

    const response = await sgMail.send(msg);

    // Log detailed response for debugging
    console.log("📤 SendGrid Response:", JSON.stringify(response, null, 2));
    console.info(`Password reset email sent successfully to: ${email}`);
    console.info(`🔍 SendGrid Message ID: ${response[0]?.headers?.["x-message-id"]}`);
    console.info("📊 Check SendGrid Activity Feed with this Message ID for delivery status");

    return response;
  } catch (error: any) {
    // In development, still show the reset link for testing even if email fails
    if (process.env.NODE_ENV === "development") {
      console.log("🔗 Development Mode - Email failed but here's the reset link:", resetUrl);
      console.log("📧 Intended recipient:", email);
    }

    // Log the full error for debugging
    console.error("🚨 SendGrid Error Details:", {
      code: error.code,
      message: error.message,
      response: error.response?.body || error.response,
      stack: error.stack,
    });

    // Log detailed error information for debugging
    if (error.code === 403) {
      console.error("SendGrid 403 Forbidden Error - Possible causes:");
      console.error(`1. Sender email '${senderEmail}' not verified in SendGrid`);
      console.error("2. API key doesn't have permission to send emails");
      console.error("3. API key is invalid or expired");
      console.error("4. Account may be suspended or have sending restrictions");
      console.error("5. Dynamic template ID may be invalid or not accessible");
      console.error("");
      console.error("Solutions:");
      console.error("- Verify the sender email in your SendGrid dashboard");
      console.error("- Check that your API key has 'Mail Send' permissions");
      console.error(
        "- Use a verified sender email by setting SENDGRID_SENDER_EMAIL environment variable"
      );
      console.error(
        "- Verify that SENDGRID_RESET_PASSWORD_TEMPLATE_ID is correct and template exists"
      );
      console.error("- For development, you can use SendGrid's sandbox mode");
    } else if (error.code === 401) {
      console.error("SendGrid 401 Unauthorized - API key is invalid or missing");
      console.error("Please check your SENDGRID_API_KEY environment variable");
    } else if (error.code === 400) {
      console.error("SendGrid 400 Bad Request - Check your request data:");
      console.error("- Template ID might be invalid");
      console.error("- Dynamic template data might be malformed");
      console.error("- Sender email might be invalid");
    } else {
      console.error("Error sending account password reset email:", error);
    }

    // Don't throw error to prevent email enumeration attacks
    return { status: "sent" }; // Fake success response
  }
};

// Legacy function for backward compatibility
export const sendResetPasswordEmail = async (_options: { to: string; from: string }) => {
  // This function exists for backward compatibility but always returns fake success
  // to prevent email enumeration. The actual implementation should use sendAccountPasswordResetEmail
  return { status: "sent" };
};
