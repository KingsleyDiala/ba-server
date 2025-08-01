import { Router } from "express";
import fileUpload from "express-fileupload";
import {
  uploadFileController,
  updateFileController,
  getFileController,
  listFilesController,
  deleteFileController,
} from "../../controllers/fahrschule/file-upload-controller.js";
import {
  validateUpdateFile,
  validateUploadFile,
  validateDeleteFiles,
} from "../../../src/middleware/validators/fahrschule/file-upload-validation-middleware.js";
import { protect } from "../../../src/middleware/authMiddleware.js";
import { getFileAnalyticsController } from "../../controllers/fahrschule/file-analytics-controller.js";
import auditLogMiddleware from "../../../src/middleware/auditLogMiddleware.js";
import { getSignedFileUrlController } from "../../controllers/fahrschule/file-upload-controller.js";

const fileUploadRouter = Router();

// Enable file upload middleware
fileUploadRouter.use(fileUpload());

// POST /api/fahrschule/upload-file
fileUploadRouter.post(
  "/file",
  protect,
  validateUploadFile,
  auditLogMiddleware("File"),
  uploadFileController
);

// PUT /api/fahrschule/update-file/:id
fileUploadRouter.patch(
  "/file/:id",
  protect,
  validateUpdateFile,
  auditLogMiddleware("File"),
  updateFileController
);

// GET /api/fahrschule/files
fileUploadRouter.get("/file", protect, listFilesController);

// GET /api/fahrschule/files/:fileId
fileUploadRouter.get("/file/:fileId", protect, getFileController);

// DELETE /api/fahrschule/files
fileUploadRouter.delete(
  "/file",
  protect,
  validateDeleteFiles,
  auditLogMiddleware("File"),
  deleteFileController
); // For multiple deletions via body or query
// DELETE /api/fahrschule/files/:fileId
fileUploadRouter.delete(
  "/file/:fileId",
  protect,
  validateDeleteFiles,
  auditLogMiddleware("File"),
  deleteFileController
); // For single deletion

// GET /api/fahrschule/analytics
fileUploadRouter.get("/analytics", protect, getFileAnalyticsController);

// Route to get a signed URL for a private file
fileUploadRouter.get(
  "/signed-url/:fileId",
  protect,
  getSignedFileUrlController
);

export default fileUploadRouter;
