import cron from "node-cron";
import prisma from "../prismaClient.js";
import { deleteFileService } from "../services/db/fahrschule/file-upload-service.js";
import { logger } from "../utils/logger.js";

/**
 * Registration Cleanup Job
 *
 * Runs daily at 3:00 AM. Performs two tasks:
 *
 * 1. Orphaned upload cleanup: Deletes files uploaded during abandoned registration
 *    forms (files with "registration-leads/" prefix not linked to any lead after 24h).
 *
 * 2. Rejected lead archival: Soft-deletes rejected leads older than 30 days
 *    by setting their deleted_at timestamp.
 *
 * Schedule: "0 3 * * *" = At 03:00 every day
 */

const SCHEDULE = "0 3 * * *";
const ORPHAN_THRESHOLD_HOURS = 24;
const REJECTED_ARCHIVE_DAYS = 30;

interface CleanupResult {
  orphanedDeleted: number;
  rejectedArchived: number;
  errors: number;
  durationMs: number;
}

async function executeCleanup(): Promise<CleanupResult> {
  const startTime = Date.now();
  let orphanedDeleted = 0;
  let errors = 0;

  const cutoff = new Date(Date.now() - ORPHAN_THRESHOLD_HOURS * 60 * 60 * 1000);

  // Find files with registration-leads/ prefix that are not linked to any lead
  const orphanedFiles = await prisma.file.findMany({
    where: {
      file_name: { startsWith: "registration-leads/" },
      created_at: { lt: cutoff },
      registration_lead_documents: { none: {} },
    },
    select: { id: true, file_name: true },
    take: 100, // Process in batches to avoid long-running operations
  });

  for (const file of orphanedFiles) {
    try {
      await deleteFileService(file.id);
      orphanedDeleted++;
    } catch (error) {
      errors++;
      logger.warn(
        `[RegistrationUploadCleanup] Failed to delete orphaned file ${file.id}: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  // 2. Archive rejected leads older than 30 days (soft-delete)
  const rejectedCutoff = new Date(Date.now() - REJECTED_ARCHIVE_DAYS * 24 * 60 * 60 * 1000);

  const archiveResult = await prisma.registrationLead.updateMany({
    where: {
      status: "REJECTED",
      reviewed_at: { lt: rejectedCutoff },
      deleted_at: null,
    },
    data: {
      deleted_at: new Date(),
    },
  });

  return {
    orphanedDeleted,
    rejectedArchived: archiveResult.count,
    errors,
    durationMs: Date.now() - startTime,
  };
}

export function startRegistrationUploadCleanupJob(): void {
  cron.schedule(
    SCHEDULE,
    async () => {
      try {
        logger.info("[RegistrationUploadCleanup] Starting daily cleanup");

        const result = await executeCleanup();

        if (result.orphanedDeleted > 0 || result.rejectedArchived > 0 || result.errors > 0) {
          logger.info("[RegistrationUploadCleanup] Cleanup completed", {
            orphanedDeleted: result.orphanedDeleted,
            rejectedArchived: result.rejectedArchived,
            errors: result.errors,
            durationMs: result.durationMs,
          });
        } else {
          logger.debug("[RegistrationUploadCleanup] Nothing to clean up");
        }
      } catch (error) {
        logger.error("[RegistrationUploadCleanup] Cleanup failed", error as Error);
      }
    },
    {
      scheduled: true,
      timezone: "Europe/Berlin",
      name: "registration-upload-cleanup",
    }
  );

  logger.debug("[RegistrationUploadCleanup] Cleanup job started");
}

export function stopRegistrationUploadCleanupJob(): void {
  const task = cron.getTasks().get("registration-upload-cleanup");
  if (task) {
    task.stop();
    logger.debug("[RegistrationUploadCleanup] Cleanup job stopped");
  }
}
