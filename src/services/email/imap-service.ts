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
  if (!addressObj) return [];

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
  if (!addressObj) return null;

  const addresses = Array.isArray(addressObj) ? addressObj : [addressObj];
  const firstValue = addresses[0]?.value?.[0];

  if (!firstValue?.address) return null;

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
  if (folderLower.includes("sent")) return "SENT";
  if (folderLower.includes("draft")) return "DRAFTS";
  if (folderLower.includes("trash") || folderLower.includes("deleted")) return "TRASH";
  if (folderLower.includes("spam") || folderLower.includes("junk")) return "SPAM";
  if (folderLower.includes("archive")) return "ARCHIVE";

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

    // Get the last synced UID for this account/folder to optimize sync
    const lastSyncedEmail = await prisma.email.findFirst({
      where: {
        email_account_id: emailAccountId,
        folder: mapFolderToEnum(folder),
        imap_uid: { not: null },
      },
      orderBy: { imap_uid: "desc" },
      select: { imap_uid: true },
    });

    // If we have a last UID, only fetch newer messages
    let uidRange = "1:*";
    if (lastSyncedEmail?.imap_uid) {
      uidRange = `${lastSyncedEmail.imap_uid + 1}:*`;
    }

    // Fetch messages
    const messageCount = mailbox!.exists || 0;
    if (messageCount === 0) {
      logger.info("Mailbox is empty", { folder });
      await client.logout();
      return { synced: 0, errors: [] };
    }

    // Fetch message list
    const messages: FetchMessageObject[] = [];
    for await (const message of client.fetch(uidRange, {
      envelope: true,
      flags: true,
      uid: true,
      bodyStructure: true,
      source: true,
    })) {
      messages.push(message);
      if (messages.length >= limit) break;
    }

    // Process each message
    for (const message of messages) {
      try {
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
    logger.error("Mailbox sync failed", { emailAccountId, folder, error: errorMessage });
    errors.push(errorMessage);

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
  await prisma.email.create({ data: emailData });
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
        if (folder.flags?.has("\\Noselect")) continue;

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
