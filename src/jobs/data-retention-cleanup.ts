import { ScheduledTask } from "node-cron";
import { subDays } from "date-fns";
import prisma from "../prismaClient.js";
import {
  JobConfig,
  DEFAULT_TIMEZONE,
  SYSTEM_ACCOUNT_ID,
  scheduleJob,
  executeJob,
  stopJob,
  getJobStatus,
  logJob,
  logJobError,
} from "./job-utils.js";
import {
  getAllRetentionConfigs,
  isEntityOnHold,
} from "../services/db/retention/retention-config-service.js";
import { anonymizeEntity } from "../services/db/retention/deletion-service.js";

// =============================================================================
// Configuration
// =============================================================================

const config: JobConfig = {
  name: "data-retention-cleanup",
  // Run at midnight every day
  schedule: "0 0 * * *",
  scheduleDescription: "Every day at midnight",
  timezone: DEFAULT_TIMEZONE,
  entity: "DataRetentionConfig",
};

// =============================================================================
// Types
// =============================================================================

interface CleanupStats {
  entity: string;
  archived: number;
  anonymized: number;
  purged: number;
  skipped: number;
  errors: number;
}

interface CleanupResult {
  totalArchived: number;
  totalAnonymized: number;
  totalPurged: number;
  totalSkipped: number;
  totalErrors: number;
  entityStats: CleanupStats[];
  // Index signature to satisfy Record<string, unknown> constraint
  [key: string]: unknown;
}

// =============================================================================
// Core Cleanup Logic
// =============================================================================

/**
 * Process cleanup for a single entity type
 */
async function cleanupEntityType(
  entityName: string,
  softDeleteDays: number,
  minRetentionDays: number,
  requiresAnonymization: boolean,
  archiveDays: number | null
): Promise<CleanupStats> {
  const stats: CleanupStats = {
    entity: entityName,
    archived: 0,
    anonymized: 0,
    purged: 0,
    skipped: 0,
    errors: 0,
  };

  // Calculate cutoff date - records soft-deleted before this date can be purged
  const softDeleteCutoff = subDays(new Date(), softDeleteDays);

  // Also check minimum retention period (legal requirement)
  const minRetentionCutoff = subDays(new Date(), minRetentionDays);

  // Use the more restrictive (later) date
  const effectiveCutoff = minRetentionDays > softDeleteDays ? minRetentionCutoff : softDeleteCutoff;

  // Archive step: mark records past archive_days but not yet past soft_delete_days
  if (archiveDays !== null && archiveDays < softDeleteDays) {
    const archiveCutoff = subDays(new Date(), archiveDays);

    const recordsToArchive = await prisma.dataRetentionLog.findMany({
      where: {
        entity_name: entityName,
        action: "SOFT_DELETED", // Only archive soft-deleted records, not already archived
        purged_at: null,
        deleted_at: {
          lt: archiveCutoff,
          gte: effectiveCutoff, // Not yet ready for hard delete
        },
      },
    });

    for (const record of recordsToArchive) {
      try {
        // Mark the entity as archived if the model supports archived_at
        const modelName = getModelName(entityName);
        const model = (prisma as any)[modelName];

        if (model) {
          const existingRecord = await model.findUnique({
            where: { id: record.entity_id },
            select: { id: true, deleted_at: true },
          });

          if (existingRecord && existingRecord.deleted_at) {
            // Try to set archived_at on the entity if the field exists
            try {
              await model.update({
                where: { id: record.entity_id },
                data: { archived_at: new Date() },
              });
            } catch {
              // Model may not have archived_at field - that's OK
            }
          }
        }

        // Update retention log to ARCHIVED
        await prisma.dataRetentionLog.update({
          where: { id: record.id },
          data: {
            action: "ARCHIVED",
            metadata: {
              ...((record.metadata as object) || {}),
              archived_by_job: true,
              archived_after_days: archiveDays,
            },
          },
        });

        stats.archived++;
      } catch (error) {
        logJobError(
          config.name,
          `Failed to archive ${entityName} record ${record.entity_id}`,
          error
        );
        stats.errors++;
      }
    }
  }

  // Find records that are soft-deleted/archived and past the retention period
  // These are tracked in the retention log
  const recordsToProcess = await prisma.dataRetentionLog.findMany({
    where: {
      entity_name: entityName,
      action: { in: ["SOFT_DELETED", "ANONYMIZED", "ARCHIVED"] },
      purged_at: null, // Not yet purged
      deleted_at: {
        lt: effectiveCutoff,
      },
    },
  });

  for (const record of recordsToProcess) {
    try {
      // Check legal holds before processing
      const onHold = await isEntityOnHold(entityName, record.entity_id);
      if (onHold) {
        stats.skipped++;
        continue;
      }

      // Check if record still exists (it might have been manually restored)
      const modelName = getModelName(entityName);
      const model = (prisma as any)[modelName];

      if (!model) {
        logJobError(config.name, `Unknown model: ${entityName}`);
        stats.errors++;
        continue;
      }

      const existingRecord = await model.findUnique({
        where: { id: record.entity_id },
        select: { id: true, deleted_at: true },
      });

      // If record doesn't exist or was restored, skip
      if (!existingRecord || !existingRecord.deleted_at) {
        stats.skipped++;
        continue;
      }

      // Anonymize if required and not already anonymized
      if (requiresAnonymization && record.action !== "ANONYMIZED") {
        await anonymizeEntity(entityName, record.entity_id, SYSTEM_ACCOUNT_ID);
        stats.anonymized++;

        // Update the log to mark as anonymized
        await prisma.dataRetentionLog.update({
          where: { id: record.id },
          data: { action: "ANONYMIZED" },
        });
      }

      // Permanently delete the record
      await model.delete({
        where: { id: record.entity_id },
      });

      stats.purged++;

      // Update the retention log
      await prisma.dataRetentionLog.update({
        where: { id: record.id },
        data: {
          action: "HARD_DELETED",
          purged_at: new Date(),
          metadata: {
            ...((record.metadata as object) || {}),
            purged_by_job: true,
            purged_after_days: softDeleteDays,
          },
        },
      });
    } catch (error) {
      logJobError(config.name, `Failed to process ${entityName} record ${record.entity_id}`, error);
      stats.errors++;
    }
  }

  return stats;
}

