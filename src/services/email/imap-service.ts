/**
 * IMAP Sync Service
 * Handles connecting to email servers and syncing emails via IMAP protocol
 * Uses the imapflow library for IMAP operations
 */

import { ImapFlow, FetchMessageObject, MailboxObject } from "imapflow";
import { simpleParser, ParsedMail, AddressObject } from "mailparser";
import { logger } from "@/utils/logger.js";
import { decryptPassword } from "./email-encryption-service.js";
import prisma from "../../prismaClient.js";
import { NotFoundError } from "@/middleware/appError.js";
import { serviceMessages } from "@/utils/service-translation-helper.js";
import { EmailFolder, Prisma } from "@prisma/client";
import { createLabel, assignLabelsToEmail } from "@/services/db/email/email-label-service.js";
import { isExternalServicesEnabled, getEnvironment } from "@/utils/environment.js";

// =============================================================================
// Types
// =============================================================================

export interface ImapConnectionConfig {
  host: string;
  port: number;
  secure: boolean;
  username: string;
  password: string; // Already decrypted
}

export interface TestConnectionResult {
  success: boolean;
  error?: string;
  serverInfo?: {
    name?: string;
    capabilities?: string[];
  };
}

export interface SyncEmailsOptions {
  folder?: string;
  since?: Date;
  limit?: number;
}

export interface SyncEmailsResult {
  synced: number;
  errors: string[];
  lastUid?: number;
}

export interface EmailMessage {
  uid: number;
  messageId: string;
  from: {
    address: string;
    name?: string;
  };
  to: string[];
  cc?: string[];
  bcc?: string[];
  replyTo?: string;
  subject: string;
  bodyText?: string;
  bodyHtml?: string;
  sentAt: Date;
  receivedAt: Date;
  inReplyTo?: string;
  threadId?: string;
  flags: {
    seen: boolean;
    flagged: boolean;
    answered: boolean;
  };
}

// IMAP folder to EmailFolder enum mapping
const FOLDER_MAPPING: Record<string, EmailFolder> = {
  INBOX: "INBOX",
  Sent: "SENT",
  "Sent Items": "SENT",
  "Sent Mail": "SENT",
  Drafts: "DRAFTS",
  Draft: "DRAFTS",
  Trash: "TRASH",
  Deleted: "TRASH",
  "Deleted Items": "TRASH",
  Spam: "SPAM",
  Junk: "SPAM",
  "Junk E-mail": "SPAM",
  Archive: "ARCHIVE",
  Archives: "ARCHIVE",
  "All Mail": "ARCHIVE",
};

// Standard folders to sync
const STANDARD_FOLDERS = ["INBOX", "Sent", "Drafts", "Trash", "Spam", "Archive"];

// =============================================================================
// Connection Management
// =============================================================================

/**
 * Create an ImapFlow client with the given configuration
 */
function createImapClient(config: ImapConnectionConfig): ImapFlow {
  return new ImapFlow({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: {
      user: config.username,
      pass: config.password,
    },
    logger: false, // Disable verbose logging
    emitLogs: false,
  });
}

/**
 * Get IMAP configuration from an email account ID
 */
async function getImapConfigFromAccountId(emailAccountId: string): Promise<{
  config: ImapConnectionConfig;
  account: Awaited<ReturnType<typeof prisma.emailAccount.findUnique>>;
}> {
  const emailAccount = await prisma.emailAccount.findUnique({
    where: { id: emailAccountId },
  });

  if (!emailAccount) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("EmailAccount"));
  }

  // Decrypt the IMAP password
  const decryptedPassword = decryptPassword(emailAccount.imap_password_encrypted);

  const config: ImapConnectionConfig = {
    host: emailAccount.imap_host,
    port: emailAccount.imap_port,
    secure: emailAccount.imap_secure,
    username: emailAccount.imap_username,
    password: decryptedPassword,
  };

  return { config, account: emailAccount };
}

// =============================================================================
// Connection Testing
// =============================================================================

/**
 * Test IMAP connection with provided credentials
 * Validates that the server is reachable and credentials are correct
 *
 * @param config - IMAP connection configuration (password should be decrypted)
 * @returns Connection test result
 */
export async function testImapConnection(
  config: ImapConnectionConfig
): Promise<TestConnectionResult> {
  logger.info("Testing IMAP connection", {
    host: config.host,
    port: config.port,
    secure: config.secure,
    username: config.username,
    // Password intentionally not logged for security
  });

  // Validate required fields
  if (!config.host || !config.username || !config.password) {
    return {
      success: false,
      error: "Missing required connection parameters",
    };
  }

  // Validate port range
  if (config.port < 1 || config.port > 65535) {
    return {
      success: false,
      error: "Invalid port number",
    };
  }

  const client = createImapClient(config);

  try {
    await client.connect();

    // Extract capability names (Map keys are the capability names)
    const capabilityNames: string[] = [];
    if (client.capabilities) {
      for (const key of client.capabilities.keys()) {
        capabilityNames.push(key);
      }
    }

    const serverInfo = {
      name: client.serverInfo?.name,
      capabilities: capabilityNames,
    };

    await client.logout();

    logger.info("IMAP connection test successful", {
      host: config.host,
      serverName: serverInfo.name,
    });

    return { success: true, serverInfo };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown connection error";
    logger.error("IMAP connection test failed", { host: config.host, error: errorMessage });

    return {
      success: false,
      error: errorMessage,
    };
  }
}

/**
 * Test connection using an existing EmailAccount ID
 * Useful for verifying stored credentials still work
 *
 * @param emailAccountId - The ID of the EmailAccount
 * @returns Connection test result
 */
export async function testImapConnectionByAccountId(
  emailAccountId: string
): Promise<TestConnectionResult> {
  logger.info("Testing email account IMAP connection", { emailAccountId });

  try {
    const { config } = await getImapConfigFromAccountId(emailAccountId);
    return testImapConnection(config);
  } catch (error) {
    if (error instanceof NotFoundError) {
      return { success: false, error: error.message };
    }
    const errorMessage =
      error instanceof Error ? error.message : "Failed to get account configuration";
    return { success: false, error: errorMessage };
  }
}

// =============================================================================
// Email Syncing
// =============================================================================

/**
 * Parse email addresses from AddressObject
 */
