import expressAsyncHandler from "express-async-handler";
import { Request, Response } from "express";
import { UploadedFile } from "express-fileupload";
import prisma from "../../prismaClient.js";
import { sendEmail as sendEmailViaSMTP } from "../../services/email/smtp-service.js";
import { getEmail } from "../../services/db/email/email-service.js";
import { getEmailAccount, hasAccess } from "../../services/db/email/email-account-service.js";
import { uploadAttachment } from "../../services/db/email/email-attachment-service.js";
import { buildEmailTemplate } from "../../templates/email/base-template.js";
import { getEmailCompanyData } from "../../templates/email/email-service.js";
import {
  getLanguageFromReq,
  createTranslationHelpers,
} from "../../utils/response-translation-helper.js";
import { generateMessageId, extractDomain } from "../../utils/email-helpers.js";
import { BadRequestError, ForbiddenError } from "../../middleware/appError.js";

// =============================================================================
// Types
// =============================================================================

/**
 * Safely parse JSON string, returning the original value if parsing fails.
 * Handles FormData stringified arrays safely without throwing exceptions.
 */
function safeJsonParse<T>(value: string | T, fallbackToArray = true): T | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== "string") {
    return value;
  }
  try {
    return JSON.parse(value) as T;
  } catch {
    // If parsing fails and fallback is enabled, wrap in array only if it looks like an email
    if (fallbackToArray) {
      if (typeof value === "string" && value.includes("@")) {
        return [value] as unknown as T;
      }
      return [] as unknown as T;
    }
    return undefined;
  }
}

interface SendEmailBody {
  email_account_id: string;
  to: string[];
  cc?: string[];
  bcc?: string[];
  subject: string;
  body_html: string;
  body_text?: string;
  use_template?: boolean;
  attachments?: Array<{
    filename: string;
    content_type: string;
    size: number;
    storage_key: string;
  }>;
}

interface ReplyEmailBody {
  body_html: string;
  body_text?: string;
  cc?: string[];
  bcc?: string[];
  reply_all?: boolean;
  attachments?: Array<{
    filename: string;
    content_type: string;
    size: number;
    storage_key: string;
  }>;
}

interface ForwardEmailBody {
  to: string[];
  cc?: string[];
  bcc?: string[];
  body_html?: string;
  body_text?: string;
  include_attachments?: boolean;
  attachments?: Array<{
    filename: string;
    content_type: string;
    size: number;
    storage_key: string;
  }>;
}

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Validate that the authenticated account has access to the email account
 */
async function validateEmailAccountAccess(
  accountId: string,
  emailAccountId: string,
  language: string
): Promise<void> {
  const { tError } = createTranslationHelpers(language);

  const accountHasAccess = await hasAccess(emailAccountId, accountId);
  if (!accountHasAccess) {
    throw new ForbiddenError(tError("email.access_denied"));
  }
}

/**
 * Add "Re: " prefix to subject if not already present
 */
function addReplyPrefix(subject: string): string {
  const trimmedSubject = subject.trim();
  if (trimmedSubject.toLowerCase().startsWith("re:")) {
    return trimmedSubject;
  }
  return `Re: ${trimmedSubject}`;
}

/**
 * Add "Fwd: " prefix to subject if not already present
 */
function addForwardPrefix(subject: string): string {
  const trimmedSubject = subject.trim();
  if (
    trimmedSubject.toLowerCase().startsWith("fwd:") ||
    trimmedSubject.toLowerCase().startsWith("fw:")
  ) {
    return trimmedSubject;
  }
  return `Fwd: ${trimmedSubject}`;
}

/**
 * Build quoted reply content with original email
 */
function buildReplyContent(
  newContent: string,
  originalEmail: {
    from_name?: string | null;
    from_address: string;
    sent_at: Date;
    body_html?: string | null;
  },
  language: string
): string {
  const senderName = originalEmail.from_name || originalEmail.from_address;
  const sentDate = originalEmail.sent_at.toLocaleString(language === "de" ? "de-DE" : "en-US");

  // Build the quoted header
  const quotedHeader =
    language === "de"
      ? `Am ${sentDate} schrieb ${senderName}:`
      : `On ${sentDate}, ${senderName} wrote:`;

  return `
    ${newContent}
    <br/><br/>
    <div style="border-left: 2px solid #ccc; padding-left: 10px; margin-left: 5px; color: #666;">
      <p><em>${quotedHeader}</em></p>
      ${originalEmail.body_html || ""}
    </div>
  `;
}

