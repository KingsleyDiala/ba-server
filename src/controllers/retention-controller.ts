import expressAsyncHandler from "express-async-handler";
import { Request, Response } from "express";
import {
  getAllRetentionConfigs,
  getAllRetentionConfigsWithStats,
  getRetentionConfig,
  getRetentionConfigWithStats,
  updateRetentionConfig,
  getRetentionConfigHistory,
  placeHold,
  releaseHold,
  getAllHolds,
} from "../services/db/retention/retention-config-service.js";
import {
  smartDelete,
  smartDeleteMany,
  restoreEntity,
  previewDeletion,
} from "../services/db/retention/deletion-service.js";
import {
  triggerDataRetentionCleanup,
  previewDataRetentionCleanup,
  getDataRetentionCleanupJobStatus,
} from "../jobs/data-retention-cleanup.js";
import prisma from "../prismaClient.js";
import {
  getLanguageFromReq,
  createResponseMessages,
} from "../utils/response-translation-helper.js";

// Extended Request interface for authenticated requests
interface AuthenticatedRequest extends Request {
  account?: {
    id: string;
    email: string;
    entity_type: string;
    entity_id: string;
  };
}

// ============================================================================
// Retention Configuration Endpoints
// ============================================================================

/**
 * Get all retention configurations
 * GET /api/v1/admin/retention-configs
 */
const getRetentionConfigs = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const { withStats } = req.query;

  const configs =
    withStats === "true" ? await getAllRetentionConfigsWithStats() : await getAllRetentionConfigs();

  res.status(200).json({
    success: true,
    message: rm.retention.configsRetrieved(),
    data: configs,
  });
});

/**
 * Get retention configuration for a specific entity
 * GET /api/v1/admin/retention-configs/:entityName
 */
const getRetentionConfigByEntity = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const { entityName } = req.params;
  const { withStats } = req.query;

  const config =
    withStats === "true"
      ? await getRetentionConfigWithStats(entityName)
      : await getRetentionConfig(entityName);

  if (!config) {
    res.status(404).json({
      success: false,
      message: rm.retention.configNotFound(),
    });
    return;
  }

  res.status(200).json({
    success: true,
    message: rm.retention.configRetrieved(),
    data: config,
  });
});

/**
 * Update retention configuration for an entity
 * PUT /api/v1/admin/retention-configs/:entityName
 */
const updateRetentionConfigHandler = expressAsyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { entityName } = req.params;
    const accountId = req.account?.id;

    if (!accountId) {
      res.status(401).json({
        success: false,
        message: rm.error.unauthorized(),
      });
      return;
    }

    const {
      soft_delete_days,
      archive_days,
      allow_hard_delete,
      requires_anonymization,
      delete_permission,
    } = req.body;

    const updatedConfig = await updateRetentionConfig(
      entityName,
      {
        soft_delete_days,
        archive_days,
        allow_hard_delete,
        requires_anonymization,
        delete_permission,
      },
      accountId
    );

    res.status(200).json({
      success: true,
      message: rm.retention.configUpdated(),
      data: updatedConfig,
    });
  }
);

/**
 * Get retention configuration change history
 * GET /api/v1/admin/retention/configs/:entityName/history
 */
const getRetentionConfigHistoryHandler = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { entityName } = req.params;
    const { limit = "50", offset = "0" } = req.query;

    const history = await getRetentionConfigHistory(
      entityName,
      parseInt(limit as string),
      parseInt(offset as string)
    );

    res.status(200).json({
      success: true,
      message: rm.retention.configHistoryRetrieved(),
      data: history,
    });
  }
);

// ============================================================================
// Deletion Endpoints
// ============================================================================

/**
 * Preview what would happen if an entity is deleted
 * GET /api/v1/admin/retention/preview/:entityName/:entityId
 */
const previewEntityDeletion = expressAsyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { entityName, entityId } = req.params;
    const accountId = req.account?.id;

    if (!accountId) {
      res.status(401).json({
        success: false,
        message: rm.error.unauthorized(),
      });
      return;
    }

    const preview = await previewDeletion(entityName, entityId, accountId);

    res.status(200).json({
      success: true,
      message: rm.retention.deletionPreviewRetrieved(),
      data: preview,
    });
  }
);