function parseAddresses(addressObj: AddressObject | AddressObject[] | undefined): string[] {
  if (!addressObj) {
    return [];
  }

  const addresses = Array.isArray(addressObj) ? addressObj : [addressObj];
  return addresses
    .flatMap(obj => (obj.value || []).map(addr => addr.address || ""))
    .filter(Boolean);
}

/**
 * Get the first email address from AddressObject
 */
function getFirstAddress(addressObj: AddressObject | AddressObject[] | undefined): {
  address: string;
  name?: string;
} | null {
  if (!addressObj) {
    return null;
  }

  const addresses = Array.isArray(addressObj) ? addressObj : [addressObj];
  const firstValue = addresses[0]?.value?.[0];

  if (!firstValue?.address) {
    return null;
  }

  return {
    address: firstValue.address,
    name: firstValue.name || undefined,
  };
}

/**
 * Map IMAP folder path to EmailFolder enum
 */
function mapFolderToEnum(folderPath: string): EmailFolder {
  // Check exact match first
  if (FOLDER_MAPPING[folderPath]) {
    return FOLDER_MAPPING[folderPath];
  }

  // Check case-insensitive match
  const folderLower = folderPath.toLowerCase();
  for (const [key, value] of Object.entries(FOLDER_MAPPING)) {
    if (key.toLowerCase() === folderLower) {
      return value;
    }
  }

  // Check if folder path contains common keywords
  if (folderLower.includes("sent")) {
    return "SENT";
  }
  if (folderLower.includes("draft")) {
    return "DRAFTS";
  }
  if (folderLower.includes("trash") || folderLower.includes("deleted")) {
    return "TRASH";
  }
  if (folderLower.includes("spam") || folderLower.includes("junk")) {
    return "SPAM";
  }
  if (folderLower.includes("archive")) {
    return "ARCHIVE";
  }

  // Default to INBOX for unknown folders
  return "INBOX";
}

/**
 * Sync emails from a specific folder
 *
 * @param emailAccountId - The ID of the EmailAccount
 * @param options - Sync options
 * @returns Sync result with count of synced emails and any errors
 */
export async function syncMailbox(
  emailAccountId: string,
  options: SyncEmailsOptions = {}
): Promise<SyncEmailsResult> {
  const { folder = "INBOX", since, limit = 100 } = options;

  // Environment check: Only sync emails in production and staging
  if (!isExternalServicesEnabled()) {
    logger.info(`[IMAP] Email sync skipped in ${getEnvironment()} environment`, {
      emailAccountId,
      folder,
    });
    return {
      synced: 0,
      errors: [
        `Email sync is disabled in ${getEnvironment()} environment. This feature only runs in production and staging.`,
      ],
    };
  }

  logger.info("Starting mailbox sync", {
    emailAccountId,
    folder,
    since: since?.toISOString(),
    limit,
  });

  const { config, account } = await getImapConfigFromAccountId(emailAccountId);

  if (!account || !account.is_active) {
    logger.warn("Email account is not active, skipping sync", { emailAccountId });
    return { synced: 0, errors: ["Email account is not active"] };
  }

  const client = createImapClient(config);
  const errors: string[] = [];
  let syncedCount = 0;
  let lastUid: number | undefined;

  try {
    await client.connect();

    // Get mailbox lock
    let mailbox: MailboxObject;
    try {
      mailbox = await client.mailboxOpen(folder);
    } catch (openError) {
      // Folder might not exist, try with common alternatives
      const alternatives = getAlternativeFolderNames(folder);
      let opened = false;

      for (const alt of alternatives) {
        try {
          mailbox = await client.mailboxOpen(alt);
          opened = true;
          logger.info(`Opened alternative folder: ${alt} instead of ${folder}`);
          break;
        } catch {
          // Try next alternative
        }
      }

      if (!opened) {
        throw openError;
      }
    }

    // Build search criteria
    const searchCriteria: { since?: Date; uid?: string } = {};
    if (since) {
      searchCriteria.since = since;
    }

    // Get existing message IDs for this account/folder to skip already-synced emails
    // We always fetch from UID 1:* to catch any gaps from previous partial syncs
    const existingEmails = await prisma.email.findMany({
      where: {
        email_account_id: emailAccountId,
        folder: mapFolderToEnum(folder),
      },
      select: { message_id: true },
    });
    const existingMessageIds = new Set(existingEmails.map(e => e.message_id));

    const uidRange = "1:*";

    // Fetch messages
    const messageCount = mailbox!.exists || 0;
    if (messageCount === 0) {
      logger.info("Mailbox is empty", { folder });
      await client.logout();
      return { synced: 0, errors: [] };
    }

    // Fetch message list
    const messages: FetchMessageObject[] = [];
    try {
      // ImapFlow supports keywords but TypeScript types don't include it yet
      const fetchOptions = {
        envelope: true,
        flags: true,
        keywords: true,
        uid: true,
        bodyStructure: true,
        source: true,
      } as any;

      for await (const message of client.fetch(uidRange, fetchOptions)) {
        messages.push(message);
        if (messages.length >= limit) {
          break;
        }
      }
    } catch (fetchError) {
      // Some IMAP servers throw "Command failed" when the UID range has no results
      // This is not a real error — it just means there are no new messages to sync
      const fetchMsg = fetchError instanceof Error ? fetchError.message : String(fetchError);
      if (fetchMsg.includes("Command failed") || fetchMsg.includes("NONEXISTENT")) {
        logger.info("No new messages found in UID range", { folder, uidRange });
      } else {
        // Re-throw unexpected fetch errors
        throw fetchError;
      }
    }

    // Process each message, skipping already-synced ones
    for (const message of messages) {
      try {
        // Skip messages we already have (check envelope messageId for fast dedup)
        const envelopeMessageId = message.envelope?.messageId;
        if (envelopeMessageId && existingMessageIds.has(envelopeMessageId)) {
          lastUid = message.uid;
          continue;
        }

        await processAndSaveEmail(emailAccountId, message, folder);
        syncedCount++;
        lastUid = message.uid;
      } catch (error) {
        const errorMsg = `Failed to save message UID ${message.uid}: ${error instanceof Error ? error.message : "Unknown error"}`;
        errors.push(errorMsg);
        logger.error(errorMsg);
      }
    }

    await client.logout();

    // Update last sync timestamp
    await prisma.emailAccount.update({
      where: { id: emailAccountId },
      data: { last_sync_at: new Date() },
    });

    logger.info("Mailbox sync completed", {
      emailAccountId,
      folder,
      synced: syncedCount,
      errors: errors.length,
    });

    return { synced: syncedCount, errors, lastUid };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown sync error";

    // "Command failed" from IMAP typically means an empty UID range — not a real error
    if (errorMessage.includes("Command failed") || errorMessage.includes("NONEXISTENT")) {
      logger.info("No new messages found during sync (caught at top level)", {
        emailAccountId,
        folder,
        error: errorMessage,
      });
    } else {
      logger.error("Mailbox sync failed", { emailAccountId, folder, error: errorMessage });
      errors.push(errorMessage);
    }

    try {
      await client.logout();
    } catch {
      // Ignore logout errors
    }

    return { synced: syncedCount, errors, lastUid };
  }
}

