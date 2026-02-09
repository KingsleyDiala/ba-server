import express from "express";
import {
  getRetentionConfigs,
  getRetentionConfigByEntity,
  updateRetentionConfigHandler,
  getRetentionConfigHistoryHandler,
  previewEntityDeletion,
  deleteEntity,
  deleteEntities,
  restoreEntityHandler,
  getCleanupStatus,
  previewCleanup,
  triggerCleanup,
  getRetentionLogs,
  getRetentionLogStats,
  getHoldsHandler,
  placeHoldHandler,
  releaseHoldHandler,
} from "@/controllers/retention-controller.js";
import { authenticateAccount, requireRoles } from "@/middleware/account-auth-middleware.js";

const router = express.Router();

// All retention management routes require authentication
router.use(authenticateAccount);

// All retention management routes require SUPER_ADMIN, OWNER, or ADMIN role
router.use(requireRoles(["SUPER_ADMIN", "OWNER", "ADMIN"]));

// ============================================================================
// Retention Configuration Routes
// ============================================================================

// Get all retention configurations
// GET /api/v1/admin/retention/configs
// Query: ?withStats=true to include pending counts
router.get("/configs", getRetentionConfigs);

// Get retention configuration for a specific entity
// GET /api/v1/admin/retention/configs/:entityName
// Query: ?withStats=true to include pending counts
router.get("/configs/:entityName", getRetentionConfigByEntity);

// Update retention configuration for an entity
// PUT /api/v1/admin/retention/configs/:entityName
// Body: { soft_delete_days, archive_days, allow_hard_delete, requires_anonymization, delete_permission }
router.put("/configs/:entityName", updateRetentionConfigHandler);

// Get retention configuration change history
// GET /api/v1/admin/retention/configs/:entityName/history
// Query: ?limit=50&offset=0
router.get("/configs/:entityName/history", getRetentionConfigHistoryHandler);

// ============================================================================
// Entity Deletion Routes
// ============================================================================

// Preview what would happen if an entity is deleted
// GET /api/v1/admin/retention/preview/:entityName/:entityId
router.get("/preview/:entityName/:entityId", previewEntityDeletion);

// Smart delete a single entity
// DELETE /api/v1/admin/retention/:entityName/:entityId
// Body: { reason?, forceSoftDelete? }
router.delete("/:entityName/:entityId", deleteEntity);

// Smart delete multiple entities
// DELETE /api/v1/admin/retention/:entityName
// Body: { ids: string[], reason?, forceSoftDelete? }
router.delete("/:entityName", deleteEntities);

// Restore a soft-deleted entity
// POST /api/v1/admin/retention/:entityName/:entityId/restore
router.post("/:entityName/:entityId/restore", restoreEntityHandler);

// ============================================================================
// Cleanup Job Routes
// ============================================================================

// Get cleanup job status
// GET /api/v1/admin/retention/cleanup/status
router.get("/cleanup/status", getCleanupStatus);

// Preview what would be cleaned up (dry run)
// GET /api/v1/admin/retention/cleanup/preview
router.get("/cleanup/preview", previewCleanup);

// Manually trigger cleanup job
// POST /api/v1/admin/retention/cleanup/run
router.post("/cleanup/run", triggerCleanup);

// ============================================================================
// Retention Log Routes
// ============================================================================

// Get retention logs with filtering
// GET /api/v1/admin/retention/logs
// Query: ?entityName=User&action=SOFT_DELETED&limit=50&offset=0&startDate=2024-01-01&endDate=2024-12-31
router.get("/logs", getRetentionLogs);

// Get retention log statistics
// GET /api/v1/admin/retention/logs/stats
// Query: ?days=30
router.get("/logs/stats", getRetentionLogStats);

// ============================================================================
// Legal Hold Routes
// ============================================================================

// Get holds (active by default, or all with ?includeReleased=true)
// GET /api/v1/admin/retention/holds
// Query: ?entityName=User&includeReleased=true
router.get("/holds", getHoldsHandler);

// Place a legal hold on an entity or entity type
// POST /api/v1/admin/retention/holds
// Body: { entity_name, entity_id?, reason, notes? }
router.post("/holds", placeHoldHandler);

// Release a legal hold
// POST /api/v1/admin/retention/holds/:holdId/release
router.post("/holds/:holdId/release", releaseHoldHandler);

export default router;
