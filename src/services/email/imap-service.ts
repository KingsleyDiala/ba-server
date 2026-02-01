/**
 * IMAP Sync Service
 * Handles connecting to email servers and syncing emails via IMAP protocol
 *
 * NOTE: This service requires the 'imapflow' package to be installed:
 * pnpm add imapflow
 * pnpm add -D @types/imapflow
 */

import { logger } from "@/utils/logger.js";
import { decryptPassword } from "./email-encryption-service.js";
import prisma from "../../prismaClient.js";
import { NotFoundError } from "@/middleware/appError.js";
import { serviceMessages } from "@/utils/service-translation-helper.js";

// Types for IMAP configuration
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

// Standard IMAP folder names
const STANDARD_FOLDERS = ["INBOX", "Sent", "Drafts", "Trash", "Spam", "Archive"];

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

  // TODO: Implement actual IMAP connection test using imapflow
  // Example implementation when imapflow is installed:
  //
  // const client = new ImapFlow({
  //   host: config.host,
  //   port: config.port,
  //   secure: config.secure,
  //   auth: {
  //     user: config.username,
  //     pass: config.password,
  //   },
  //   logger: false,
  // });
  //
  // try {
  //   await client.connect();
  //   const serverInfo = {
  //     name: client.serverInfo?.name,
  //     capabilities: Array.from(client.capabilities || []),
  //   };
  //   await client.logout();
  //   return { success: true, serverInfo };
  // } catch (error) {
  //   return {
  //     success: false,
  //     error: error instanceof Error ? error.message : "Unknown connection error",
  //   };
  // }

  // Placeholder implementation - simulate connection test
  logger.debug("IMAP connection test - placeholder implementation");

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

  // Return mock success
  return {
    success: true,
    serverInfo: {
      name: `${config.host} (mock)`,
      capabilities: ["IMAP4rev1", "IDLE", "UIDPLUS"],
    },
  };
}

/**
 * Sync emails from an email account
 * Fetches new emails from the IMAP server and stores them in the database
 *
 * @param emailAccountId - The ID of the EmailAccount to sync
 * @param options - Sync options (folder, since date, limit)
 * @returns Sync result with count of synced emails and any errors
 */
export async function syncEmails(
  emailAccountId: string,
  options: SyncEmailsOptions = {}
): Promise<SyncEmailsResult> {
  const { folder = "INBOX", since, limit = 100 } = options;

  logger.info("Starting email sync", {
    emailAccountId,
    folder,
    since: since?.toISOString(),
    limit,
  });

  // Fetch the email account with encrypted credentials
  const emailAccount = await prisma.emailAccount.findUnique({
    where: { id: emailAccountId },
  });

  if (!emailAccount) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("EmailAccount"));
  }

  if (!emailAccount.is_active) {
    logger.warn("Email account is not active, skipping sync", { emailAccountId });
    return { synced: 0, errors: ["Email account is not active"] };
  }

  // Decrypt the IMAP password
  let decryptedPassword: string;
  try {
    decryptedPassword = decryptPassword(emailAccount.imap_password_encrypted);
  } catch (error) {
    logger.error("Failed to decrypt IMAP password", error instanceof Error ? error : { error });
    return { synced: 0, errors: ["Failed to decrypt credentials"] };
  }

  // Build connection config
  const config: ImapConnectionConfig = {
    host: emailAccount.imap_host,
    port: emailAccount.imap_port,
    secure: emailAccount.imap_secure,
    username: emailAccount.imap_username,
    password: decryptedPassword,
  };

  // TODO: Implement actual email sync using imapflow
  // Example implementation when imapflow is installed:
  //
  // const client = new ImapFlow({
  //   host: config.host,
  //   port: config.port,
  //   secure: config.secure,
  //   auth: {
  //     user: config.username,
  //     pass: config.password,
  //   },
  // });
  //
  // try {
  //   await client.connect();
  //   const lock = await client.getMailboxLock(folder);
  //
  //   try {
  //     // Build search criteria
  //     const searchCriteria: any = {};
  //     if (since) {
  //       searchCriteria.since = since;
  //     }
  //
  //     // Fetch messages
  //     let syncedCount = 0;
  //     const errors: string[] = [];
  //
  //     for await (const message of client.fetch(searchCriteria, {
  //       envelope: true,
  //       bodyStructure: true,
  //       source: true,
  //       flags: true,
  //       uid: true,
  //     })) {
  //       try {
  //         await saveEmailToDatabase(emailAccountId, message, folder);
  //         syncedCount++;
  //         if (syncedCount >= limit) break;
  //       } catch (err) {
  //         errors.push(`Failed to save message ${message.uid}: ${err.message}`);
  //       }
  //     }
  //
  //     return { synced: syncedCount, errors };
  //   } finally {
  //     lock.release();
  //     await client.logout();
  //   }
  // } catch (error) {
  //   return { synced: 0, errors: [error.message] };
  // }

  // Placeholder implementation - return mock data
  logger.debug("Email sync - placeholder implementation", {
    emailAccountId,
    folder,
    host: config.host,
  });

  // Update last sync timestamp
  await prisma.emailAccount.update({
    where: { id: emailAccountId },
    data: { last_sync_at: new Date() },
  });

  // Return mock result
  return {
    synced: 0,
    errors: [],
    lastUid: undefined,
  };
}

/**
 * Get list of mailbox folders for an email account
 *
 * @param emailAccountId - The ID of the EmailAccount
 * @returns Array of folder names
 */