/**
 * Also cleanup orphaned soft-deleted records that weren't logged
 * This handles records that were soft-deleted before the retention system was implemented
 */
async function cleanupOrphanedRecords(entityName: string, softDeleteDays: number): Promise<number> {
  const modelName = getModelName(entityName);
  const model = (prisma as any)[modelName];

  if (!model) {
    return 0;
  }

  const cutoffDate = subDays(new Date(), softDeleteDays);

  // Find soft-deleted records that don't have a retention log entry
  try {
    const orphanedRecords = await model.findMany({
      where: {
        deleted_at: {
          lt: cutoffDate,
          not: null,
        },
      },
      select: { id: true },
    });

    let purgedCount = 0;

    for (const record of orphanedRecords) {
      // Check if there's a retention log for this record
      const hasLog = await prisma.dataRetentionLog.findFirst({
        where: {
          entity_name: entityName,
          entity_id: record.id,
        },
      });

      if (!hasLog) {
        // Create a log entry and delete
        await prisma.dataRetentionLog.create({
          data: {
            entity_name: entityName,
            entity_id: record.id,
            action: "HARD_DELETED",
            deleted_at: new Date(), // Unknown original delete date
            purged_at: new Date(),
            retention_days: softDeleteDays,
            metadata: {
              orphaned_record: true,
              purged_by_job: true,
            },
            deleted_by: SYSTEM_ACCOUNT_ID,
          },
        });

        await model.delete({
          where: { id: record.id },
        });

        purgedCount++;
      }
    }

    return purgedCount;
  } catch (error) {
    logJobError(config.name, `Failed to cleanup orphaned ${entityName} records`, error);
    return 0;
  }
}

/**
 * Main cleanup execution function
 */
async function runCleanup(): Promise<CleanupResult> {
  const result: CleanupResult = {
    totalArchived: 0,
    totalAnonymized: 0,
    totalPurged: 0,
    totalSkipped: 0,
    totalErrors: 0,
    entityStats: [],
  };

  // Get all retention configurations
  const configs = await getAllRetentionConfigs();

  for (const retentionConfig of configs) {
    logJob(config.name, `Processing ${retentionConfig.entity_name}...`);

    // Process logged records
    const stats = await cleanupEntityType(
      retentionConfig.entity_name,
      retentionConfig.soft_delete_days,
      retentionConfig.min_retention_days,
      retentionConfig.requires_anonymization,
      retentionConfig.archive_days
    );

    // Also cleanup orphaned records
    const orphanedPurged = await cleanupOrphanedRecords(
      retentionConfig.entity_name,
      retentionConfig.soft_delete_days
    );

    stats.purged += orphanedPurged;

    result.entityStats.push(stats);
    result.totalArchived += stats.archived;
    result.totalAnonymized += stats.anonymized;
    result.totalPurged += stats.purged;
    result.totalSkipped += stats.skipped;
    result.totalErrors += stats.errors;
  }

  return result;
}

// =============================================================================
// Utility Functions
// =============================================================================

/**
 * Convert entity name to Prisma model name (camelCase)
 */
function getModelName(entityName: string): string {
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

// =============================================================================
// Job Control
// =============================================================================

let scheduledTask: ScheduledTask | null = null;

/**
 * Start the data retention cleanup job
 */
export function startDataRetentionCleanupJob(): void {
  if (scheduledTask) {
    logJob(config.name, "Job is already running");
    return;
  }

  scheduledTask = scheduleJob(config, async () => {
    await executeJob(config, runCleanup, { auditOnlyIfChanged: true });
  });
}

/**
 * Stop the data retention cleanup job
 */
export function stopDataRetentionCleanupJob(): void {
  if (stopJob(config.name)) {
    scheduledTask = null;
  }
}

/**
 * Get the status of the data retention cleanup job
 */
export function getDataRetentionCleanupJobStatus() {
  return getJobStatus(config);
}

/**
 * Manually trigger the cleanup job (for admin use)
 */
export async function triggerDataRetentionCleanup(): Promise<CleanupResult> {
  logJob(config.name, "Manual trigger initiated");
  const result = await executeJob(config, runCleanup, { skipAuditLog: false });

  if (result.success && result.data) {
    return result.data;
  }

  throw new Error(result.error || "Cleanup job failed");
}

/**
 * Preview what would be cleaned up (dry run)
 */
export async function previewDataRetentionCleanup(): Promise<
  {
    entityName: string;
    pendingCount: number;
    cutoffDate: Date;
  }[]
> {
  const configs = await getAllRetentionConfigs();
  const previews: {
    entityName: string;
    pendingCount: number;
    cutoffDate: Date;
  }[] = [];

  for (const retentionConfig of configs) {
    const cutoffDate = subDays(new Date(), retentionConfig.soft_delete_days);

    const pendingCount = await prisma.dataRetentionLog.count({
      where: {
        entity_name: retentionConfig.entity_name,
        action: { in: ["SOFT_DELETED", "ANONYMIZED", "ARCHIVED"] },
        purged_at: null,
        deleted_at: {
          lt: cutoffDate,
        },
      },
    });

    previews.push({
      entityName: retentionConfig.entity_name,
      pendingCount,
      cutoffDate,
    });
  }

  return previews;
}
