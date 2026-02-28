import { Router } from "express";
import fileUpload from "express-fileupload";
import {
  uploadFileController,
  updateFileController,
  getFileController,
  listFilesController,
  deleteFileController,
  downloadFileController,
  getSignedFileUrlController,
} from "@/controllers/fahrschule/files-controller.js";
import {
  validateUpdateFile,
  validateUploadFile,
  validateDeleteFiles,
} from "@/middleware/validators/fahrschule/file-upload-validation-middleware.js";
import { authenticateAccount, requirePermissions } from "@/middleware/account-auth-middleware.js";
import { getFileAnalyticsController } from "@/controllers/fahrschule/file-analytics-controller.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const fileUploadRouter = Router();

// Enable file upload middleware
fileUploadRouter.use(fileUpload());

// POST /api/fahrschule/upload-file
fileUploadRouter.post(
  "/upload",
  authenticateAccount,
  requirePermissions("CREATE_DOCUMENTS"),
  validateUploadFile,
  auditLogMiddleware("File"),
  uploadFileController
);

// PUT /api/fahrschule/update-file/:id
fileUploadRouter.patch(
  "/upload/:id",
  authenticateAccount,
  requirePermissions("UPDATE_DOCUMENTS"),
  validateUpdateFile,
  auditLogMiddleware("File"),
  updateFileController
);

// GET /api/fahrschule/files
fileUploadRouter.get(
  "/",
  authenticateAccount,
  requirePermissions("READ_DOCUMENTS"),
  listFilesController
);

// GET /api/fahrschule/analytics - Must come before /:fileId to prevent the parameter route from matching /analytics
fileUploadRouter.get(
  "/analytics",
  authenticateAccount,
  requirePermissions("READ_DOCUMENTS"),
  getFileAnalyticsController
);

// Route to get a signed URL for a private file - Must come before /:fileId to prevent the parameter route from matching /signed-url paths
fileUploadRouter.get(
  "/signed-url/:fileId",
  authenticateAccount,
  requirePermissions("READ_DOCUMENTS"),
  getSignedFileUrlController
);

// Route to download a file directly (force download with proper headers) - Must come before /:fileId
fileUploadRouter.get(
  "/download/:fileId",
  authenticateAccount,
  requirePermissions("READ_DOCUMENTS"),
  downloadFileController
);

// GET /api/fahrschule/files/:fileId - Parameterized routes should come last
fileUploadRouter.get(
  "/:fileId",
  authenticateAccount,
  requirePermissions("READ_DOCUMENTS"),
  getFileController
);

// DELETE /api/fahrschule/files
fileUploadRouter.delete(
  "/",
  authenticateAccount,
  requirePermissions("DELETE_DOCUMENTS"),
  validateDeleteFiles,
  auditLogMiddleware("File"),
  deleteFileController
); // For multiple deletions via body or query

// DELETE /api/fahrschule/files/:fileId - Parameterized routes should come last
fileUploadRouter.delete(
  "/:fileId",
  authenticateAccount,
  requirePermissions("DELETE_DOCUMENTS"),
  validateDeleteFiles,
  auditLogMiddleware("File"),
  deleteFileController
); // For single deletion

export default fileUploadRouter;
