import prisma from "../prismaClient.js";
import { EntityType } from "@prisma/client";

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
    const systemAccount = await prisma.account.create({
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

    console.log(`[${new Date().toISOString()}] System account created:`, {
      id: systemAccount.id,
      email: systemAccount.email,
    });
  } catch (error) {
    console.error(`[${new Date().toISOString()}] Failed to create system account:`, error);
    // Don't throw - system account creation failure shouldn't stop the server
  }
}

/**
 * Initialize system data
 * Call this on server startup to ensure required system entities exist
 */
export async function initializeSystemData(): Promise<void> {
  try {
    console.log(`[${new Date().toISOString()}] Initializing system data...`);
    await ensureSystemAccount();

    // Add other system initialization here as needed
    // await ensureSystemRoles();
    // await ensureDefaultSettings();

    console.log(`[${new Date().toISOString()}] System data initialization completed successfully`);
  } catch (error) {
    console.error(`[${new Date().toISOString()}] System data initialization failed:`, error);
    // Don't throw - system initialization failure shouldn't stop the server
    console.warn(
      `[${new Date().toISOString()}] Server will continue without system data initialization`
    );
  }
}
