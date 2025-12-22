import sgMail from "@sendgrid/mail";
import { env } from "../../config/env.js";
import prisma from "../../prismaClient.js";

/**
 * Invoice Email Service
 * Handles sending invoices, reminders, and notifications via SendGrid
 */

interface InvoiceEmailOptions {
  invoiceId: string;
  recipientEmail?: string;
  attachPdf?: boolean;
  pdfBuffer?: Buffer;
  subject?: string;
  templateType?: "invoice" | "reminder" | "credit_note" | "void_notification";
}

interface EmailResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

/**
 * Get configured sender email or throw error
 */
function getSenderEmail(): string {
  const senderEmail = process.env.SENDGRID_FROM_EMAIL || process.env.SENDGRID_SENDER_EMAIL;

  if (!senderEmail) {
    throw new Error(
      "SENDGRID_FROM_EMAIL or SENDGRID_SENDER_EMAIL environment variable is required"
    );
  }

  return senderEmail;
}

/**
 * Check if SendGrid is properly configured
 */
function isConfigured(): boolean {
  return !!(
    env.SENDGRID_API_KEY &&
    (process.env.SENDGRID_FROM_EMAIL || process.env.SENDGRID_SENDER_EMAIL)
  );
}

/**
 * Send invoice email to customer
 */
async function sendInvoiceEmail(options: InvoiceEmailOptions): Promise<EmailResult> {
  const {
    invoiceId,
    recipientEmail,
    attachPdf = true,
    pdfBuffer,
    templateType = "invoice",
  } = options;

  // Check configuration
  if (!isConfigured()) {
    console.warn("SendGrid not configured. Invoice email not sent.");
    if (process.env.NODE_ENV === "development") {
      console.log("📧 Development Mode - Invoice email would be sent for:", invoiceId);
    }
    return { success: false, error: "SendGrid not configured" };
  }

  try {
    // Fetch invoice with all related data
    const invoice = await prisma.trainingInvoice.findUnique({
      where: { id: invoiceId },
      include: {
        student: {
          include: {
            branch: true,
          },
        },
        benefactor: true,
        invoice_line_items: true,
      },
    });

    if (!invoice) {
      return { success: false, error: "Invoice not found" };
    }

    // Determine recipient
    const toEmail =
      recipientEmail ||
      (invoice.benefactor_id ? invoice.benefactor?.email : invoice.student?.email);

    if (!toEmail) {
      return { success: false, error: "No recipient email found" };
    }

    const senderEmail = getSenderEmail();
    const branchName = invoice.student?.branch?.name || "Fahrschule";
    const invoiceNumber = invoice.invoice_number_formatted || `RE-${invoice.invoice_number}`;

    // Build email subject based on template type
    const subjects: Record<string, string> = {
      invoice: `Rechnung ${invoiceNumber} - ${branchName}`,
      reminder: `Zahlungserinnerung: Rechnung ${invoiceNumber} - ${branchName}`,
      credit_note: `Gutschrift ${invoiceNumber} - ${branchName}`,
      void_notification: `Stornierung: Rechnung ${invoiceNumber} - ${branchName}`,
    };

    const subject = options.subject || subjects[templateType];

    // Build email content based on type
    const content = buildEmailContent({
      invoice,
      templateType,
      branchName,
      invoiceNumber,
    });

    // Prepare email message
    const msg: sgMail.MailDataRequired = {
      to: toEmail,
      from: {
        email: senderEmail,
        name: branchName,
      },
      subject,
      html: content.html,
      text: content.text,
    };

    // Attach PDF if provided
    if (attachPdf && pdfBuffer) {
      msg.attachments = [
        {
          content: pdfBuffer.toString("base64"),
          filename: `${invoiceNumber}.pdf`,
          type: "application/pdf",
          disposition: "attachment",
        },
      ];
    }

    // Set API key and send
    sgMail.setApiKey(env.SENDGRID_API_KEY!);

    console.log(`📧 Sending ${templateType} email to: ${toEmail}`);

    const response = await sgMail.send(msg);
    const messageId = response[0]?.headers?.["x-message-id"];

    console.log(`✅ Email sent successfully. Message ID: ${messageId}`);

    // Update invoice sent_at timestamp if this is the first send
    if (templateType === "invoice" && !invoice.sent_at) {
      await prisma.trainingInvoice.update({
        where: { id: invoiceId },
        data: { sent_at: new Date() },
      });
    }

    return { success: true, messageId };
  } catch (error: any) {
    console.error("❌ Failed to send invoice email:", error.message);

    if (error.response?.body?.errors) {
      console.error("SendGrid errors:", JSON.stringify(error.response.body.errors, null, 2));
    }

    return {
      success: false,
      error: error.message || "Failed to send email",
    };
  }
}