export async function getMailboxFolders(emailAccountId: string): Promise<string[]> {
  logger.info("Fetching mailbox folders", { emailAccountId });

  // Fetch the email account with encrypted credentials
  const emailAccount = await prisma.emailAccount.findUnique({
    where: { id: emailAccountId },
  });

  if (!emailAccount) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("EmailAccount"));
  }

  if (!emailAccount.is_active) {
    logger.warn("Email account is not active", { emailAccountId });
    return STANDARD_FOLDERS;
  }

  // Decrypt the IMAP password
  let decryptedPassword: string;
  try {
    decryptedPassword = decryptPassword(emailAccount.imap_password_encrypted);
  } catch (error) {
    logger.error("Failed to decrypt IMAP password", error instanceof Error ? error : { error });
    return STANDARD_FOLDERS;
  }

  // Build connection config
  const config: ImapConnectionConfig = {
    host: emailAccount.imap_host,
    port: emailAccount.imap_port,
    secure: emailAccount.imap_secure,
    username: emailAccount.imap_username,
    password: decryptedPassword,
  };

  // TODO: Implement actual folder listing using imapflow
  // Example implementation when imapflow is installed:
  //
  // const client = new ImapFlow({
  //   host: config.host,
  //   port: config.port,
  //   secure: config.secure,
  //   auth: {
  //     user: config.username,
  //     pass: config.password,
  //   },
  // });
  //
  // try {
  //   await client.connect();
  //   const folders: string[] = [];
  //
  //   for await (const folder of client.list()) {
  //     folders.push(folder.path);
  //   }
  //
  //   await client.logout();
  //   return folders.sort();
  // } catch (error) {
  //   logger.error("Failed to list mailbox folders", error);
  //   return STANDARD_FOLDERS;
  // }

  // Placeholder implementation - return standard folders
  logger.debug("Mailbox folders - placeholder implementation", { config: { host: config.host } });
  return STANDARD_FOLDERS;
}

/**
 * Sync a specific folder for an email account
 *
 * @param emailAccountId - The ID of the EmailAccount
 * @param folderName - Name of the folder to sync
 * @param options - Sync options
 * @returns Sync result
 */
export async function syncFolder(
  emailAccountId: string,
  folderName: string,
  options: Omit<SyncEmailsOptions, "folder"> = {}
): Promise<SyncEmailsResult> {
  return syncEmails(emailAccountId, { ...options, folder: folderName });
}

/**
 * Full sync of all standard folders for an email account
 *
 * @param emailAccountId - The ID of the EmailAccount
 * @param options - Sync options (applied to each folder)
 * @returns Combined sync results
 */
export async function fullSync(
  emailAccountId: string,
  options: Omit<SyncEmailsOptions, "folder"> = {}
): Promise<{
  totalSynced: number;
  folderResults: Record<string, SyncEmailsResult>;
}> {
  logger.info("Starting full email sync", { emailAccountId });

  const folders = await getMailboxFolders(emailAccountId);
  const folderResults: Record<string, SyncEmailsResult> = {};
  let totalSynced = 0;

  for (const folder of folders) {
    try {
      const result = await syncEmails(emailAccountId, { ...options, folder });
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
 * Test connection using an existing EmailAccount ID
 * Useful for verifying stored credentials still work
 *
 * @param emailAccountId - The ID of the EmailAccount
 * @returns Connection test result
 */
export async function testEmailAccountConnection(
  emailAccountId: string
): Promise<TestConnectionResult> {
  logger.info("Testing email account connection", { emailAccountId });

  // Fetch the email account with encrypted credentials
  const emailAccount = await prisma.emailAccount.findUnique({
    where: { id: emailAccountId },
  });

  if (!emailAccount) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("EmailAccount"));
  }

  // Decrypt the IMAP password
  let decryptedPassword: string;
  try {
    decryptedPassword = decryptPassword(emailAccount.imap_password_encrypted);
  } catch (_error) {
    return {
      success: false,
      error: "Failed to decrypt credentials",
    };
  }

  // Test the connection
  return testImapConnection({
    host: emailAccount.imap_host,
    port: emailAccount.imap_port,
    secure: emailAccount.imap_secure,
    username: emailAccount.imap_username,
    password: decryptedPassword,
  });
}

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

  // TODO: Implement actual flag update using imapflow
  // Example implementation:
  //
  // const client = await getImapClient(emailAccountId);
  // await client.messageFlagsAdd(uid, ['\\Seen']);
  // or
  // await client.messageFlagsRemove(uid, ['\\Seen']);

  // Placeholder - just update the database
  try {
    await prisma.email.updateMany({
      where: {
        email_account_id: emailAccountId,
        imap_uid: uid,
      },
      data: {
        is_read: isRead,
      },
    });
    return { success: true };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to update email",
    };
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

  // TODO: Implement actual move using imapflow
  // Example implementation:
  //
  // const client = await getImapClient(emailAccountId);
  // const result = await client.messageMove(uid, targetFolder);
  // return { success: true, newUid: result.uidMap?.get(uid) };

  // Placeholder
  return { success: true };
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

  // TODO: Implement actual delete using imapflow
  // Example implementation:
  //
  // const client = await getImapClient(emailAccountId);
  // if (permanent) {
  //   await client.messageFlagsAdd(uid, ['\\Deleted']);
  //   await client.messageDelete(uid);
  // } else {
  //   await moveEmail(emailAccountId, uid, 'Trash');
  // }

  // Placeholder
  return { success: true };
}
