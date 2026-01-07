import { DataRetentionConfig } from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { BadRequestError, NotFoundError } from "../../../middleware/appError.js";

// ============================================================================
// Types
// ============================================================================

export interface RetentionConfigUpdate {
  soft_delete_days?: number;
  archive_days?: number | null;
  min_retention_days?: number;
  allow_hard_delete?: boolean;
  requires_anonymization?: boolean;
  delete_permission?: string | null;
}

export interface RetentionConfigWithStats extends DataRetentionConfig {
  pending_deletion_count?: number;
  last_cleanup_date?: Date | null;
}

// ============================================================================
// Service Functions
// ============================================================================

/**
 * Get all retention configurations
 */
export async function getAllRetentionConfigs(): Promise<DataRetentionConfig[]> {
  return prisma.dataRetentionConfig.findMany({
    orderBy: [{ category: "asc" }, { display_name: "asc" }],
  });
}

/**
 * Get retention configurations by category
 */
export async function getRetentionConfigsByCategory(
  category: string
): Promise<DataRetentionConfig[]> {
  return prisma.dataRetentionConfig.findMany({
    where: { category },
    orderBy: { display_name: "asc" },
  });
}

/**
 * Get retention configuration for a specific entity
 */
export async function getRetentionConfig(entityName: string): Promise<DataRetentionConfig | null> {
  return prisma.dataRetentionConfig.findUnique({
    where: { entity_name: entityName },
  });
}

/**
 * Get retention configuration by ID
 */
export async function getRetentionConfigById(id: string): Promise<DataRetentionConfig | null> {
  return prisma.dataRetentionConfig.findUnique({
    where: { id },
  });
}

/**
 * Update retention configuration
 * Only SUPER_ADMIN can modify these settings
 */
export async function updateRetentionConfig(
  entityName: string,
  data: RetentionConfigUpdate,
  accountId: string
): Promise<DataRetentionConfig> {
  const existing = await prisma.dataRetentionConfig.findUnique({
    where: { entity_name: entityName },
  });

  if (!existing) {
    throw new NotFoundError(`Retention configuration not found for entity: ${entityName}`);
  }

  // Validate soft_delete_days >= min_retention_days if both are being updated
  const newSoftDeleteDays = data.soft_delete_days ?? existing.soft_delete_days;
  const newMinRetentionDays = data.min_retention_days ?? existing.min_retention_days;

  if (newSoftDeleteDays < newMinRetentionDays) {
    throw new BadRequestError(
      `Soft delete period (${newSoftDeleteDays} days) cannot be less than minimum retention period (${newMinRetentionDays} days) required by law.`
    );
  }

  // Validate soft_delete_days is positive
  if (data.soft_delete_days !== undefined && data.soft_delete_days < 1) {
    throw new BadRequestError("Soft delete period must be at least 1 day.");
  }

  return prisma.dataRetentionConfig.update({
    where: { entity_name: entityName },
    data: {
      ...data,
      updated_by: accountId,
    },
  });
}

/**
 * Get retention configuration with pending deletion count
 * This shows how many records are waiting to be permanently deleted
 */
export async function getRetentionConfigWithStats(
  entityName: string
): Promise<RetentionConfigWithStats | null> {
  const config = await getRetentionConfig(entityName);
  if (!config) {
    return null;
  }

  // Get pending deletion count from retention logs
  const pendingCount = await prisma.dataRetentionLog.count({
    where: {
      entity_name: entityName,
      purged_at: null, // Not yet permanently deleted
    },
  });

  // Get last cleanup date
  const lastCleanup = await prisma.dataRetentionLog.findFirst({
    where: {
      entity_name: entityName,
      purged_at: { not: null },
    },
    orderBy: { purged_at: "desc" },
    select: { purged_at: true },
  });

  return {
    ...config,
    pending_deletion_count: pendingCount,
    last_cleanup_date: lastCleanup?.purged_at || null,
  };
}

/**
 * Get all retention configs with stats
 */
export async function getAllRetentionConfigsWithStats(): Promise<RetentionConfigWithStats[]> {
  const configs = await getAllRetentionConfigs();

  // Get pending counts for all entities in one query
  const pendingCounts = await prisma.dataRetentionLog.groupBy({
    by: ["entity_name"],
    where: { purged_at: null },
    _count: { id: true },
  });

  // Get last cleanup dates
  const lastCleanups = await prisma.$queryRaw<Array<{ entity_name: string; last_purge: Date }>>`
    SELECT entity_name, MAX(purged_at) as last_purge
    FROM data_retention_logs
    WHERE purged_at IS NOT NULL
    GROUP BY entity_name
  `;

  // Map counts and dates to configs
  const countMap = new Map(pendingCounts.map(p => [p.entity_name, p._count.id]));
  const dateMap = new Map(lastCleanups.map(l => [l.entity_name, l.last_purge]));

  return configs.map(config => ({
    ...config,
    pending_deletion_count: countMap.get(config.entity_name) || 0,
    last_cleanup_date: dateMap.get(config.entity_name) || null,
  }));
}

/**
 * Check if an account can perform deletion for an entity
 * Returns true if:
 * 1. Account has SUPER_ADMIN role, OR
 * 2. Entity's delete_permission is set AND account has that permission
 */
export async function canPerformDeletion(entityName: string, accountId: string): Promise<boolean> {
  // Get account with roles and permissions
  const account = await prisma.account.findUnique({
    where: { id: accountId },
    include: {
      account_roles: {
        where: { deleted_at: null },
        include: {
          role: {
            include: {
              permissions: {
                where: { deleted_at: null },
                include: { permission: true },
              },
            },
          },
        },
      },
    },
  });

  if (!account) {
    return false;
  }

  // Check if SUPER_ADMIN
  const isSuperAdmin = account.account_roles.some(ar => ar.role.name === "SUPER_ADMIN");

  if (isSuperAdmin) {
    return true;
  }

  // Get retention config
  const config = await getRetentionConfig(entityName);
  if (!config) {
    return false;
  }

  // If no specific permission required, only SUPER_ADMIN can delete
  if (!config.delete_permission) {
    return false;
  }

  // Check if account has the required permission
  const accountPermissions = account.account_roles.flatMap(ar =>
    ar.role.permissions.map(rp => rp.permission.name)
  );

  return accountPermissions.includes(config.delete_permission);
}

/**
 * Create a new retention configuration (for new entities)
 * Only used internally, not exposed via API
 */
export async function createRetentionConfig(
  data: Omit<DataRetentionConfig, "id" | "created_at" | "updated_at">
): Promise<DataRetentionConfig> {
  return prisma.dataRetentionConfig.create({
    data,
  });
}