/**
 * Send payment reminder email
 */
async function sendPaymentReminderEmail(
  invoiceId: string,
  reminderType: "FIRST_REMINDER" | "SECOND_REMINDER" | "THIRD_REMINDER" | "FINAL_NOTICE"
): Promise<EmailResult> {
  const reminderSubjects: Record<string, string> = {
    FIRST_REMINDER: "Freundliche Zahlungserinnerung",
    SECOND_REMINDER: "2. Zahlungserinnerung - Rechnung überfällig",
    THIRD_REMINDER: "3. Zahlungserinnerung - Dringend",
    FINAL_NOTICE: "Letzte Mahnung - Rechnung stark überfällig",
  };

  return sendInvoiceEmail({
    invoiceId,
    templateType: "reminder",
    subject: reminderSubjects[reminderType],
  });
}

/**
 * Send credit note notification
 */
async function sendCreditNoteEmail(invoiceId: string): Promise<EmailResult> {
  return sendInvoiceEmail({
    invoiceId,
    templateType: "credit_note",
  });
}

/**
 * Send void notification email
 */
async function sendVoidNotificationEmail(invoiceId: string): Promise<EmailResult> {
  return sendInvoiceEmail({
    invoiceId,
    templateType: "void_notification",
    attachPdf: false,
  });
}

/**
 * Build email content based on template type
 */
