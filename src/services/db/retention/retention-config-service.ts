import { DataRetentionConfig, Prisma } from "@prisma/client";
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
 * Creates an audit log entry tracking old vs. new values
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

  // Capture old values for audit trail (only fields being updated)
  const oldValues: Record<string, unknown> = {};
  const newValues: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(data)) {
    if (value !== undefined) {
      oldValues[key] = existing[key as keyof DataRetentionConfig];
      newValues[key] = value;
    }
  }

  const updated = await prisma.dataRetentionConfig.update({
    where: { entity_name: entityName },
    data: {
      ...data,
      updated_by: accountId,
    },
  });

  // Create audit log entry for the config change
  if (Object.keys(newValues).length > 0) {
    await prisma.auditLog.create({
      data: {
        action: "RETENTION_CONFIG_UPDATED",
        account_id: accountId,
        entity: "DataRetentionConfig",
        entity_id: existing.id,
        old_values: oldValues as Prisma.InputJsonValue,
        new_values: newValues as Prisma.InputJsonValue,
      },
    });
  }

  return updated;
}

/**
 * Get change history for a retention configuration
 * Returns audit log entries for a specific config entity
 */
export async function getRetentionConfigHistory(
  entityName: string,
  limit: number = 50,
  offset: number = 0
): Promise<{
  logs: Array<{
    id: string;
    action: string;
    created_at: Date;
    account_id: string;
    old_values: unknown;
    new_values: unknown;
  }>;
  total: number;
}> {
  // First get the config to find its ID
  const config = await prisma.dataRetentionConfig.findUnique({
    where: { entity_name: entityName },
  });

  if (!config) {
    throw new NotFoundError(`Retention configuration not found for entity: ${entityName}`);
  }

  const where = {
    entity: "DataRetentionConfig",
    entity_id: config.id,
    action: "RETENTION_CONFIG_UPDATED",
  };

  const [logs, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: { created_at: "desc" },
      take: limit,
      skip: offset,
      select: {
        id: true,
        action: true,
        created_at: true,
        account_id: true,
        old_values: true,
        new_values: true,
      },
    }),
    prisma.auditLog.count({ where }),
  ]);

  return { logs, total };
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

// ============================================================================
// Legal Hold Functions
// ============================================================================

/**
 * Place a legal hold on an entity or entity type
 * entity_id = null means hold on ALL entities of this type
 */
export async function placeHold(params: {
  entity_name: string;
  entity_id?: string | null;
  reason: string;
  notes?: string;
  placed_by: string;
}) {
  return prisma.dataRetentionHold.create({
    data: {
      entity_name: params.entity_name,
      entity_id: params.entity_id || null,
      reason: params.reason,
      notes: params.notes || null,
      placed_by: params.placed_by,
    },
  });
}

/**
 * Release a legal hold
 */
export async function releaseHold(holdId: string, releasedBy: string) {
  const hold = await prisma.dataRetentionHold.findUnique({
    where: { id: holdId },
  });

  if (!hold) {
    throw new NotFoundError("Legal hold not found");
  }

  if (hold.released_at) {
    throw new BadRequestError("This hold has already been released");
  }

  return prisma.dataRetentionHold.update({
    where: { id: holdId },
    data: {
      released_at: new Date(),
      released_by: releasedBy,
    },
  });
}

/**
 * Get all active holds (optionally filtered by entity_name)
 */
export async function getActiveHolds(entityName?: string) {
  return prisma.dataRetentionHold.findMany({
    where: {
      released_at: null,
      ...(entityName ? { entity_name: entityName } : {}),
    },
    orderBy: { placed_at: "desc" },
  });
}

/**
 * Get all holds (including released)
 */
export async function getAllHolds(params?: { entity_name?: string; include_released?: boolean }) {
  return prisma.dataRetentionHold.findMany({
    where: {
      ...(params?.entity_name ? { entity_name: params.entity_name } : {}),
      ...(params?.include_released ? {} : { released_at: null }),
    },
    orderBy: { placed_at: "desc" },
  });
}

/**
 * Check if a specific entity is on hold
 * Returns true if there is an active hold for this entity_name + entity_id,
 * or if there is a wildcard hold (entity_id = null) for this entity_name
 */
export async function isEntityOnHold(entityName: string, entityId: string): Promise<boolean> {
  const hold = await prisma.dataRetentionHold.findFirst({
    where: {
      entity_name: entityName,
      released_at: null,
      OR: [
        { entity_id: entityId }, // Specific entity hold
        { entity_id: null }, // Wildcard hold for the entire type
      ],
    },
  });

  return hold !== null;
}