/**
 * Smart delete an entity
 * DELETE /api/v1/admin/retention/:entityName/:entityId
 */
const deleteEntity = expressAsyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const { entityName, entityId } = req.params;
  const { reason, forceSoftDelete } = req.body;
  const accountId = req.account?.id;

  if (!accountId) {
    res.status(401).json({
      success: false,
      message: rm.error.unauthorized(),
    });
    return;
  }

  const result = await smartDelete(entityName, entityId, accountId, {
    reason,
    forceSoftDelete: forceSoftDelete === true,
  });

  res.status(200).json({
    success: true,
    message:
      result.action === "HARD_DELETED"
        ? rm.retention.entityHardDeleted()
        : rm.retention.entitySoftDeleted(),
    data: result,
  });
});

/**
 * Smart delete multiple entities
 * DELETE /api/v1/admin/retention/:entityName
 */
const deleteEntities = expressAsyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const { entityName } = req.params;
  const { ids, reason, forceSoftDelete } = req.body;
  const accountId = req.account?.id;

  if (!accountId) {
    res.status(401).json({
      success: false,
      message: rm.error.unauthorized(),
    });
    return;
  }

  if (!Array.isArray(ids) || ids.length === 0) {
    res.status(400).json({
      success: false,
      message: rm.error.validation.idsRequired(),
    });
    return;
  }

  const results = await smartDeleteMany(entityName, ids, accountId, {
    reason,
    forceSoftDelete: forceSoftDelete === true,
  });

  const hardDeleted = results.filter(r => r.action === "HARD_DELETED").length;
  const softDeleted = results.filter(r => r.action === "SOFT_DELETED").length;
  const blocked = results.filter(r => r.action === "BLOCKED").length;

  res.status(200).json({
    success: true,
    message: rm.retention.entitiesDeleted({ hardDeleted, softDeleted, blocked }),
    data: {
      summary: { hardDeleted, softDeleted, blocked },
      results,
    },
  });
});

/**
 * Restore a soft-deleted entity
 * POST /api/v1/admin/retention/:entityName/:entityId/restore
 */
const restoreEntityHandler = expressAsyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { entityName, entityId } = req.params;
    const accountId = req.account?.id;

    if (!accountId) {
      res.status(401).json({
        success: false,
        message: rm.error.unauthorized(),
      });
      return;
    }

    await restoreEntity(entityName, entityId, accountId);

    res.status(200).json({
      success: true,
      message: rm.retention.entityRestored(),
    });
  }
);

// ============================================================================
// Cleanup Job Endpoints
// ============================================================================

/**
 * Get cleanup job status
 * GET /api/v1/admin/retention/cleanup/status
 */
const getCleanupStatus = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const status = getDataRetentionCleanupJobStatus();

  res.status(200).json({
    success: true,
    message: rm.retention.cleanupStatusRetrieved(),
    data: status,
  });
});

/**
 * Preview cleanup - show what would be deleted
 * GET /api/v1/admin/retention/cleanup/preview
 */
const previewCleanup = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const preview = await previewDataRetentionCleanup();

  const totalPending = preview.reduce((sum, p) => sum + p.pendingCount, 0);

  res.status(200).json({
    success: true,
    message: rm.retention.cleanupPreviewRetrieved(),
    data: {
      totalPending,
      entities: preview,
    },
  });
});

/**
 * Manually trigger cleanup
 * POST /api/v1/admin/retention/cleanup/run
 */
const triggerCleanup = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const result = await triggerDataRetentionCleanup();

  res.status(200).json({
    success: true,
    message: rm.retention.cleanupCompleted(),
    data: result,
  });
});

// ============================================================================
// Retention Logs Endpoints
// ============================================================================

/**
 * Get retention logs
 * GET /api/v1/admin/retention/logs
 */