function buildEmailContent(params: {
  invoice: any;
  templateType: string;
  branchName: string;
  invoiceNumber: string;
}): { html: string; text: string } {
  const { invoice, templateType, branchName, invoiceNumber } = params;

  const studentName =
    `${invoice.student?.first_name || ""} ${invoice.student?.last_name || ""}`.trim();
  const totalAmount = invoice.total_amount?.toFixed(2) || "0.00";
  const balanceDue = invoice.balance_due?.toFixed(2) || "0.00";
  const dueDate = invoice.due_date ? new Date(invoice.due_date).toLocaleDateString("de-DE") : "";

  const templates: Record<string, { html: string; text: string }> = {
    invoice: {
      html: `
<!DOCTYPE html>
<html lang="de">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
  <div style="background-color: #f5f5f5; padding: 20px; border-radius: 5px; margin-bottom: 20px;">
    <h1 style="color: #dc3545; margin: 0;">Rechnung ${invoiceNumber}</h1>
    <p style="color: #666; margin: 10px 0 0 0;">${branchName}</p>
  </div>
  
  <p>Sehr geehrte(r) ${studentName},</p>
  
  <p>anbei erhalten Sie Ihre Rechnung <strong>${invoiceNumber}</strong> über folgenden Betrag:</p>
  
  <div style="background-color: #e9ecef; padding: 15px; border-radius: 5px; margin: 20px 0;">
    <table style="width: 100%; border-collapse: collapse;">
      <tr>
        <td style="padding: 5px 0;">Rechnungsbetrag:</td>
        <td style="text-align: right; font-weight: bold;">${totalAmount} €</td>
      </tr>
      <tr>
        <td style="padding: 5px 0;">Fälligkeitsdatum:</td>
        <td style="text-align: right;">${dueDate}</td>
      </tr>
    </table>
  </div>
  
  <p>Bitte überweisen Sie den Betrag unter Angabe der Rechnungsnummer <strong>${invoiceNumber}</strong> auf das in der Rechnung angegebene Konto.</p>
  
  <p>Die Rechnung finden Sie im Anhang dieser E-Mail als PDF-Dokument.</p>
  
  <p>Bei Fragen zu dieser Rechnung stehen wir Ihnen gerne zur Verfügung.</p>
  
  <p>Mit freundlichen Grüßen<br>${branchName}</p>
  
  <div style="border-top: 1px solid #ccc; margin-top: 30px; padding-top: 15px; font-size: 12px; color: #666;">
    <p>Diese E-Mail wurde automatisch generiert. Bitte antworten Sie nicht direkt auf diese E-Mail.</p>
  </div>
</body>
</html>
      `.trim(),
      text: `
Rechnung ${invoiceNumber}
${branchName}

Sehr geehrte(r) ${studentName},

anbei erhalten Sie Ihre Rechnung ${invoiceNumber} über folgenden Betrag:

Rechnungsbetrag: ${totalAmount} €
Fälligkeitsdatum: ${dueDate}

Bitte überweisen Sie den Betrag unter Angabe der Rechnungsnummer ${invoiceNumber} auf das in der Rechnung angegebene Konto.

Die Rechnung finden Sie im Anhang dieser E-Mail als PDF-Dokument.

Bei Fragen zu dieser Rechnung stehen wir Ihnen gerne zur Verfügung.

Mit freundlichen Grüßen
${branchName}

---
Diese E-Mail wurde automatisch generiert.
      `.trim(),
    },

    reminder: {
      html: `
<!DOCTYPE html>
<html lang="de">
<head>
  <meta charset="UTF-8">
</head>
<body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
  <div style="background-color: #fff3cd; padding: 20px; border-radius: 5px; margin-bottom: 20px; border-left: 4px solid #ffc107;">
    <h1 style="color: #856404; margin: 0;">Zahlungserinnerung</h1>
    <p style="color: #856404; margin: 10px 0 0 0;">Rechnung ${invoiceNumber}</p>
  </div>
  
  <p>Sehr geehrte(r) ${studentName},</p>
  
  <p>wir möchten Sie freundlich daran erinnern, dass die folgende Rechnung noch offen ist:</p>
  
  <div style="background-color: #f8d7da; padding: 15px; border-radius: 5px; margin: 20px 0; border: 1px solid #f5c6cb;">
    <table style="width: 100%; border-collapse: collapse;">
      <tr>
        <td style="padding: 5px 0;">Rechnungsnummer:</td>
        <td style="text-align: right; font-weight: bold;">${invoiceNumber}</td>
      </tr>
      <tr>
        <td style="padding: 5px 0;">Offener Betrag:</td>
        <td style="text-align: right; font-weight: bold; color: #dc3545;">${balanceDue} €</td>
      </tr>
      <tr>
        <td style="padding: 5px 0;">Fälligkeitsdatum:</td>
        <td style="text-align: right;">${dueDate}</td>
      </tr>
    </table>
  </div>
  
  <p>Sollten Sie die Zahlung bereits veranlasst haben, betrachten Sie dieses Schreiben bitte als gegenstandslos.</p>
  
  <p>Andernfalls bitten wir Sie, den offenen Betrag umgehend unter Angabe der Rechnungsnummer zu überweisen.</p>
  
  <p>Mit freundlichen Grüßen<br>${branchName}</p>
</body>
</html>
      `.trim(),
      text: `
Zahlungserinnerung - Rechnung ${invoiceNumber}

Sehr geehrte(r) ${studentName},

wir möchten Sie freundlich daran erinnern, dass die folgende Rechnung noch offen ist:

Rechnungsnummer: ${invoiceNumber}
Offener Betrag: ${balanceDue} €
Fälligkeitsdatum: ${dueDate}

Sollten Sie die Zahlung bereits veranlasst haben, betrachten Sie dieses Schreiben bitte als gegenstandslos.

Andernfalls bitten wir Sie, den offenen Betrag umgehend unter Angabe der Rechnungsnummer zu überweisen.

Mit freundlichen Grüßen
${branchName}
      `.trim(),
    },

    credit_note: {
      html: `
<!DOCTYPE html>
<html lang="de">
<head>
  <meta charset="UTF-8">
</head>
<body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
  <div style="background-color: #d4edda; padding: 20px; border-radius: 5px; margin-bottom: 20px; border-left: 4px solid #28a745;">
    <h1 style="color: #155724; margin: 0;">Gutschrift ${invoiceNumber}</h1>
    <p style="color: #155724; margin: 10px 0 0 0;">${branchName}</p>
  </div>
  
  <p>Sehr geehrte(r) ${studentName},</p>
  
  <p>anbei erhalten Sie Ihre Gutschrift <strong>${invoiceNumber}</strong>.</p>
  
  <div style="background-color: #d4edda; padding: 15px; border-radius: 5px; margin: 20px 0;">
    <table style="width: 100%; border-collapse: collapse;">
      <tr>
        <td style="padding: 5px 0;">Gutschriftsbetrag:</td>
        <td style="text-align: right; font-weight: bold; color: #28a745;">${totalAmount} €</td>
      </tr>
    </table>
  </div>
  
  <p>Die Gutschrift wird automatisch mit Ihrem Guthaben verrechnet.</p>
  
  <p>Mit freundlichen Grüßen<br>${branchName}</p>
</body>
</html>
      `.trim(),
      text: `
Gutschrift ${invoiceNumber}
${branchName}

Sehr geehrte(r) ${studentName},

anbei erhalten Sie Ihre Gutschrift ${invoiceNumber}.

Gutschriftsbetrag: ${totalAmount} €

Die Gutschrift wird automatisch mit Ihrem Guthaben verrechnet.

Mit freundlichen Grüßen
${branchName}
      `.trim(),
    },

    void_notification: {
      html: `
<!DOCTYPE html>
<html lang="de">
<head>
  <meta charset="UTF-8">
</head>
<body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
  <div style="background-color: #6c757d; padding: 20px; border-radius: 5px; margin-bottom: 20px;">
    <h1 style="color: white; margin: 0;">Stornierung</h1>
    <p style="color: #ccc; margin: 10px 0 0 0;">Rechnung ${invoiceNumber}</p>
  </div>
  
  <p>Sehr geehrte(r) ${studentName},</p>
  
  <p>hiermit teilen wir Ihnen mit, dass die Rechnung <strong>${invoiceNumber}</strong> storniert wurde.</p>
  
  <p><strong>Grund der Stornierung:</strong> ${invoice.void_reason || "Auf Kundenwunsch"}</p>
  
  <p>Falls Sie bereits eine Zahlung für diese Rechnung geleistet haben, wird der Betrag Ihrem Konto gutgeschrieben.</p>
  
  <p>Bei Fragen stehen wir Ihnen gerne zur Verfügung.</p>
  
  <p>Mit freundlichen Grüßen<br>${branchName}</p>
</body>
</html>
      `.trim(),
      text: `
Stornierung - Rechnung ${invoiceNumber}

Sehr geehrte(r) ${studentName},

hiermit teilen wir Ihnen mit, dass die Rechnung ${invoiceNumber} storniert wurde.

Grund der Stornierung: ${invoice.void_reason || "Auf Kundenwunsch"}

Falls Sie bereits eine Zahlung für diese Rechnung geleistet haben, wird der Betrag Ihrem Konto gutgeschrieben.

Bei Fragen stehen wir Ihnen gerne zur Verfügung.

Mit freundlichen Grüßen
${branchName}
      `.trim(),
    },
  };

  return templates[templateType] || templates.invoice;
}

export {
  sendInvoiceEmail,
  sendPaymentReminderEmail,
  sendCreditNoteEmail,
  sendVoidNotificationEmail,
  isConfigured,
  type InvoiceEmailOptions,
  type EmailResult,
};
