import express from "express";
import {
  createTemplateController,
  updateTemplateController,
  getTemplatesController,
  deleteTemplateController,
  generateDocumentController,
  signDocumentController,
  getDocumentsController,
  downloadDocumentController,
  autoGenerateController,
  getExpiringController,
  exportDataController,
} from "../controllers/document-controller.js";
import {
  authenticateAccount,
  authorizeAccountPermissions,
} from "../middleware/account-auth-middleware.js";
import {
  validateCreateTemplate,
  validateUpdateTemplate,
  validateGenerateDocument,
  validateDocumentId,
  validateStudentId,
  validateSignatureUpload,
  validateDocumentQuery,
} from "../middleware/validators/document-validators.js";
import auditLogMiddleware from "../middleware/auditLogMiddleware.js";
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
  auditLogMiddleware,
  createTemplateController
);

// Get all document templates
documentRoutes.get(
  "/templates",
  authenticateAccount,
  authorizeAccountPermissions(["READ_DOCUMENT_TEMPLATE"]),
  getTemplatesController
);

// Update document template
documentRoutes.put(
  "/templates/:id",
  authenticateAccount,
  authorizeAccountPermissions(["UPDATE_DOCUMENT_TEMPLATE"]),
  validateDocumentId,
  validateUpdateTemplate,
  auditLogMiddleware,
  updateTemplateController
);

// Delete document template
documentRoutes.delete(
  "/templates/:id",
  authenticateAccount,
  authorizeAccountPermissions(["DELETE_DOCUMENT_TEMPLATE"]),
  validateDocumentId,
  auditLogMiddleware,
  deleteTemplateController
);

/**
 * Student Document Routes
 */

// Generate student document
documentRoutes.post(
  "/generate",
  authenticateAccount,
  authorizeAccountPermissions(["CREATE_STUDENT_DOCUMENT"]),
  validateGenerateDocument,
  auditLogMiddleware,
  generateDocumentController
);

// Sign student document
documentRoutes.post(
  "/:id/sign",
  authenticateAccount,
  authorizeAccountPermissions(["UPDATE_STUDENT_DOCUMENT"]),
  validateDocumentId,
  validateSignatureUpload,
  auditLogMiddleware,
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

// Download document
documentRoutes.get(
  "/:id/download",
  authenticateAccount,
  authorizeAccountPermissions(["READ_STUDENT_DOCUMENT"]),
  validateDocumentId,
  downloadDocumentController
);

// Auto-generate documents for student
documentRoutes.post(
  "/auto-generate/:studentId",
  authenticateAccount,
  authorizeAccountPermissions(["CREATE_STUDENT_DOCUMENT"]),
  validateStudentId,
  auditLogMiddleware,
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
  exportDataController
);

export default documentRoutes;
