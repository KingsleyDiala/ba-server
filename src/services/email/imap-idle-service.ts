/**
 * IMAP IDLE Service (Push Notifications)
 * Maintains persistent IMAP connections for instant email delivery
 * Falls back to polling if IDLE is not supported or connection fails
 *
 * How it works:
 * 1. Opens persistent connection to IMAP server
 * 2. Sends IDLE command to enter "listening" mode
 * 3. Server pushes notification when new email arrives
 * 4. Fetches new emails immediately (1-3 second delay)
 * 5. Re-enters IDLE mode and waits for next email
 *
 * This is how Apple Mail achieves instant email delivery!
 */

import { ImapFlow } from "imapflow";
import { logger } from "@/utils/logger.js";
import prisma from "../../prismaClient.js";
import { syncMailbox } from "./imap-service.js";
import { decryptPassword } from "./email-encryption-service.js";
import { isExternalServicesEnabled, getEnvironment } from "@/utils/environment.js";

// =============================================================================
// Configuration
// =============================================================================

/** Reconnection delay after connection failure (30 seconds) */
const RECONNECT_DELAY_MS = 30 * 1000;

/** Maximum reconnection attempts before giving up */
const MAX_RECONNECT_ATTEMPTS = 5;

/** Time between reconnection attempts increases exponentially */
const RECONNECT_BACKOFF_MULTIPLIER = 2;

/** Maximum time to wait between reconnections (5 minutes) */
const MAX_RECONNECT_DELAY_MS = 5 * 60 * 1000;

// =============================================================================
// Connection State Management
// =============================================================================

interface IdleConnection {
  client: ImapFlow;
  accountId: string;
  isActive: boolean;
  isReconnecting: boolean;
  reconnectAttempts: number;
  supportsIdle: boolean;
}

/** Active IDLE connections per email account */
const activeConnections = new Map<string, IdleConnection>();

// =============================================================================
// Core IMAP IDLE Functions
// =============================================================================

/**
 * Create and configure IMAP client for an email account
 */
async function createIdleClient(emailAccountId: string): Promise<ImapFlow> {
  const emailAccount = await prisma.emailAccount.findUnique({
    where: { id: emailAccountId },
    select: {
      id: true,
      imap_host: true,
      imap_port: true,
      imap_secure: true,
      imap_username: true,
      imap_password_encrypted: true,
    },
  });

  if (!emailAccount) {
    throw new Error(`Email account ${emailAccountId} not found`);
  }

  // Decrypt password
  const password = decryptPassword(emailAccount.imap_password_encrypted);

  // Create IMAP client
  const client = new ImapFlow({
    host: emailAccount.imap_host,
    port: emailAccount.imap_port,
    secure: emailAccount.imap_secure,
    auth: {
      user: emailAccount.imap_username,
      pass: password,
    },
    logger: false, // Disable verbose logging
    emitLogs: false,
  });

  return client;
}

/**
 * Check if server supports IDLE command
 */
function supportsIdle(client: ImapFlow): boolean {
  if (!client.capabilities) {
    return false;
  }

  // Check if IDLE capability is present
  return client.capabilities.has("IDLE");
}

/**
 * Start IMAP IDLE for a single email account
 * Maintains persistent connection and triggers sync on new emails
 */
export async function startImapIdle(emailAccountId: string): Promise<void> {
  // Environment check
  if (!isExternalServicesEnabled()) {
    logger.info(`[IMAP IDLE] Skipped in ${getEnvironment()} environment`, {
      emailAccountId,
    });
    return;
  }

  // Prevent duplicate connections
  if (activeConnections.has(emailAccountId)) {
    const connection = activeConnections.get(emailAccountId);
    if (connection?.isActive) {
      logger.debug(`[IMAP IDLE] Already active for account ${emailAccountId}`);
      return;
    }
  }

  try {
    logger.info(`[IMAP IDLE] Starting for account ${emailAccountId}`);

    const client = await createIdleClient(emailAccountId);
    await client.connect();

    // Check IDLE support
    const hasIdleSupport = supportsIdle(client);
    if (!hasIdleSupport) {
      logger.warn(`[IMAP IDLE] Not supported for account ${emailAccountId}`, {
        capabilities: Array.from(client.capabilities?.keys() || []),
      });
      await client.logout();
      return;
    }

    // Select INBOX folder
    await client.mailboxOpen("INBOX");

    // Store connection
    const connection: IdleConnection = {
      client,
      accountId: emailAccountId,
      isActive: true,
      isReconnecting: false,
      reconnectAttempts: 0,
      supportsIdle: true,
    };
    activeConnections.set(emailAccountId, connection);

    // Event: New email detected
    client.on("exists", async data => {
      logger.info(`[IMAP IDLE] New email detected for ${emailAccountId}`, {
        count: data.count,
      });

      try {
        // Sync new emails (fetch last 10)
        await syncMailbox(emailAccountId, {
          folder: "INBOX",
          limit: 10,
        });

        logger.info(`[IMAP IDLE] Synced new emails for ${emailAccountId}`);
      } catch (syncError) {
        logger.error(
          `[IMAP IDLE] Failed to sync new emails for ${emailAccountId}`,
          syncError as Error
        );
      }
    });

    // Event: Connection closed
    client.on("close", () => {
      logger.warn(`[IMAP IDLE] Connection closed for ${emailAccountId}`);
      connection.isActive = false;

      // Attempt reconnection
      scheduleReconnect(emailAccountId, connection.reconnectAttempts);
    });

    // Event: Connection error
    client.on("error", error => {
      logger.error(`[IMAP IDLE] Connection error for ${emailAccountId}`, error);
      connection.isActive = false;

      // Attempt reconnection
      scheduleReconnect(emailAccountId, connection.reconnectAttempts);
    });

    // Start IDLE mode
    // This tells the server to push notifications when new emails arrive
    await client.idle();

    logger.info(`[IMAP IDLE] Successfully started for ${emailAccountId}`);
  } catch (error) {
    logger.error(`[IMAP IDLE] Failed to start for ${emailAccountId}`, error as Error);

    // Remove failed connection
    activeConnections.delete(emailAccountId);

    // Schedule retry
    scheduleReconnect(emailAccountId, 0);
  }
}

