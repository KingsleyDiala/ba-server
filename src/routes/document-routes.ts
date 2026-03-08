import express from "express";
import {
  createTemplateController,
  updateTemplateController,
  getTemplatesController,
  deleteTemplateController,
  disableTemplateController,
  reactivateTemplateController,
  previewTemplateController,
  generateDocumentController,
  signDocumentController,
  getDocumentsController,
  downloadDocumentController,
  autoGenerateController,
  getExpiringController,
  exportDataController,
  getTemplateDependenciesController,
  bulkUpdateStatusController,
  bulkAssignBranchesController,
  getTemplateByIdController,
} from "../controllers/document-controller.js";
import {
  updateDocumentLayoutConfig,
  getDocumentLayoutConfig,
  getDocumentLayoutDefaults,
} from "../controllers/document-layout-controller.js";
import {
  getBulkRegenerationPreviewController,
  startBulkRegenerationController,
  getBulkRegenerationStatusController,
  cancelBulkRegenerationController,
} from "../controllers/fahrschule/bulk-regeneration-controller.js";
import {
  authenticateAccount,
  authorizeAccountPermissions,
  requireDocumentOwnerOrPermission,
} from "../middleware/account-auth-middleware.js";
import {
  validateCreateTemplate,
  validateUpdateTemplate,
  validateDocumentId,
  validateStudentId,
  validateSignatureUpload,
  validateDocumentQuery,
  validatePreviewTemplate,
  validateAutoGenerate,
  validateGenerateDocumentByType,
  validateGenerateDocumentParams,
} from "../middleware/validators/document-validators.js";
import auditLogMiddleware, { auditAction } from "../middleware/auditLogMiddleware.js";
import fileUpload from "express-fileupload";

const documentRoutes = express.Router();

// Enable file upload middleware
documentRoutes.use(fileUpload());

/**
 * Document Template Routes
 */

// Create document template
documentRoutes.post(
  "/templates",
  authenticateAccount,
  authorizeAccountPermissions(["CREATE_DOCUMENT_TEMPLATE"]),
  validateCreateTemplate,
  auditLogMiddleware("DocumentTemplate"),
  createTemplateController
);

// Get all document templates
documentRoutes.get(
  "/templates",
  authenticateAccount,
  authorizeAccountPermissions(["READ_DOCUMENT_TEMPLATE"]),
  getTemplatesController
);

// Get template creation dependencies
documentRoutes.get(
  "/templates/dependencies",
  authenticateAccount,
  authorizeAccountPermissions(["READ_DOCUMENT_TEMPLATE"]),
  getTemplateDependenciesController
);

/**
 * Bulk Document Template Operations
 */

// Bulk update template status
documentRoutes.patch(
  "/templates/bulk/status",
  authenticateAccount,
  authorizeAccountPermissions(["UPDATE_DOCUMENT_TEMPLATE"]),
  auditAction("DocumentTemplate", "BULK_STATUS_UPDATE"),
  bulkUpdateStatusController
);

// Bulk assign branches to templates
documentRoutes.patch(
  "/templates/bulk/assign-branches",
  authenticateAccount,
  authorizeAccountPermissions(["UPDATE_DOCUMENT_TEMPLATE"]),
  auditAction("DocumentTemplate", "BULK_ASSIGN_BRANCHES"),
  bulkAssignBranchesController
);

/**
 * Bulk Document Regeneration Routes
 */

// Get bulk regeneration preview
documentRoutes.post(
  "/templates/:id/bulk-regeneration/preview",
  authenticateAccount,
  authorizeAccountPermissions(["UPDATE_STUDENT_DOCUMENT"]),
  getBulkRegenerationPreviewController
);

// Start bulk regeneration job
documentRoutes.post(
  "/templates/:id/bulk-regeneration/start",
  authenticateAccount,
  authorizeAccountPermissions(["UPDATE_STUDENT_DOCUMENT"]),
  auditAction("BulkRegenerationJob", "START"),
  startBulkRegenerationController
);

// Get bulk regeneration job status
documentRoutes.get(
  "/bulk-regeneration/:jobId/status",
  authenticateAccount,
  authorizeAccountPermissions(["READ_STUDENT_DOCUMENT"]),
  getBulkRegenerationStatusController
);

// Cancel bulk regeneration job
documentRoutes.post(
  "/bulk-regeneration/:jobId/cancel",
  authenticateAccount,
  authorizeAccountPermissions(["UPDATE_STUDENT_DOCUMENT"]),
  auditAction("BulkRegenerationJob", "CANCEL"),
  cancelBulkRegenerationController
);

