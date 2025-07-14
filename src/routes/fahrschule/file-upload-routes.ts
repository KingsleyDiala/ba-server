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

const fileUploadRouter = Router();

// Enable file upload middleware
fileUploadRouter.use(fileUpload());

// POST /api/fahrschule/upload-file
fileUploadRouter.post("/", protect, validateUploadFile, uploadFileController);

// PUT /api/fahrschule/update-file/:id
fileUploadRouter.patch(
  "/:id",
  protect,
  validateUpdateFile,
  updateFileController
);

// GET /api/fahrschule/files
fileUploadRouter.get("/", protect, listFilesController);

// GET /api/fahrschule/files/:fileId
fileUploadRouter.get("/:fileId", protect, getFileController);

// DELETE /api/fahrschule/files
fileUploadRouter.delete(
  "/",
  protect,
  validateDeleteFiles,
  deleteFileController
); // For multiple deletions via body or query
// DELETE /api/fahrschule/files/:fileId
fileUploadRouter.delete(
  "/:fileId",
  protect,
  validateDeleteFiles,
  deleteFileController
); // For single deletion

export default fileUploadRouter;