/**
 * Schedule reconnection with exponential backoff
 * Prevents duplicate reconnections when both 'close' and 'error' events fire
 */
function scheduleReconnect(emailAccountId: string, attemptCount: number): void {
  // Check if a reconnect is already scheduled to prevent double-reconnect race condition
  const existingConnection = activeConnections.get(emailAccountId);
  if (existingConnection?.isReconnecting) {
    logger.debug(`[IMAP IDLE] Reconnect already scheduled for ${emailAccountId}, skipping`);
    return;
  }

  if (attemptCount >= MAX_RECONNECT_ATTEMPTS) {
    logger.error(`[IMAP IDLE] Max reconnection attempts reached for ${emailAccountId}`, {
      attempts: attemptCount,
    });
    activeConnections.delete(emailAccountId);
    return;
  }

  // Mark as reconnecting to prevent duplicate schedules
  if (existingConnection) {
    existingConnection.isReconnecting = true;
  }

  // Calculate delay with exponential backoff
  const baseDelay = RECONNECT_DELAY_MS * Math.pow(RECONNECT_BACKOFF_MULTIPLIER, attemptCount);
  const delay = Math.min(baseDelay, MAX_RECONNECT_DELAY_MS);

  logger.info(`[IMAP IDLE] Scheduling reconnect for ${emailAccountId}`, {
    attemptCount: attemptCount + 1,
    delayMs: delay,
  });

  setTimeout(async () => {
    const connection = activeConnections.get(emailAccountId);
    if (connection) {
      connection.reconnectAttempts = attemptCount + 1;
      connection.isReconnecting = false;
    }

    await startImapIdle(emailAccountId);
  }, delay);
}

/**
 * Stop IMAP IDLE for a single email account
 */
export async function stopImapIdle(emailAccountId: string): Promise<void> {
  const connection = activeConnections.get(emailAccountId);

  if (connection) {
    try {
      connection.isActive = false;
      await connection.client.logout();
      logger.debug(`[IMAP IDLE] Stopped for account ${emailAccountId}`);
    } catch (error) {
      logger.error(`[IMAP IDLE] Error stopping for ${emailAccountId}`, error as Error);
    } finally {
      activeConnections.delete(emailAccountId);
    }
  }
}

/**
 * Start IMAP IDLE for all active email accounts
 * This should be called when the server starts
 */
export async function startIdleForAllAccounts(): Promise<void> {
  // Environment check
  if (!isExternalServicesEnabled()) {
    logger.info(`[IMAP IDLE] Disabled in ${getEnvironment()} environment`);
    return;
  }

  try {
    const accounts = await prisma.emailAccount.findMany({
      where: {
        is_active: true,
        deleted_at: null,
      },
      select: {
        id: true,
        email_address: true,
      },
    });

    if (accounts.length === 0) {
      logger.debug("[IMAP IDLE] No active email accounts found");
      return;
    }

    logger.debug(`[IMAP IDLE] Starting for ${accounts.length} accounts`);

    // Start IDLE for each account (in parallel)
    const results = await Promise.allSettled(accounts.map(account => startImapIdle(account.id)));

    // Count successes and failures
    const successful = results.filter(r => r.status === "fulfilled").length;
    const failed = results.filter(r => r.status === "rejected").length;

    logger.info("[IMAP IDLE] Initialization complete", {
      total: accounts.length,
      successful,
      failed,
      withIdleSupport: Array.from(activeConnections.values()).filter(c => c.supportsIdle).length,
    });
  } catch (error) {
    logger.error("[IMAP IDLE] Failed to start for all accounts", error as Error);
  }
}

/**
 * Stop IMAP IDLE for all accounts
 * Call this during graceful shutdown
 */
export async function stopIdleForAllAccounts(): Promise<void> {
  logger.debug(`[IMAP IDLE] Stopping for ${activeConnections.size} accounts`);

  const stopPromises = Array.from(activeConnections.keys()).map(accountId =>
    stopImapIdle(accountId)
  );

  await Promise.allSettled(stopPromises);

  logger.debug("[IMAP IDLE] All connections stopped");
}

/**
 * Get status of IMAP IDLE connections
 */
export function getIdleStatus(): {
  totalConnections: number;
  activeConnections: number;
  accounts: Array<{
    accountId: string;
    isActive: boolean;
    supportsIdle: boolean;
    reconnectAttempts: number;
  }>;
} {
  const accounts = Array.from(activeConnections.values()).map(conn => ({
    accountId: conn.accountId,
    isActive: conn.isActive,
    supportsIdle: conn.supportsIdle,
    reconnectAttempts: conn.reconnectAttempts,
  }));

  return {
    totalConnections: activeConnections.size,
    activeConnections: accounts.filter(a => a.isActive).length,
    accounts,
  };
}

/**
 * Manually trigger reconnection for an account
 */
export async function reconnectAccount(emailAccountId: string): Promise<void> {
  logger.info(`[IMAP IDLE] Manual reconnect requested for ${emailAccountId}`);

  // Stop existing connection
  await stopImapIdle(emailAccountId);

  // Start new connection
  await startImapIdle(emailAccountId);
}
