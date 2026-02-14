import { Prisma } from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { BadRequestError, NotFoundError, ForbiddenError } from "../../../middleware/appError.js";
import { getRetentionConfig, canPerformDeletion } from "./retention-config-service.js";
import { entityHasMutations } from "./mutation-checkers.js";

// ============================================================================
// Types
// ============================================================================

export type DeletionAction = "HARD_DELETED" | "SOFT_DELETED" | "BLOCKED";

export interface DeletionResult {
  entityId: string;
  entityName: string;
  action: DeletionAction;
  reason?: string;
  relatedRecordsCount?: number;
  retentionDays?: number;
}

export interface SmartDeleteOptions {
  /** Force soft delete even if hard delete is allowed */
  forceSoftDelete?: boolean;
  /** Additional metadata to store in the retention log */
  metadata?: Record<string, unknown>;
  /** Reason for deletion (for audit trail) */
  reason?: string;
}

// ============================================================================
// Smart Deletion Service
// ============================================================================

/**
 * Smart delete an entity based on its retention configuration
 * - Hard deletes if: allow_hard_delete is true AND entity has no mutations
 * - Soft deletes otherwise
 */
export async function smartDelete(
  entityName: string,
  entityId: string,
  accountId: string,
  options: SmartDeleteOptions = {}
): Promise<DeletionResult> {
  // Get retention configuration
  const config = await getRetentionConfig(entityName);
  if (!config) {
    throw new BadRequestError(`No retention configuration found for entity: ${entityName}`);
  }

  // Check if account can perform deletion
  const canDelete = await canPerformDeletion(entityName, accountId);
  if (!canDelete) {
    throw new ForbiddenError(`You do not have permission to delete ${entityName} records.`);
  }

  // Check if entity has mutations
  const hasMutations = await entityHasMutations(entityName, entityId);

  // Determine deletion action
  const shouldHardDelete = config.allow_hard_delete && !hasMutations && !options.forceSoftDelete;

  if (shouldHardDelete) {
    // Perform hard delete
    await performHardDelete(entityName, entityId);

    // Log the action
    await logRetentionAction({
      entityName,
      entityId,
      action: "HARD_DELETED",
      deletedAt: new Date(),
      purgedAt: new Date(), // Immediately purged
      retentionDays: 0,
      metadata: {
        reason: options.reason || "No related records - immediate deletion",
        ...options.metadata,
      },
      deletedBy: accountId,
    });

    return {
      entityId,
      entityName,
      action: "HARD_DELETED",
      reason: "Entity had no related records and was permanently deleted.",
    };
  } else {
    // Perform soft delete
    await performSoftDelete(entityName, entityId);

    // Log the action
    await logRetentionAction({
      entityName,
      entityId,
      action: "SOFT_DELETED",
      deletedAt: new Date(),
      purgedAt: null,
      retentionDays: config.soft_delete_days,
      metadata: {
        reason:
          options.reason || "Soft deleted - will be permanently removed after retention period",
        hasMutations,
        ...options.metadata,
      },
      deletedBy: accountId,
    });

    return {
      entityId,
      entityName,
      action: "SOFT_DELETED",
      reason: hasMutations
        ? `Entity has related records. Will be permanently deleted after ${config.soft_delete_days} days.`
        : `Entity soft deleted. Will be permanently deleted after ${config.soft_delete_days} days.`,
      relatedRecordsCount: hasMutations ? 1 : 0,
      retentionDays: config.soft_delete_days,
    };
  }
}

/**
 * Smart delete multiple entities
 */