// Get single document template
documentRoutes.get(
  "/templates/:id",
  authenticateAccount,
  authorizeAccountPermissions(["READ_DOCUMENT_TEMPLATE"]),
  validateDocumentId,
  getTemplateByIdController
);

// Update document template
documentRoutes.patch(
  "/templates/:id",
  authenticateAccount,
  authorizeAccountPermissions(["UPDATE_DOCUMENT_TEMPLATE"]),
  validateDocumentId,
  validateUpdateTemplate,
  auditLogMiddleware("DocumentTemplate"),
  updateTemplateController
);

// Disable document template
documentRoutes.patch(
  "/templates/:id/disable",
  authenticateAccount,
  authorizeAccountPermissions(["UPDATE_DOCUMENT_TEMPLATE"]),
  validateDocumentId,
  auditAction("DocumentTemplate", "DISABLE"),
  disableTemplateController
);

// Reactivate document template
documentRoutes.patch(
  "/templates/:id/reactivate",
  authenticateAccount,
  authorizeAccountPermissions(["UPDATE_DOCUMENT_TEMPLATE"]),
  validateDocumentId,
  auditAction("DocumentTemplate", "REACTIVATE"),
  reactivateTemplateController
);

// Preview document template
documentRoutes.post(
  "/templates/:id/preview",
  authenticateAccount,
  authorizeAccountPermissions(["READ_DOCUMENT_TEMPLATE"]),
  validatePreviewTemplate,
  auditAction("DocumentTemplate", "PREVIEW"),
  previewTemplateController
);

// Delete document template
documentRoutes.delete(
  "/templates/:id",
  authenticateAccount,
  authorizeAccountPermissions(["DELETE_DOCUMENT_TEMPLATE"]),
  validateDocumentId,
  auditAction("DocumentTemplate", "DELETE"),
  deleteTemplateController
);

/**
 * Student Document Routes
 */

// Generate student document
documentRoutes.post(
  "/generate/:documentType/:studentId",
  authenticateAccount,
  authorizeAccountPermissions(["CREATE_STUDENT_DOCUMENT"]),
  validateGenerateDocumentParams,
  validateGenerateDocumentByType,
  auditLogMiddleware("StudentDocument"),
  generateDocumentController
);

// Sign student document
documentRoutes.post(
  "/:id/sign",
  authenticateAccount,
  authorizeAccountPermissions(["UPDATE_STUDENT_DOCUMENT"]),
  validateDocumentId,
  validateSignatureUpload,
  auditLogMiddleware("StudentDocument"),
  signDocumentController
);

// Get all student documents
documentRoutes.get(
  "/",
  authenticateAccount,
  authorizeAccountPermissions(["READ_STUDENT_DOCUMENT"]),
  validateDocumentQuery,
  getDocumentsController
);

// Download document (students can download their own, others need READ_STUDENT_DOCUMENT)
documentRoutes.get(
  "/:id/download",
  authenticateAccount,
  requireDocumentOwnerOrPermission("id", "READ_STUDENT_DOCUMENT"),
  validateDocumentId,
  auditLogMiddleware("StudentDocument"),
  downloadDocumentController
);

// Auto-generate documents for student
documentRoutes.post(
  "/auto-generate/:studentId",
  authenticateAccount,
  authorizeAccountPermissions(["CREATE_STUDENT_DOCUMENT"]),
  validateStudentId,
  validateAutoGenerate,
  auditLogMiddleware("StudentDocument"),
  autoGenerateController
);

// Get expiring documents
documentRoutes.get(
  "/expiring",
  authenticateAccount,
  authorizeAccountPermissions(["READ_STUDENT_DOCUMENT"]),
  getExpiringController
);

// Export student document data
documentRoutes.get(
  "/export/:studentId",
  authenticateAccount,
  authorizeAccountPermissions(["READ_STUDENT_DOCUMENT"]),
  validateStudentId,
  auditLogMiddleware("StudentDocument"),
  exportDataController
);

/**
 * Document Layout Configuration Routes
 */

// Get default layout configuration options
documentRoutes.get(
  "/layout-config/defaults",
  authenticateAccount,
  authorizeAccountPermissions(["READ_DOCUMENT_TEMPLATE"]),
  getDocumentLayoutDefaults
);

// Update the global document layout configuration
documentRoutes.patch(
  "/layout-config",
  authenticateAccount,
  authorizeAccountPermissions(["UPDATE_DOCUMENT_TEMPLATE"]),
  auditLogMiddleware("DocumentLayoutConfiguration"),
  updateDocumentLayoutConfig
);

// Get the global document layout configuration
documentRoutes.get(
  "/layout-config",
  authenticateAccount,
  authorizeAccountPermissions(["READ_DOCUMENT_TEMPLATE"]),
  getDocumentLayoutConfig
);

export default documentRoutes;