/**
 * Get alternative folder names for common folders
 */
function getAlternativeFolderNames(folder: string): string[] {
  const alternatives: Record<string, string[]> = {
    INBOX: ["Inbox", "inbox"],
    Sent: ["Sent Items", "Sent Mail", "SENT", "[Gmail]/Sent Mail"],
    Drafts: ["Draft", "DRAFTS", "[Gmail]/Drafts"],
    Trash: ["Deleted Items", "Deleted", "TRASH", "[Gmail]/Trash", "[Gmail]/Bin"],
    Spam: ["Junk", "Junk E-mail", "SPAM", "[Gmail]/Spam"],
    Archive: ["Archives", "All Mail", "[Gmail]/All Mail"],
  };

  return alternatives[folder] || [];
}

/**
 * Sync IMAP keywords to email labels
 * Extracts custom IMAP keywords (prefixed with $) and creates/assigns corresponding labels
 *
 * @param emailAccountId - The email account ID
 * @param emailId - The email ID to assign labels to
 * @param keywords - Set of IMAP keywords from the message
 */
async function syncKeywordsToLabels(
  emailAccountId: string,
  emailId: string,
  keywords: Set<string> | undefined
): Promise<void> {
  if (!keywords || keywords.size === 0) {
    return;
  }

  // Extract custom keywords (those starting with $)
  // Standard IMAP flags like \Seen, \Flagged are already handled separately
  const customKeywords = Array.from(keywords)
    .filter(k => k.startsWith("$"))
    .map(k => k.substring(1)); // Remove $ prefix

  if (customKeywords.length === 0) {
    return;
  }

  logger.debug("Processing IMAP keywords", {
    emailId,
    keywords: customKeywords,
  });

  // Find or create labels for each keyword
  const labelIds: string[] = [];

  for (const keywordName of customKeywords) {
    try {
      // Check if label already exists for this email account
      const existingLabel = await (prisma as any).emailLabel.findFirst({
        where: {
          email_account_id: emailAccountId,
          name: { equals: keywordName, mode: "insensitive" },
          deleted_at: null,
        },
      });

      if (existingLabel) {
        labelIds.push(existingLabel.id);
      } else {
        // Create new label with a default color
        // Using a hash-based color generation for consistency
        const colorHash = keywordName.split("").reduce((acc, char) => acc + char.charCodeAt(0), 0);
        const hue = colorHash % 360;
        const color = `#${Math.floor((hue / 360) * 16777215)
          .toString(16)
          .padStart(6, "0")
          .toUpperCase()}`;

        const newLabel = await createLabel({
          email_account_id: emailAccountId,
          name: keywordName,
          color: color,
        });

        labelIds.push(newLabel.id);
        logger.debug("Created new label from IMAP keyword", {
          labelName: keywordName,
          labelId: newLabel.id,
        });
      }
    } catch (error) {
      // Log but don't fail - label sync is not critical
      logger.warn("Failed to create/find label for keyword", {
        keyword: keywordName,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  // Assign labels to email
  if (labelIds.length > 0) {
    try {
      await assignLabelsToEmail(emailId, labelIds);
      logger.debug("Assigned labels from IMAP keywords", {
        emailId,
        labelCount: labelIds.length,
      });
    } catch (error) {
      logger.warn("Failed to assign labels to email", {
        emailId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}

/**
 * Process a fetched message and save it to the database
 */
async function processAndSaveEmail(
  emailAccountId: string,
  message: FetchMessageObject,
  folder: string
): Promise<void> {
  // Parse the email source
  const parsed: ParsedMail = await simpleParser(message.source);

  // Extract envelope data
  const envelope = message.envelope;
  if (!envelope) {
    throw new Error("Message has no envelope");
  }

  const messageId = parsed.messageId || envelope.messageId || `${message.uid}@local`;
  const fromAddr = getFirstAddress(parsed.from);

  if (!fromAddr) {
    throw new Error("Message has no from address");
  }

  // Check if email already exists
  const existing = await prisma.email.findFirst({
    where: {
      email_account_id: emailAccountId,
      message_id: messageId,
    },
  });

  if (existing) {
    // Update flags if changed
    const flags = message.flags || new Set();
    await prisma.email.update({
      where: { id: existing.id },
      data: {
        is_read: flags.has("\\Seen"),
        is_starred: flags.has("\\Flagged"),
        is_flagged: flags.has("\\Flagged"),
      },
    });

    // Sync IMAP keywords to labels
    await syncKeywordsToLabels(emailAccountId, existing.id, (message as any).keywords);

    return;
  }

  // Prepare email data
  const flags = message.flags || new Set();
  const emailData: Prisma.EmailCreateInput = {
    email_account: { connect: { id: emailAccountId } },
    message_id: messageId,
    from_address: fromAddr.address,
    from_name: fromAddr.name,
    to_addresses: parseAddresses(parsed.to),
    cc_addresses: parseAddresses(parsed.cc),
    bcc_addresses: parseAddresses(parsed.bcc),
    reply_to: getFirstAddress(parsed.replyTo)?.address,
    subject: parsed.subject || "(No Subject)",
    body_text: parsed.text || undefined,
    body_html: parsed.html || undefined,
    folder: mapFolderToEnum(folder),
    is_read: flags.has("\\Seen"),
    is_starred: flags.has("\\Flagged"),
    is_flagged: flags.has("\\Flagged"),
    thread_id: parsed.references?.[0] || undefined,
    in_reply_to: parsed.inReplyTo || undefined,
    sent_at: parsed.date || new Date(),
    received_at: new Date(),
    imap_uid: message.uid,
  };

  // Create the email record
  const email = await prisma.email.create({ data: emailData });

  // Process attachments - store metadata only (content fetched on-demand)
  if (parsed.attachments && parsed.attachments.length > 0) {
    const attachmentData = parsed.attachments.map((att, index) => ({
      email_id: email.id,
      filename: att.filename || `attachment_${index}`,
      content_type: att.contentType || "application/octet-stream",
      size: att.size || 0,
      // Use part ID if available, otherwise use index-based identifier
      imap_part_id: String(index + 1),
      content_id: att.cid || null,
      is_inline: att.contentDisposition === "inline",
    }));

    await prisma.emailAttachment.createMany({ data: attachmentData });

    logger.debug("Saved attachment metadata", {
      emailId: email.id,
      count: attachmentData.length,
    });
  }

  // Sync IMAP keywords to labels
  await syncKeywordsToLabels(emailAccountId, email.id, (message as any).keywords);
}

/**
 * Sync all standard folders for an email account
 *
 * @param emailAccountId - The ID of the EmailAccount
 * @returns Combined sync results for all folders
 */
export async function syncAllFolders(emailAccountId: string): Promise<{
  totalSynced: number;
  folderResults: Record<string, SyncEmailsResult>;
}> {
  // Environment check: Only sync emails in production and staging
  if (!isExternalServicesEnabled()) {
    logger.info(`[IMAP] Full email sync skipped in ${getEnvironment()} environment`, {
      emailAccountId,
    });
    return {
      totalSynced: 0,
      folderResults: {},
    };
  }

  logger.info("Starting full email sync", { emailAccountId });

  const folderResults: Record<string, SyncEmailsResult> = {};
  let totalSynced = 0;

  // Get available folders from the server
  const folders = await getMailboxFolders(emailAccountId);

  for (const folder of folders) {
    try {
      const result = await syncMailbox(emailAccountId, { folder });
      folderResults[folder] = result;
      totalSynced += result.synced;
    } catch (error) {
      logger.error(`Failed to sync folder: ${folder}`, error instanceof Error ? error : { error });
      folderResults[folder] = {
        synced: 0,
        errors: [error instanceof Error ? error.message : "Unknown error"],
      };
    }
  }

  logger.info("Full email sync completed", { emailAccountId, totalSynced });
  return { totalSynced, folderResults };
}

/**
 * Get emails received since a specific date
 *
 * @param emailAccountId - The ID of the EmailAccount
 * @param since - Date to fetch emails from
 * @returns Sync result
 */
export async function getNewEmails(emailAccountId: string, since: Date): Promise<SyncEmailsResult> {
  logger.info("Fetching new emails", { emailAccountId, since: since.toISOString() });

  return syncMailbox(emailAccountId, { folder: "INBOX", since });
}

// =============================================================================
// Folder Operations
// =============================================================================

/**
 * Get list of mailbox folders for an email account
 *
 * @param emailAccountId - The ID of the EmailAccount
 * @returns Array of folder names
 */
export async function getMailboxFolders(emailAccountId: string): Promise<string[]> {
  logger.info("Fetching mailbox folders", { emailAccountId });

  try {
    const { config, account } = await getImapConfigFromAccountId(emailAccountId);

    if (!account || !account.is_active) {
      logger.warn("Email account is not active", { emailAccountId });
      return STANDARD_FOLDERS;
    }

    const client = createImapClient(config);

    try {
      await client.connect();

      const folders: string[] = [];

      // client.list() returns a promise that resolves to an array
      const folderList = await client.list();

      // Filter to only include relevant folders
      for (const folder of folderList) {
        // Skip folders that can't be selected
        if (folder.flags?.has("\\Noselect")) {
          continue;
        }

        folders.push(folder.path);
      }

      await client.logout();

      // If we found folders, return them; otherwise return standard folders
      return folders.length > 0 ? folders : STANDARD_FOLDERS;
    } catch (error) {
      logger.error("Failed to list mailbox folders", error instanceof Error ? error : { error });
      try {
        await client.logout();
      } catch {
        // Ignore
      }
      return STANDARD_FOLDERS;
    }
  } catch (error) {
    logger.error(
      "Failed to get IMAP config for folder listing",
      error instanceof Error ? error : { error }
    );
    return STANDARD_FOLDERS;
  }
}

// =============================================================================
// Email Flag Operations
// =============================================================================

/**
 * Mark an email as read/unread on the IMAP server
 *
 * @param emailAccountId - The ID of the EmailAccount
 * @param uid - The IMAP UID of the email
 * @param isRead - Whether to mark as read (true) or unread (false)
 */
export async function markEmailRead(
  emailAccountId: string,
  uid: number,
  isRead: boolean
): Promise<{ success: boolean; error?: string }> {
  logger.info("Marking email read status", { emailAccountId, uid, isRead });

  try {
    const { config } = await getImapConfigFromAccountId(emailAccountId);
    const client = createImapClient(config);

    try {
      await client.connect();

      // Get the email to find its folder
      const email = await prisma.email.findFirst({
        where: {
          email_account_id: emailAccountId,
          imap_uid: uid,
        },
        select: { folder: true },
      });

      if (!email) {
        return { success: false, error: "Email not found in database" };
      }

      // Map EmailFolder enum back to IMAP folder name
      const imapFolder = email.folder === "INBOX" ? "INBOX" : email.folder;
      await client.mailboxOpen(imapFolder);

      if (isRead) {
        await client.messageFlagsAdd({ uid }, ["\\Seen"]);
      } else {
        await client.messageFlagsRemove({ uid }, ["\\Seen"]);
      }

      await client.logout();

      // Update database
      await prisma.email.updateMany({
        where: {
          email_account_id: emailAccountId,
          imap_uid: uid,
        },
        data: { is_read: isRead },
      });

      return { success: true };
    } catch (error) {
      try {
        await client.logout();
      } catch {
        // Ignore
      }
      throw error;
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    logger.error("Failed to mark email read status", { emailAccountId, uid, error: errorMessage });

    // Still update the database even if IMAP fails
    await prisma.email.updateMany({
      where: {
        email_account_id: emailAccountId,
        imap_uid: uid,
      },
      data: { is_read: isRead },
    });

    return { success: false, error: errorMessage };
  }
}

/**
 * Move an email to a different folder on the IMAP server
 *
 * @param emailAccountId - The ID of the EmailAccount
 * @param uid - The IMAP UID of the email
 * @param targetFolder - The folder to move the email to
 */
export async function moveEmail(
  emailAccountId: string,
  uid: number,
  targetFolder: string
): Promise<{ success: boolean; newUid?: number; error?: string }> {
  logger.info("Moving email to folder", { emailAccountId, uid, targetFolder });

  try {
    const { config } = await getImapConfigFromAccountId(emailAccountId);
    const client = createImapClient(config);

    try {
      await client.connect();

      // Get the email to find its current folder
      const email = await prisma.email.findFirst({
        where: {
          email_account_id: emailAccountId,
          imap_uid: uid,
        },
        select: { id: true, folder: true },
      });

      if (!email) {
        return { success: false, error: "Email not found in database" };
      }

      // Open the source folder
      const sourceFolder = email.folder === "INBOX" ? "INBOX" : email.folder;
      await client.mailboxOpen(sourceFolder);

      // Move the message
      const result = await client.messageMove({ uid }, targetFolder);

      await client.logout();

      // Update database with new folder
      const newFolder = mapFolderToEnum(targetFolder);

      // Handle result type - can be false or CopyResponseObject
      let newUid: number | undefined;
      if (result && typeof result !== "boolean" && result.uidMap) {
        newUid = result.uidMap.get(uid);
      }

      await prisma.email.update({
        where: { id: email.id },
        data: {
          folder: newFolder,
          imap_uid: newUid,
        },
      });

      return { success: true, newUid };
    } catch (error) {
      try {
        await client.logout();
      } catch {
        // Ignore
      }
      throw error;
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    logger.error("Failed to move email", {
      emailAccountId,
      uid,
      targetFolder,
      error: errorMessage,
    });
    return { success: false, error: errorMessage };
  }
}

/**
 * Delete an email from the IMAP server
 *
 * @param emailAccountId - The ID of the EmailAccount
 * @param uid - The IMAP UID of the email
 * @param permanent - If true, permanently delete; if false, move to Trash
 */
export async function deleteEmail(
  emailAccountId: string,
  uid: number,
  permanent: boolean = false
): Promise<{ success: boolean; error?: string }> {
  logger.info("Deleting email", { emailAccountId, uid, permanent });

  try {
    const { config } = await getImapConfigFromAccountId(emailAccountId);
    const client = createImapClient(config);

    try {
      await client.connect();

      // Get the email to find its folder
      const email = await prisma.email.findFirst({
        where: {
          email_account_id: emailAccountId,
          imap_uid: uid,
        },
        select: { id: true, folder: true },
      });

      if (!email) {
        return { success: false, error: "Email not found in database" };
      }

      const sourceFolder = email.folder === "INBOX" ? "INBOX" : email.folder;
      await client.mailboxOpen(sourceFolder);

      if (permanent) {
        // Mark as deleted and expunge
        await client.messageFlagsAdd({ uid }, ["\\Deleted"]);
        await client.messageDelete({ uid });
      } else {
        // Move to Trash
        await client.messageMove({ uid }, "Trash");
      }

      await client.logout();

      // Update database
      if (permanent) {
        await prisma.email.update({
          where: { id: email.id },
          data: { deleted_at: new Date() },
        });
      } else {
        await prisma.email.update({
          where: { id: email.id },
          data: { folder: "TRASH" },
        });
      }

      return { success: true };
    } catch (error) {
      try {
        await client.logout();
      } catch {
        // Ignore
      }
      throw error;
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    logger.error("Failed to delete email", { emailAccountId, uid, permanent, error: errorMessage });
    return { success: false, error: errorMessage };
  }
}

// =============================================================================
// Attachment Fetching (On-Demand from IMAP)
// =============================================================================

export interface FetchAttachmentResult {
  success: boolean;
  content?: Buffer;
  contentType?: string;
  filename?: string;
  error?: string;
}

/**
 * Fetch attachment content from IMAP server on-demand
 * This implements the "Apple Mail" approach where attachments stay on the server
 * and are fetched only when needed
 *
 * @param attachmentId - The ID of the EmailAttachment record
 * @returns Attachment content and metadata
 */
export async function fetchAttachmentFromImap(
  attachmentId: string
): Promise<FetchAttachmentResult> {
  logger.info("Fetching attachment from IMAP", { attachmentId });

  // Get attachment with its parent email
  const attachment = await prisma.emailAttachment.findUnique({
    where: { id: attachmentId },
    include: {
      email: {
        include: {
          email_account: true,
        },
      },
    },
  });

  if (!attachment) {
    logger.warn("Attachment not found in database", { attachmentId });
    return { success: false, error: "Attachment not found" };
  }

  if (!attachment.email.imap_uid) {
    logger.warn("Email has no IMAP UID", {
      attachmentId,
      emailId: attachment.email.id,
    });
    return { success: false, error: "Email has no IMAP UID - cannot fetch from server" };
  }

  const emailAccount = attachment.email.email_account;
  if (!emailAccount || !emailAccount.is_active) {
    logger.warn("Email account is not active", {
      attachmentId,
      emailAccountId: emailAccount?.id,
      isActive: emailAccount?.is_active,
    });
    return { success: false, error: "Email account is not active" };
  }

  // Log attachment and email details for debugging
  logger.debug("Fetching attachment details", {
    attachmentId,
    filename: attachment.filename,
    imapPartId: attachment.imap_part_id,
    emailId: attachment.email.id,
    imapUid: attachment.email.imap_uid,
    folder: attachment.email.folder,
    emailAccountId: emailAccount.id,
    imapHost: emailAccount.imap_host,
  });

  try {
    // Get IMAP config
    const decryptedPassword = decryptPassword(emailAccount.imap_password_encrypted);
    const config: ImapConnectionConfig = {
      host: emailAccount.imap_host,
      port: emailAccount.imap_port,
      secure: emailAccount.imap_secure,
      username: emailAccount.imap_username,
      password: decryptedPassword,
    };

    const client = createImapClient(config);

    try {
      // Step 1: Connect to IMAP server
      logger.debug("Connecting to IMAP server", {
        host: config.host,
        port: config.port,
        secure: config.secure,
        username: config.username,
      });

      await client.connect();
      logger.debug("IMAP connection established successfully");

      // Step 2: Open mailbox folder (try primary name, then alternatives)
      const imapFolder = mapEnumToFolder(attachment.email.folder);
      logger.debug("Opening mailbox folder", { folder: imapFolder });

      let openedFolder = imapFolder;
      try {
        await client.mailboxOpen(imapFolder);
      } catch (folderError) {
        // Try alternative folder names
        const alternatives = getAlternativeFolderNames(imapFolder);
        let opened = false;

        for (const alt of alternatives) {
          try {
            await client.mailboxOpen(alt);
            openedFolder = alt;
            opened = true;
            logger.debug("Opened alternative folder", { original: imapFolder, alternative: alt });
            break;
          } catch {
            // Try next alternative
          }
        }

        if (!opened) {
          throw folderError;
        }
      }
      logger.debug("Mailbox opened successfully", { folder: openedFolder });

      // Step 3: Fetch the email source by UID
      const uid = attachment.email.imap_uid;
      logger.debug("Fetching email by UID", { uid, folder: openedFolder });

      // ImapFlow fetchOne expects a number when using uid: true option
      let fetchResult;
      try {
        fetchResult = await client.fetchOne(uid, { source: true, uid: true });
      } catch (fetchError) {
        const fetchMsg = fetchError instanceof Error ? fetchError.message : String(fetchError);
        // "Command failed" typically means the UID doesn't exist
        if (fetchMsg.includes("Command failed") || fetchMsg.includes("NONEXISTENT")) {
          logger.warn("Email UID not found on IMAP server (may have been deleted)", {
            uid,
            folder: openedFolder,
            error: fetchMsg,
          });
          await client.logout();
          return {
            success: false,
            error: "Email not found on server - it may have been deleted",
          };
        }
        throw fetchError;
      }

      if (!fetchResult) {
        logger.warn("Email not found on IMAP server", { uid, folder: openedFolder });
        await client.logout();
        return { success: false, error: "Could not fetch email from server" };
      }

      if (!fetchResult.source) {
        logger.warn("Email source is empty", { uid, folder: openedFolder });
        await client.logout();
        return { success: false, error: "Could not fetch email source from server" };
      }

      logger.debug("Email fetched successfully, parsing attachments", {
        uid,
        sourceSize: fetchResult.source.length,
      });

      // Step 4: Parse the email to extract attachments
      const parsed = await simpleParser(fetchResult.source);

      if (!parsed.attachments || parsed.attachments.length === 0) {
        logger.warn("Email has no attachments after parsing", {
          uid,
          folder: openedFolder,
          hasText: !!parsed.text,
          hasHtml: !!parsed.html,
        });
        await client.logout();
        return { success: false, error: "Email has no attachments on server" };
      }

      logger.debug("Email parsed, searching for attachment", {
        totalAttachments: parsed.attachments.length,
        targetPartId: attachment.imap_part_id,
        targetFilename: attachment.filename,
      });

      // Step 5: Find the matching attachment by index (imap_part_id stores the 1-based index)
      const partIndex = parseInt(attachment.imap_part_id || "1", 10) - 1;
      const matchedAttachment = parsed.attachments[partIndex];

      if (!matchedAttachment) {
        // Fallback: try to match by filename and size
        logger.debug("Primary match failed, trying fallback matching", {
          partIndex,
          availableAttachments: parsed.attachments.map(a => ({
            filename: a.filename,
            size: a.size,
            contentType: a.contentType,
          })),
        });

        const fallbackMatch = parsed.attachments.find(
          att => att.filename === attachment.filename && att.size === attachment.size
        );

        if (fallbackMatch) {
          logger.debug("Fallback match found", { filename: fallbackMatch.filename });
          await client.logout();
          return {
            success: true,
            content: fallbackMatch.content,
            contentType: fallbackMatch.contentType || attachment.content_type,
            filename: fallbackMatch.filename || attachment.filename,
          };
        }

        logger.warn("Attachment not found in parsed email", {
          targetFilename: attachment.filename,
          targetSize: attachment.size,
          partIndex,
        });
        await client.logout();
        return { success: false, error: "Attachment not found in email" };
      }

      logger.debug("Attachment matched successfully", {
        filename: matchedAttachment.filename,
        size: matchedAttachment.size,
        contentType: matchedAttachment.contentType,
      });

      await client.logout();

      return {
        success: true,
        content: matchedAttachment.content,
        contentType: matchedAttachment.contentType || attachment.content_type,
        filename: matchedAttachment.filename || attachment.filename,
      };
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      const errorStack = error instanceof Error ? error.stack : undefined;

      // Provide detailed error context based on error type
      logger.error("IMAP operation failed during attachment fetch", {
        attachmentId,
        emailId: attachment.email.id,
        imapUid: attachment.email.imap_uid,
        folder: attachment.email.folder,
        imapHost: emailAccount.imap_host,
        error: errorMsg,
        stack: errorStack,
      });

      try {
        await client.logout();
      } catch {
        // Ignore logout errors
      }
      throw error;
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    const errorStack = error instanceof Error ? error.stack : undefined;

    // Categorize the error for better debugging
    let errorCategory = "unknown";
    if (errorMessage.includes("Command failed")) {
      errorCategory = "imap_command_failed";
    } else if (
      errorMessage.includes("ECONNREFUSED") ||
      errorMessage.includes("ETIMEDOUT") ||
      errorMessage.includes("ENOTFOUND")
    ) {
      errorCategory = "connection_error";
    } else if (
      errorMessage.includes("authentication") ||
      errorMessage.includes("AUTH") ||
      errorMessage.includes("LOGIN")
    ) {
      errorCategory = "auth_error";
    } else if (errorMessage.includes("decrypt")) {
      errorCategory = "decryption_error";
    }

    logger.error("Failed to fetch attachment from IMAP", {
      attachmentId,
      emailId: attachment.email.id,
      error: errorMessage,
      errorCategory,
      stack: errorStack,
      imapConfig: {
        host: emailAccount.imap_host,
        port: emailAccount.imap_port,
        secure: emailAccount.imap_secure,
        username: emailAccount.imap_username,
      },
    });

    return { success: false, error: errorMessage };
  }
}

/**
 * Map EmailFolder enum to IMAP folder name
 */
function mapEnumToFolder(folder: EmailFolder): string {
  const mapping: Record<EmailFolder, string> = {
    INBOX: "INBOX",
    SENT: "Sent",
    DRAFTS: "Drafts",
    TRASH: "Trash",
    SPAM: "Spam",
    ARCHIVE: "Archive",
  };
  return mapping[folder] || "INBOX";
}

// =============================================================================
// Legacy Exports (for backward compatibility)
// =============================================================================

/**
 * Sync emails from an email account (legacy function name)
 */
export async function syncEmails(
  emailAccountId: string,
  options: SyncEmailsOptions = {}
): Promise<SyncEmailsResult> {
  return syncMailbox(emailAccountId, options);
}

/**
 * Full sync of all standard folders (legacy function name)
 */
export async function fullSync(
  emailAccountId: string,
  options: Omit<SyncEmailsOptions, "folder"> = {}
): Promise<{
  totalSynced: number;
  folderResults: Record<string, SyncEmailsResult>;
}> {
  // Apply options to each folder sync
  const folderResults: Record<string, SyncEmailsResult> = {};
  let totalSynced = 0;

  const folders = await getMailboxFolders(emailAccountId);

  for (const folder of folders) {
    try {
      const result = await syncMailbox(emailAccountId, { ...options, folder });
      folderResults[folder] = result;
      totalSynced += result.synced;
    } catch (error) {
      logger.error(`Failed to sync folder: ${folder}`, error instanceof Error ? error : { error });
      folderResults[folder] = {
        synced: 0,
        errors: [error instanceof Error ? error.message : "Unknown error"],
      };
    }
  }

  return { totalSynced, folderResults };
}

/**
 * Test email account connection (legacy function name)
 */
export async function testEmailAccountConnection(
  emailAccountId: string
): Promise<TestConnectionResult> {
  return testImapConnectionByAccountId(emailAccountId);
}

/**
 * Sync a specific folder (legacy function name)
 */
export async function syncFolder(
  emailAccountId: string,
  folderName: string,
  options: Omit<SyncEmailsOptions, "folder"> = {}
): Promise<SyncEmailsResult> {
  return syncMailbox(emailAccountId, { ...options, folder: folderName });
}

// =============================================================================
// IMAP Keyword Management (Two-Way Sync)
// =============================================================================

/**
 * Add IMAP keywords to an email on the server
 * Used when labels are assigned to an email
 *
 * @param emailId - The email ID in the database
 * @param labelNames - Array of label names to add as keywords (e.g., ['Work', 'Important'])
 * @returns Success status and any errors
 */
export async function addImapKeywords(
  emailId: string,
  labelNames: string[]
): Promise<{ success: boolean; error?: string }> {
  if (!labelNames || labelNames.length === 0) {
    return { success: true };
  }

  try {
    // Get email details
    const email = await (prisma as any).email.findUnique({
      where: { id: emailId },
      select: {
        imap_uid: true,
        folder: true,
        email_account_id: true,
        email_account: {
          select: {
            id: true,
            imap_host: true,
            imap_port: true,
            imap_secure: true,
            email_address: true,
            imap_password_encrypted: true,
          },
        },
      },
    });

    if (!email || !email.imap_uid) {
      // Email might be locally created (sent email) - skip IMAP sync
      logger.debug("Email has no IMAP UID, skipping keyword sync", { emailId });
      return { success: true };
    }

    // Decrypt password and connect to IMAP
    const decryptedPassword = decryptPassword(email.email_account.imap_password_encrypted);
    const client = new ImapFlow({
      host: email.email_account.imap_host,
      port: email.email_account.imap_port,
      secure: email.email_account.imap_secure,
      auth: {
        user: email.email_account.email_address,
        pass: decryptedPassword,
      },
      logger: false,
    });

    await client.connect();

    try {
      // Open the mailbox where the email is located
      let openedFolder = email.folder;
      try {
        await client.mailboxOpen(email.folder);
      } catch (folderError) {
        const alternatives = getAlternativeFolderNames(email.folder);
        let opened = false;
        for (const alt of alternatives) {
          try {
            await client.mailboxOpen(alt);
            openedFolder = alt;
            opened = true;
            break;
          } catch {
            /* Try next */
          }
        }
        if (!opened) {
          throw folderError;
        }
      }

      // Convert label names to IMAP keywords (prefix with $)
      const keywords = labelNames.map(name => `$${name}`);

      // Add keywords to the message
      await client.messageFlagsAdd(email.imap_uid, keywords, { uid: true });

      logger.debug("Added IMAP keywords to email", {
        emailId,
        uid: email.imap_uid,
        folder: openedFolder,
        keywords,
      });

      await client.logout();
      return { success: true };
    } catch (error) {
      await client.logout();
      throw error;
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.warn("Failed to add IMAP keywords", {
      emailId,
      labelNames,
      error: errorMessage,
    });
    // Don't fail the whole operation - IMAP sync is best-effort
    return { success: false, error: errorMessage };
  }
}

/**
 * Remove IMAP keywords from an email on the server
 * Used when labels are removed from an email
 *
 * @param emailId - The email ID in the database
 * @param labelNames - Array of label names to remove as keywords
 * @returns Success status and any errors
 */
export async function removeImapKeywords(
  emailId: string,
  labelNames: string[]
): Promise<{ success: boolean; error?: string }> {
  if (!labelNames || labelNames.length === 0) {
    return { success: true };
  }

  try {
    // Get email details
    const email = await (prisma as any).email.findUnique({
      where: { id: emailId },
      select: {
        imap_uid: true,
        folder: true,
        email_account_id: true,
        email_account: {
          select: {
            id: true,
            imap_host: true,
            imap_port: true,
            imap_secure: true,
            email_address: true,
            imap_password_encrypted: true,
          },
        },
      },
    });

    if (!email || !email.imap_uid) {
      logger.debug("Email has no IMAP UID, skipping keyword sync", { emailId });
      return { success: true };
    }

    // Decrypt password and connect to IMAP
    const decryptedPassword = decryptPassword(email.email_account.imap_password_encrypted);
    const client = new ImapFlow({
      host: email.email_account.imap_host,
      port: email.email_account.imap_port,
      secure: email.email_account.imap_secure,
      auth: {
        user: email.email_account.email_address,
        pass: decryptedPassword,
      },
      logger: false,
    });

    await client.connect();

    try {
      // Open the mailbox where the email is located
      let openedFolder = email.folder;
      try {
        await client.mailboxOpen(email.folder);
      } catch (folderError) {
        const alternatives = getAlternativeFolderNames(email.folder);
        let opened = false;
        for (const alt of alternatives) {
          try {
            await client.mailboxOpen(alt);
            openedFolder = alt;
            opened = true;
            break;
          } catch {
            /* Try next */
          }
        }
        if (!opened) {
          throw folderError;
        }
      }

      // Convert label names to IMAP keywords (prefix with $)
      const keywords = labelNames.map(name => `$${name}`);

      // Remove keywords from the message
      await client.messageFlagsRemove(email.imap_uid, keywords, { uid: true });

      logger.debug("Removed IMAP keywords from email", {
        emailId,
        uid: email.imap_uid,
        folder: openedFolder,
        keywords,
      });

      await client.logout();
      return { success: true };
    } catch (error) {
      await client.logout();
      throw error;
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.warn("Failed to remove IMAP keywords", {
      emailId,
      labelNames,
      error: errorMessage,
    });
    return { success: false, error: errorMessage };
  }
}

/**
 * Update IMAP keywords for an email (replaces all keywords)
 * Used when label rename occurs
 *
 * @param emailId - The email ID in the database
 * @param oldLabelName - The old label name to replace
 * @param newLabelName - The new label name
 * @returns Success status and any errors
 */
export async function updateImapKeyword(
  emailId: string,
  oldLabelName: string,
  newLabelName: string
): Promise<{ success: boolean; error?: string }> {
  try {
    // Remove old keyword and add new one
    await removeImapKeywords(emailId, [oldLabelName]);
    await addImapKeywords(emailId, [newLabelName]);

    return { success: true };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.warn("Failed to update IMAP keyword", {
      emailId,
      oldLabelName,
      newLabelName,
      error: errorMessage,
    });
    return { success: false, error: errorMessage };
  }
}

/**
 * Batch update IMAP keywords for multiple emails using a single connection
 * Used when renaming a label to avoid opening 2*N connections for N emails
 *
 * @param emailIds - Array of email IDs in the database
 * @param oldLabelName - The old label name to remove as a keyword
 * @param newLabelName - The new label name to add as a keyword
 * @returns Results for each email
 */
export async function batchUpdateImapKeywords(
  emailIds: string[],
  oldLabelName: string,
  newLabelName: string
): Promise<{ results: Array<{ emailId: string; success: boolean; error?: string }> }> {
  if (!emailIds || emailIds.length === 0) {
    return { results: [] };
  }

  const results: Array<{ emailId: string; success: boolean; error?: string }> = [];

  try {
    // Get all email details in a single query
    const emails = await (prisma as any).email.findMany({
      where: { id: { in: emailIds } },
      select: {
        id: true,
        imap_uid: true,
        folder: true,
        email_account_id: true,
        email_account: {
          select: {
            id: true,
            imap_host: true,
            imap_port: true,
            imap_secure: true,
            email_address: true,
            imap_password_encrypted: true,
          },
        },
      },
    });

    // Group emails by email account to share connections
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const emailsByAccount = new Map<string, any[]>();
    for (const email of emails) {
      if (!email.imap_uid) {
        // Skip emails without IMAP UID (locally created)
        results.push({ emailId: email.id, success: true });
        continue;
      }
      const accountId = email.email_account_id;
      if (!emailsByAccount.has(accountId)) {
        emailsByAccount.set(accountId, []);
      }
      emailsByAccount.get(accountId)!.push(email);
    }

    // Process each account group with a single connection
    for (const [, accountEmails] of emailsByAccount) {
      const emailAccount = accountEmails[0].email_account;

      let client: ImapFlow | null = null;
      try {
        // Decrypt password and create a single connection
        const decryptedPassword = decryptPassword(emailAccount.imap_password_encrypted);
        client = new ImapFlow({
          host: emailAccount.imap_host,
          port: emailAccount.imap_port,
          secure: emailAccount.imap_secure,
          auth: {
            user: emailAccount.email_address,
            pass: decryptedPassword,
          },
          logger: false,
        });

        await client.connect();

        // Group emails by folder to minimize mailbox opens
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const emailsByFolder = new Map<string, any[]>();
        for (const email of accountEmails) {
          const folder = email.folder;
          if (!emailsByFolder.has(folder)) {
            emailsByFolder.set(folder, []);
          }
          emailsByFolder.get(folder)!.push(email);
        }

        const oldKeyword = `$${oldLabelName}`;
        const newKeyword = `$${newLabelName}`;

        for (const [folder, folderEmails] of emailsByFolder) {
          try {
            // Open the mailbox
            try {
              await client.mailboxOpen(folder);
            } catch (folderError) {
              const alternatives = getAlternativeFolderNames(folder);
              let opened = false;
              for (const alt of alternatives) {
                try {
                  await client.mailboxOpen(alt);
                  opened = true;
                  break;
                } catch {
                  /* Try next */
                }
              }
              if (!opened) {
                throw folderError;
              }
            }

            // Process each email in this folder
            for (const email of folderEmails) {
              try {
                // Remove old keyword and add new one
                await client.messageFlagsRemove(email.imap_uid, [oldKeyword], { uid: true });
                await client.messageFlagsAdd(email.imap_uid, [newKeyword], { uid: true });
                results.push({ emailId: email.id, success: true });
              } catch (error) {
                const errorMessage = error instanceof Error ? error.message : String(error);
                results.push({ emailId: email.id, success: false, error: errorMessage });
              }
            }
          } catch (error) {
            // If folder open fails, mark all emails in that folder as failed
            const errorMessage = error instanceof Error ? error.message : String(error);
            for (const email of folderEmails) {
              results.push({ emailId: email.id, success: false, error: errorMessage });
            }
          }
        }

        await client.logout();
      } catch (error) {
        // Connection-level failure - mark all emails for this account as failed
        const errorMessage = error instanceof Error ? error.message : String(error);
        for (const email of accountEmails) {
          // Only add result if not already added
          if (!results.find(r => r.emailId === email.id)) {
            results.push({ emailId: email.id, success: false, error: errorMessage });
          }
        }
        if (client) {
          try {
            await client.logout();
          } catch {
            // Ignore logout errors
          }
        }
      }
    }

    logger.debug("Batch IMAP keyword update completed", {
      total: emailIds.length,
      successful: results.filter(r => r.success).length,
      failed: results.filter(r => !r.success).length,
    });

    return { results };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.warn("Failed to batch update IMAP keywords", {
      emailCount: emailIds.length,
      oldLabelName,
      newLabelName,
      error: errorMessage,
    });

    // Mark all remaining emails as failed
    for (const emailId of emailIds) {
      if (!results.find(r => r.emailId === emailId)) {
        results.push({ emailId, success: false, error: errorMessage });
      }
    }

    return { results };
  }
}