/**
 * SMTP attachment format
 */
interface SmtpAttachment {
  filename: string;
  content: Buffer;
  contentType?: string;
}

/**
 * Extract uploaded files from express-fileupload and convert to SMTP attachment format
 * Handles both single file and array of files
 */
function extractUploadedAttachments(
  files: Record<string, UploadedFile | UploadedFile[]> | undefined
): SmtpAttachment[] {
  if (!files || !files.attachments) {
    return [];
  }

  const attachmentFiles = files.attachments;
  const fileArray = Array.isArray(attachmentFiles) ? attachmentFiles : [attachmentFiles];

  return fileArray.map(file => ({
    filename: file.name,
    content: file.data,
    contentType: file.mimetype,
  }));
}

/**
 * Build forwarded email content with original email
 */
function buildForwardContent(
  newContent: string | undefined,
  originalEmail: {
    from_name?: string | null;
    from_address: string;
    to_addresses: string[];
    cc_addresses: string[];
    subject: string;
    sent_at: Date;
    body_html?: string | null;
  },
  language: string
): string {
  const sentDate = originalEmail.sent_at.toLocaleString(language === "de" ? "de-DE" : "en-US");
  const senderName = originalEmail.from_name || originalEmail.from_address;

  // Build forwarded message header
  const headerLabels =
    language === "de"
      ? { from: "Von", to: "An", cc: "Cc", date: "Datum", subject: "Betreff" }
      : { from: "From", to: "To", cc: "Cc", date: "Date", subject: "Subject" };

  const forwardedHeader = `
    <div style="border-top: 1px solid #ccc; margin-top: 20px; padding-top: 10px;">
      <p style="margin: 0;"><strong>---------- ${language === "de" ? "Weitergeleitete Nachricht" : "Forwarded message"} ----------</strong></p>
      <p style="margin: 5px 0;"><strong>${headerLabels.from}:</strong> ${senderName} &lt;${originalEmail.from_address}&gt;</p>
      <p style="margin: 5px 0;"><strong>${headerLabels.date}:</strong> ${sentDate}</p>
      <p style="margin: 5px 0;"><strong>${headerLabels.subject}:</strong> ${originalEmail.subject}</p>
      <p style="margin: 5px 0;"><strong>${headerLabels.to}:</strong> ${originalEmail.to_addresses.join(", ")}</p>
      ${originalEmail.cc_addresses.length > 0 ? `<p style="margin: 5px 0;"><strong>${headerLabels.cc}:</strong> ${originalEmail.cc_addresses.join(", ")}</p>` : ""}
    </div>
    <br/>
    ${originalEmail.body_html || ""}
  `;

  return newContent ? `${newContent}<br/><br/>${forwardedHeader}` : forwardedHeader;
}

// =============================================================================
// Controllers
// =============================================================================

/**
 * Send a new email
 * POST /api/v1/email/send
 *
 * Body: {
 *   email_account_id: string,
 *   to: string[],
 *   cc?: string[],
 *   bcc?: string[],
 *   subject: string,
 *   body_html: string,
 *   body_text?: string,
 *   use_template?: boolean,
 *   attachments?: Array<{ filename, content_type, size, storage_key }>
 * }
 */