export async function smartDeleteMany(
  entityName: string,
  entityIds: string[],
  accountId: string,
  options: SmartDeleteOptions = {}
): Promise<DeletionResult[]> {
  const results: DeletionResult[] = [];

  for (const entityId of entityIds) {
    try {
      const result = await smartDelete(entityName, entityId, accountId, options);
      results.push(result);
    } catch (error) {
      results.push({
        entityId,
        entityName,
        action: "BLOCKED",
        reason: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }

  return results;
}

/**
 * Restore a soft-deleted entity
 */
export async function restoreEntity(
  entityName: string,
  entityId: string,
  accountId: string
): Promise<void> {
  // Check if account can perform this action
  const canDelete = await canPerformDeletion(entityName, accountId);
  if (!canDelete) {
    throw new ForbiddenError(`You do not have permission to restore ${entityName} records.`);
  }

  // Perform restore
  await performRestore(entityName, entityId);

  // Log the action
  await logRetentionAction({
    entityName,
    entityId,
    action: "RESTORED",
    deletedAt: new Date(),
    purgedAt: null,
    retentionDays: 0,
    metadata: { reason: "Entity restored from soft-deleted state" },
    deletedBy: accountId,
  });
}

// ============================================================================
// Internal Functions
// ============================================================================

/**
 * Perform hard delete on an entity
 */
async function performHardDelete(entityName: string, entityId: string): Promise<void> {
  const modelName = getModelName(entityName);

  // Use Prisma's dynamic model access
  const model = (prisma as any)[modelName];
  if (!model) {
    throw new BadRequestError(`Unknown entity: ${entityName}`);
  }

  try {
    await model.delete({
      where: { id: entityId },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2025") {
        throw new NotFoundError(`${entityName} with ID ${entityId} not found.`);
      }
      if (error.code === "P2003") {
        throw new BadRequestError(
          `Cannot delete ${entityName}: it has related records that must be deleted first.`
        );
      }
    }
    throw error;
  }
}

/**
 * Perform soft delete on an entity
 */
async function performSoftDelete(entityName: string, entityId: string): Promise<void> {
  const modelName = getModelName(entityName);

  const model = (prisma as any)[modelName];
  if (!model) {
    throw new BadRequestError(`Unknown entity: ${entityName}`);
  }

  try {
    await model.update({
      where: { id: entityId },
      data: {
        deleted_at: new Date(),
        // Some entities have a status field that should be updated
        ...(hasStatusField(entityName) && { status: "DEACTIVATED" }),
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2025") {
        throw new NotFoundError(`${entityName} with ID ${entityId} not found.`);
      }
    }
    throw error;
  }
}

/**
 * Restore a soft-deleted entity
 */
async function performRestore(entityName: string, entityId: string): Promise<void> {
  const modelName = getModelName(entityName);

  const model = (prisma as any)[modelName];
  if (!model) {
    throw new BadRequestError(`Unknown entity: ${entityName}`);
  }

  try {
    await model.update({
      where: { id: entityId },
      data: {
        deleted_at: null,
        // Some entities have a status field that should be updated
        ...(hasStatusField(entityName) && { status: "ACTIVE" }),
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2025") {
        throw new NotFoundError(`${entityName} with ID ${entityId} not found.`);
      }
    }
    throw error;
  }
}

/**
 * Log a retention action for audit trail
 */
async function logRetentionAction(data: {
  entityName: string;
  entityId: string;
  action: string;
  deletedAt: Date;
  purgedAt: Date | null;
  retentionDays: number;
  metadata?: Record<string, unknown>;
  deletedBy: string;
}): Promise<void> {
  await prisma.dataRetentionLog.create({
    data: {
      entity_name: data.entityName,
      entity_id: data.entityId,
      action: data.action,
      deleted_at: data.deletedAt,
      purged_at: data.purgedAt,
      retention_days: data.retentionDays,
      metadata: data.metadata as Prisma.JsonObject,
      deleted_by: data.deletedBy,
    },
  });
}

/**
 * Convert entity name to Prisma model name (camelCase)
 */
function getModelName(entityName: string): string {
  // Map of entity names to Prisma model names
  const modelMap: Record<string, string> = {
    User: "user",
    Account: "account",
    Student: "student",
    DrivingInstructor: "drivingInstructor",
    Vehicle: "vehicle",
    Branch: "branch",
    Role: "role",
    Permission: "permission",
    Session: "session",
    Lesson: "lesson",
    TrainingAppointment: "trainingAppointment",
    BookingRequest: "bookingRequest",
    LessonOffer: "lessonOffer",
    TrainingInvoice: "trainingInvoice",
    CreditTransaction: "creditTransaction",
    Payment: "payment",
    AuditLog: "auditLog",
    LoginLog: "loginLog",
  };

  return modelMap[entityName] || entityName.charAt(0).toLowerCase() + entityName.slice(1);
}

/**
 * Check if an entity has a status field
 */
function hasStatusField(entityName: string): boolean {
  const entitiesWithStatus = [
    "User",
    "Account",
    "Student",
    "DrivingInstructor",
    "Vehicle",
    "Branch",
    "Lesson",
    "TrainingAppointment",
    "BookingRequest",
    "LessonOffer",
    "TrainingInvoice",
  ];

  return entitiesWithStatus.includes(entityName);
}

// ============================================================================
// Anonymization Support
// ============================================================================

/**
 * Anonymize an entity before deletion (for GDPR compliance)
 */
export async function anonymizeEntity(
  entityName: string,
  entityId: string,
  accountId: string
): Promise<void> {
  const config = await getRetentionConfig(entityName);
  if (!config?.requires_anonymization) {
    return; // No anonymization required
  }

  const modelName = getModelName(entityName);
  const model = (prisma as any)[modelName];

  if (!model) {
    throw new BadRequestError(`Unknown entity: ${entityName}`);
  }

  // Anonymize based on entity type
  const anonymizedData = getAnonymizedData(entityName, entityId);

  if (Object.keys(anonymizedData).length > 0) {
    await model.update({
      where: { id: entityId },
      data: anonymizedData,
    });

    // Log anonymization
    await logRetentionAction({
      entityName,
      entityId,
      action: "ANONYMIZED",
      deletedAt: new Date(),
      purgedAt: null,
      retentionDays: config.soft_delete_days,
      metadata: { anonymizedFields: Object.keys(anonymizedData) },
      deletedBy: accountId,
    });
  }
}

/**
 * Get anonymized data for an entity
 */
function getAnonymizedData(entityName: string, entityId: string): Record<string, unknown> {
  switch (entityName) {
    case "User":
      return {
        first_name: `Deleted User`,
        last_name: `#${entityId.substring(0, 8)}`,
        email: `deleted_${entityId}@deleted.local`,
        telephone: null,
        address: null,
        city: null,
        postcode: null,
      };
    case "Student":
      return {
        first_name: `Deleted Student`,
        last_name: `#${entityId.substring(0, 8)}`,
        email: `deleted_${entityId}@deleted.local`,
        telephone: null,
        mobile: null,
        address: null,
        city: null,
        postcode: null,
        birth_date: null,
        birth_place: null,
      };
    case "DrivingInstructor":
      return {
        first_name: `Deleted Instructor`,
        last_name: `#${entityId.substring(0, 8)}`,
        email: `deleted_${entityId}@deleted.local`,
        telephone: null,
        mobile: null,
        address: null,
        city: null,
        postcode: null,
        birthday: null,
      };
    default:
      return {};
  }
}

// ============================================================================
// Preview Functions (for UI)
// ============================================================================

/**
 * Preview what would happen if an entity is deleted
 */
export async function previewDeletion(
  entityName: string,
  entityId: string,
  accountId: string
): Promise<{
  wouldHardDelete: boolean;
  hasMutations: boolean;
  retentionDays: number;
  requiresAnonymization: boolean;
  canDelete: boolean;
}> {
  const config = await getRetentionConfig(entityName);
  if (!config) {
    throw new BadRequestError(`No retention configuration found for entity: ${entityName}`);
  }

  const [hasMutations, canDelete] = await Promise.all([
    entityHasMutations(entityName, entityId),
    canPerformDeletion(entityName, accountId),
  ]);

  return {
    wouldHardDelete: config.allow_hard_delete && !hasMutations,
    hasMutations,
    retentionDays: config.soft_delete_days,
    requiresAnonymization: config.requires_anonymization,
    canDelete,
  };
}

// ============================================================================
// Helper Functions for Existing Delete Flows
// ============================================================================

/**
 * Log a soft deletion performed by existing delete flows
 * Call this after performing a soft delete to track it for retention
 *
 * @example
 * // After soft deleting a user
 * await prisma.user.update({ where: { id }, data: { deleted_at: new Date() } });
 * await logExistingSoftDeletion('User', id, accountId, 'User deleted via admin panel');
 */
export async function logExistingSoftDeletion(
  entityName: string,
  entityId: string,
  deletedBy: string,
  reason?: string
): Promise<void> {
  const config = await getRetentionConfig(entityName);
  const retentionDays = config?.soft_delete_days ?? 90; // Default 90 days if no config

  await logRetentionAction({
    entityName,
    entityId,
    action: "SOFT_DELETED",
    deletedAt: new Date(),
    purgedAt: null,
    retentionDays,
    metadata: {
      reason: reason || "Deleted via application",
      logged_from_existing_flow: true,
    },
    deletedBy,
  });
}

/**
 * Log multiple soft deletions at once
 */
export async function logExistingSoftDeletionMany(
  entityName: string,
  entityIds: string[],
  deletedBy: string,
  reason?: string
): Promise<void> {
  const config = await getRetentionConfig(entityName);
  const retentionDays = config?.soft_delete_days ?? 90;

  for (const entityId of entityIds) {
    await logRetentionAction({
      entityName,
      entityId,
      action: "SOFT_DELETED",
      deletedAt: new Date(),
      purgedAt: null,
      retentionDays,
      metadata: {
        reason: reason || "Bulk deleted via application",
        logged_from_existing_flow: true,
      },
      deletedBy,
    });
  }
}
