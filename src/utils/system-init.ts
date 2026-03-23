import prisma from "../prismaClient.js";
import { EntityType } from "@prisma/client";
import { logger } from "./logger.js";

/**
 * Ensure system account exists for automated operations
 * This account is used for cron jobs, automated tasks, and system operations
 */
export async function ensureSystemAccount(): Promise<void> {
  const SYSTEM_ACCOUNT_ID = "system";
  const SYSTEM_EMAIL = "system@ba-server.internal";

  try {
    // Check if system account already exists
    const existingAccount = await prisma.account.findFirst({
      where: {
        OR: [{ id: SYSTEM_ACCOUNT_ID }, { email: SYSTEM_EMAIL }],
      },
    });

    if (existingAccount) {
      return;
    }

    // Create system account
    await prisma.account.create({
      data: {
        id: SYSTEM_ACCOUNT_ID,
        email: SYSTEM_EMAIL,
        entity_type: EntityType.USER,
        entity_id: "system-user",
        is_active: true,
        email_verified: true,
        provider: "system",
        provider_account_id: "system-001",
      },
    });
  } catch (error) {
    logger.error("Failed to create system account", error as Error);
    // Don't throw - system account creation failure shouldn't stop the server
  }
}

/**
 * Initialize system data
 * Call this on server startup to ensure required system entities exist
 */
export async function initializeSystemData(): Promise<void> {
  try {
    logger.debug("Initializing system data");
    await ensureSystemAccount();

    // Add other system initialization here as needed
    // await ensureSystemRoles();
    // await ensureDefaultSettings();

    logger.debug("System data initialization completed successfully");
  } catch (error) {
    logger.error("System data initialization failed", error as Error);
    // Don't throw - system initialization failure shouldn't stop the server
    logger.warn("Server will continue without system data initialization");
  }
}