export const sendEmail = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess, tError } = createTranslationHelpers(language);
  const account = (req as any).account;

  if (!account?.id) {
    throw new BadRequestError(tError("auth.authentication_required"));
  }

  const body = req.body as SendEmailBody;

  // Parse arrays if they were stringified (happens with FormData uploads)
  // Using safeJsonParse to prevent exceptions from malformed JSON
  const to = safeJsonParse<string[]>(body.to);
  const cc = safeJsonParse<string[]>(body.cc);
  const bcc = safeJsonParse<string[]>(body.bcc);

  // Validate required fields
  if (!body.email_account_id) {
    throw new BadRequestError(tError("email.email_account_required"));
  }
  if (!to || to.length === 0) {
    throw new BadRequestError(tError("email.recipients_required"));
  }
  if (!body.subject) {
    throw new BadRequestError(tError("email.subject_required"));
  }
  if (!body.body_html) {
    throw new BadRequestError(tError("email.body_required"));
  }

  // Validate access to email account
  await validateEmailAccountAccess(account.id, body.email_account_id, language);

  // Get email account details
  const emailAccount = await getEmailAccount(body.email_account_id);

  // Prepare the email HTML content
  let finalHtml = body.body_html;

  // Optionally wrap with template
  if (body.use_template) {
    const companyData = await getEmailCompanyData();
    finalHtml = buildEmailTemplate(
      {
        title: body.subject,
        heading: body.subject,
        content: `<tr><td class="text-16 lh-26 a-center pb-25" style="font-size: 16px; line-height: 26px; font-family: 'PT Sans', Arial, sans-serif; color: #6e6e6e; text-align: center; padding-bottom: 25px;">${body.body_html}</td></tr>`,
      },
      companyData
    );
  }

  // Generate message ID
  const domain = extractDomain(emailAccount.email_address);
  const messageId = generateMessageId(domain);
  const now = new Date();

  // Extract uploaded attachments if present (from express-fileupload)
  const uploadedAttachments = extractUploadedAttachments(
    req.files as Record<string, UploadedFile | UploadedFile[]> | undefined
  );

  // Send via SMTP
  await sendEmailViaSMTP({
    emailAccountId: body.email_account_id,
    to: to,
    cc: cc,
    bcc: bcc,
    subject: body.subject,
    html: finalHtml,
    text: body.body_text,
    messageId,
    attachments: uploadedAttachments.length > 0 ? uploadedAttachments : undefined,
  });

  // Save a copy to SENT folder
  const sentEmail = await (prisma as any).email.create({
    data: {
      email_account_id: body.email_account_id,
      message_id: messageId,
      from_address: emailAccount.email_address,
      from_name: emailAccount.name,
      to_addresses: to,
      cc_addresses: cc || [],
      bcc_addresses: bcc || [],
      subject: body.subject,
      body_html: finalHtml,
      body_text: body.body_text,
      folder: "SENT",
      is_read: true,
      sent_at: now,
      received_at: now,
    },
  });

  // Upload and save attachments to S3 and database
  if (uploadedAttachments.length > 0) {
    const files = req.files?.attachments;
    const fileArray = Array.isArray(files) ? files : files ? [files] : [];

    for (const file of fileArray as UploadedFile[]) {
      await uploadAttachment({
        file: {
          name: file.name,
          data: file.data,
          mimetype: file.mimetype,
          size: file.size,
        },
        email_account_id: body.email_account_id,
        email_id: sentEmail.id,
      });
    }
  }

  // Fetch the email with attachments included
  const emailWithAttachments = await (prisma as any).email.findUnique({
    where: { id: sentEmail.id },
    include: {
      attachments: true,
      email_account: {
        select: {
          id: true,
          name: true,
          email_address: true,
        },
      },
    },
  });

  res.status(201).json({
    success: true,
    message: tSuccess("email.email_sent"),
    data: emailWithAttachments,
  });
});

/**
 * Reply to an email
 * POST /api/v1/email/messages/:id/reply
 *
 * Body: {
 *   body_html: string,
 *   body_text?: string,
 *   cc?: string[],
 *   bcc?: string[],
 *   reply_all?: boolean,
 *   attachments?: Array<{ filename, content_type, size, storage_key }>
 * }
 */
