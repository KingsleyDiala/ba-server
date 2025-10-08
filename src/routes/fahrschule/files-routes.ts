import { Router } from "express";
import fileUpload from "express-fileupload";
import {
  uploadFileController,
  updateFileController,
  getFileController,
  listFilesController,
  deleteFileController,
  downloadFileController,
} from "@/controllers/fahrschule/files-controller.js";
import {
  validateUpdateFile,
  validateUploadFile,
  validateDeleteFiles,
} from "@/middleware/validators/fahrschule/file-upload-validation-middleware.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";
import { getFileAnalyticsController } from "@/controllers/fahrschule/file-analytics-controller.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";
import { getSignedFileUrlController } from "@/controllers/fahrschule/files-controller.js";

const fileUploadRouter = Router();

// Enable file upload middleware
fileUploadRouter.use(fileUpload());

// POST /api/fahrschule/upload-file
fileUploadRouter.post(
  "/upload",
  authenticateAccount,
  validateUploadFile,
  auditLogMiddleware("File"),
  uploadFileController
);

// PUT /api/fahrschule/update-file/:id
fileUploadRouter.patch(
  "/upload/:id",
  authenticateAccount,
  validateUpdateFile,
  auditLogMiddleware("File"),
  updateFileController
);

// GET /api/fahrschule/files
fileUploadRouter.get("/", authenticateAccount, listFilesController);

// GET /api/fahrschule/analytics - Must come before /:fileId to prevent the parameter route from matching /analytics
fileUploadRouter.get("/analytics", authenticateAccount, getFileAnalyticsController);

// Route to get a signed URL for a private file - Must come before /:fileId to prevent the parameter route from matching /signed-url paths
fileUploadRouter.get("/signed-url/:fileId", authenticateAccount, getSignedFileUrlController);

// Route to download a file directly (force download with proper headers) - Must come before /:fileId
fileUploadRouter.get("/download/:fileId", authenticateAccount, downloadFileController);

// GET /api/fahrschule/files/:fileId - Parameterized routes should come last
fileUploadRouter.get("/:fileId", authenticateAccount, getFileController);

// DELETE /api/fahrschule/files
fileUploadRouter.delete(
  "/",
  authenticateAccount,
  validateDeleteFiles,
  auditLogMiddleware("File"),
  deleteFileController
); // For multiple deletions via body or query

// DELETE /api/fahrschule/files/:fileId - Parameterized routes should come last
fileUploadRouter.delete(
  "/:fileId",
  authenticateAccount,
  validateDeleteFiles,
  auditLogMiddleware("File"),
  deleteFileController
); // For single deletion

export default fileUploadRouter;