const getRetentionLogs = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const { entityName, action, limit = "50", offset = "0", startDate, endDate } = req.query;

  const where: any = {};

  if (entityName) {
    where.entity_name = entityName;
  }

  if (action) {
    where.action = action;
  }

  if (startDate || endDate) {
    where.created_at = {};
    if (startDate) {
      where.created_at.gte = new Date(startDate as string);
    }
    if (endDate) {
      where.created_at.lte = new Date(endDate as string);
    }
  }

  const [logs, total] = await Promise.all([
    prisma.dataRetentionLog.findMany({
      where,
      orderBy: { created_at: "desc" },
      take: parseInt(limit as string),
      skip: parseInt(offset as string),
    }),
    prisma.dataRetentionLog.count({ where }),
  ]);

  res.status(200).json({
    success: true,
    message: rm.retention.logsRetrieved(),
    data: {
      logs,
      pagination: {
        total,
        limit: parseInt(limit as string),
        offset: parseInt(offset as string),
      },
    },
  });
});

/**
 * Get retention log statistics
 * GET /api/v1/admin/retention/logs/stats
 */
const getRetentionLogStats = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const { days = "30" } = req.query;
  const daysAgo = new Date();
  daysAgo.setDate(daysAgo.getDate() - parseInt(days as string));

  // Get counts by action type
  const actionCounts = await prisma.dataRetentionLog.groupBy({
    by: ["action"],
    where: {
      created_at: { gte: daysAgo },
    },
    _count: { id: true },
  });

  // Get counts by entity type
  const entityCounts = await prisma.dataRetentionLog.groupBy({
    by: ["entity_name"],
    where: {
      created_at: { gte: daysAgo },
    },
    _count: { id: true },
  });

  // Get total pending (soft-deleted but not purged)
  const pendingCount = await prisma.dataRetentionLog.count({
    where: {
      purged_at: null,
      action: { in: ["SOFT_DELETED", "ANONYMIZED"] },
    },
  });

  res.status(200).json({
    success: true,
    message: rm.retention.logStatsRetrieved(),
    data: {
      period: { days: parseInt(days as string), since: daysAgo },
      byAction: Object.fromEntries(actionCounts.map(a => [a.action, a._count.id])),
      byEntity: Object.fromEntries(entityCounts.map(e => [e.entity_name, e._count.id])),
      pendingDeletion: pendingCount,
    },
  });
});

// ============================================================================
// Legal Hold Endpoints
// ============================================================================

/**
 * Get holds (active or all)
 * GET /api/v1/admin/retention/holds
 */
const getHoldsHandler = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const { entityName, includeReleased } = req.query;

  const holds = await getAllHolds({
    entity_name: entityName as string | undefined,
    include_released: includeReleased === "true",
  });

  res.status(200).json({
    success: true,
    message: rm.retention.holdsRetrieved(),
    data: holds,
  });
});

/**
 * Place a legal hold
 * POST /api/v1/admin/retention/holds
 */
const placeHoldHandler = expressAsyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const accountId = req.account?.id;

  if (!accountId) {
    res.status(401).json({
      success: false,
      message: rm.error.unauthorized(),
    });
    return;
  }

  const { entity_name, entity_id, reason, notes } = req.body;

  if (!entity_name || !reason) {
    res.status(400).json({
      success: false,
      message: rm.retention.holdMissingFields(),
    });
    return;
  }

  const hold = await placeHold({
    entity_name,
    entity_id: entity_id || null,
    reason,
    notes,
    placed_by: accountId,
  });

  res.status(201).json({
    success: true,
    message: rm.retention.holdPlaced(),
    data: hold,
  });
});

/**
 * Release a legal hold
 * POST /api/v1/admin/retention/holds/:holdId/release
 */
const releaseHoldHandler = expressAsyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const accountId = req.account?.id;

  if (!accountId) {
    res.status(401).json({
      success: false,
      message: rm.error.unauthorized(),
    });
    return;
  }

  const { holdId } = req.params;

  const hold = await releaseHold(holdId, accountId);

  res.status(200).json({
    success: true,
    message: rm.retention.holdReleased(),
    data: hold,
  });
});

export {
  // Config endpoints
  getRetentionConfigs,
  getRetentionConfigByEntity,
  updateRetentionConfigHandler,
  getRetentionConfigHistoryHandler,
  // Deletion endpoints
  previewEntityDeletion,
  deleteEntity,
  deleteEntities,
  restoreEntityHandler,
  // Cleanup job endpoints
  getCleanupStatus,
  previewCleanup,
  triggerCleanup,
  // Log endpoints
  getRetentionLogs,
  getRetentionLogStats,
  // Hold endpoints
  getHoldsHandler,
  placeHoldHandler,
  releaseHoldHandler,
};