export const replyToEmail = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess, tError } = createTranslationHelpers(language);
  const account = (req as any).account;
  const { id } = req.params;

  if (!account?.id) {
    throw new BadRequestError(tError("auth.authentication_required"));
  }

  if (!id) {
    throw new BadRequestError(tError("email.email_id_required"));
  }

  const body = req.body as ReplyEmailBody;

  // Parse arrays if they were stringified (happens with FormData uploads)
  // Using safeJsonParse to prevent exceptions from malformed JSON
  const cc = safeJsonParse<string[]>(body.cc);
  const bcc = safeJsonParse<string[]>(body.bcc);

  // Validate required fields
  if (!body.body_html) {
    throw new BadRequestError(tError("email.body_required"));
  }

  // Get the original email
  const originalEmail = await getEmail(id);

  // Validate access to the email account
  await validateEmailAccountAccess(account.id, originalEmail.email_account_id, language);

  // Get email account details
  const emailAccount = await getEmailAccount(originalEmail.email_account_id);

  // Determine recipients
  const toAddresses = [originalEmail.from_address];

  // If reply_all, include original recipients (excluding self)
  let ccAddresses = cc || [];
  if (body.reply_all) {
    const allOriginalRecipients = [
      ...originalEmail.to_addresses,
      ...originalEmail.cc_addresses,
    ].filter(
      email =>
        email.toLowerCase() !== emailAccount.email_address.toLowerCase() &&
        !toAddresses.map(e => e.toLowerCase()).includes(email.toLowerCase())
    );
    ccAddresses = [...new Set([...ccAddresses, ...allOriginalRecipients])];
  }

  // Build subject with Re: prefix
  const subject = addReplyPrefix(originalEmail.subject);

  // Build reply content with quoted original
  const replyHtml = buildReplyContent(body.body_html, originalEmail, language);

  // Generate message ID
  const domain = extractDomain(emailAccount.email_address);
  const messageId = generateMessageId(domain);
  const now = new Date();

  // Determine thread ID (use original's thread_id or message_id)
  const threadId = originalEmail.thread_id || originalEmail.message_id;

  // Extract uploaded attachments if present (from express-fileupload)
  const uploadedAttachments = extractUploadedAttachments(
    req.files as Record<string, UploadedFile | UploadedFile[]> | undefined
  );

  // Send via SMTP
  await sendEmailViaSMTP({
    emailAccountId: originalEmail.email_account_id,
    to: toAddresses,
    cc: ccAddresses.length > 0 ? ccAddresses : undefined,
    bcc: bcc,
    subject,
    html: replyHtml,
    text: body.body_text,
    messageId,
    inReplyTo: originalEmail.message_id,
    references: threadId,
    attachments: uploadedAttachments.length > 0 ? uploadedAttachments : undefined,
  });

  // Save a copy to SENT folder
  const sentEmail = await (prisma as any).email.create({
    data: {
      email_account_id: originalEmail.email_account_id,
      message_id: messageId,
      from_address: emailAccount.email_address,
      from_name: emailAccount.name,
      to_addresses: toAddresses,
      cc_addresses: ccAddresses,
      bcc_addresses: bcc || [],
      reply_to: originalEmail.from_address,
      subject,
      body_html: replyHtml,
      body_text: body.body_text,
      folder: "SENT",
      is_read: true,
      thread_id: threadId,
      in_reply_to: originalEmail.message_id,
      sent_at: now,
      received_at: now,
    },
  });

  // Upload and save attachments to S3 and database
  if (uploadedAttachments.length > 0) {
    const files = req.files?.attachments;
    const fileArray = Array.isArray(files) ? files : files ? [files] : [];

    for (const file of fileArray as UploadedFile[]) {
      await uploadAttachment({
        file: {
          name: file.name,
          data: file.data,
          mimetype: file.mimetype,
          size: file.size,
        },
        email_account_id: originalEmail.email_account_id,
        email_id: sentEmail.id,
      });
    }
  }

  // Fetch the email with attachments included
  const emailWithAttachments = await (prisma as any).email.findUnique({
    where: { id: sentEmail.id },
    include: {
      attachments: true,
      email_account: {
        select: {
          id: true,
          name: true,
          email_address: true,
        },
      },
    },
  });

  res.status(201).json({
    success: true,
    message: tSuccess("email.reply_sent"),
    data: emailWithAttachments,
  });
});

/**
 * Forward an email
 * POST /api/v1/email/messages/:id/forward
 *
 * Body: {
 *   to: string[],
 *   cc?: string[],
 *   bcc?: string[],
 *   body_html?: string,
 *   body_text?: string,
 *   include_attachments?: boolean,
 *   attachments?: Array<{ filename, content_type, size, storage_key }>
 * }
 */
export const forwardEmail = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess, tError } = createTranslationHelpers(language);
  const account = (req as any).account;
  const { id } = req.params;

  if (!account?.id) {
    throw new BadRequestError(tError("auth.authentication_required"));
  }

  if (!id) {
    throw new BadRequestError(tError("email.email_id_required"));
  }

  const body = req.body as ForwardEmailBody;

  // Parse arrays if they were stringified (happens with FormData uploads)
  // Using safeJsonParse to prevent exceptions from malformed JSON
  const to = safeJsonParse<string[]>(body.to);
  const cc = safeJsonParse<string[]>(body.cc);
  const bcc = safeJsonParse<string[]>(body.bcc);

  // Validate required fields
  if (!to || to.length === 0) {
    throw new BadRequestError(tError("email.recipients_required"));
  }

  // Get the original email with attachments
  const originalEmail = await getEmail(id);

  // Validate access to the email account
  await validateEmailAccountAccess(account.id, originalEmail.email_account_id, language);

  // Get email account details
  const emailAccount = await getEmailAccount(originalEmail.email_account_id);

  // Build subject with Fwd: prefix
  const subject = addForwardPrefix(originalEmail.subject);

  // Build forward content with original email
  const forwardHtml = buildForwardContent(body.body_html, originalEmail, language);

  // Generate message ID
  const domain = extractDomain(emailAccount.email_address);
  const messageId = generateMessageId(domain);
  const now = new Date();

  // Prepare attachments (combine new attachments with original if requested)
  let allAttachments = body.attachments || [];
  if (body.include_attachments && originalEmail.attachments?.length > 0) {
    const originalAttachments = originalEmail.attachments.map((att: any) => ({
      filename: att.filename,
      content_type: att.content_type,
      size: att.size,
      storage_key: att.storage_key,
    }));
    allAttachments = [...allAttachments, ...originalAttachments];
  }

  // Extract uploaded attachments if present (from express-fileupload)
  const uploadedAttachments = extractUploadedAttachments(
    req.files as Record<string, UploadedFile | UploadedFile[]> | undefined
  );

  // Send via SMTP
  await sendEmailViaSMTP({
    emailAccountId: originalEmail.email_account_id,
    to: to,
    cc: cc,
    bcc: bcc,
    subject,
    html: forwardHtml,
    text: body.body_text,
    messageId,
    attachments: uploadedAttachments.length > 0 ? uploadedAttachments : undefined,
  });

  // Save a copy to SENT folder
  const sentEmail = await (prisma as any).email.create({
    data: {
      email_account_id: originalEmail.email_account_id,
      message_id: messageId,
      from_address: emailAccount.email_address,
      from_name: emailAccount.name,
      to_addresses: to,
      cc_addresses: cc || [],
      bcc_addresses: bcc || [],
      subject,
      body_html: forwardHtml,
      body_text: body.body_text,
      folder: "SENT",
      is_read: true,
      sent_at: now,
      received_at: now,
      // Create attachments for forwarded original attachments (already in S3)
      ...(allAttachments.length > 0
        ? {
            attachments: {
              create: allAttachments.map(att => ({
                filename: att.filename,
                content_type: att.content_type,
                size: att.size,
                storage_key: att.storage_key,
              })),
            },
          }
        : {}),
    },
  });

  // Upload and save newly uploaded attachments to S3 and database
  if (uploadedAttachments.length > 0) {
    const files = req.files?.attachments;
    const fileArray = Array.isArray(files) ? files : files ? [files] : [];

    for (const file of fileArray as UploadedFile[]) {
      await uploadAttachment({
        file: {
          name: file.name,
          data: file.data,
          mimetype: file.mimetype,
          size: file.size,
        },
        email_account_id: originalEmail.email_account_id,
        email_id: sentEmail.id,
      });
    }
  }

  // Fetch the email with attachments included
  const emailWithAttachments = await (prisma as any).email.findUnique({
    where: { id: sentEmail.id },
    include: {
      attachments: true,
      email_account: {
        select: {
          id: true,
          name: true,
          email_address: true,
        },
      },
    },
  });

  res.status(201).json({
    success: true,
    message: tSuccess("email.forward_sent"),
    data: emailWithAttachments,
  });
});
