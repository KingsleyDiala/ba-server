import express from "express";
import { protect } from "../../middleware/authMiddleware.js";
import {
  getImages,
  registerImage,
  updateImage,
  deleteImages,
} from "../../controllers/fahrschule/uploadController.js";
import {
  createImageValidatorMiddleware,
  updateImageValidatorMiddleware,
  deleteImageValidatorMiddleware,
} from "../../middleware/validators/fahrschule/uploadMiddleware.js";
import validateExactFields from "../../middleware/validators/fahrschule/validateExactFields.js";
import auditLogMiddleware from "../../../src/middleware/auditLogMiddleware.js";

const uploadRoutes = express.Router();

const allowedFields = [
  "file_name",
  "file_type",
  "file_size",
  "url",
  "app_url",
  "file_hash",
];

const allowedEditFields = [...allowedFields, "archived_at", "deleted_at"];

// Route to retrieve and create images
uploadRoutes
  .route("/images")
  .get(protect, getImages)
  .post(
    protect,
    validateExactFields(allowedFields),
    createImageValidatorMiddleware,
    auditLogMiddleware("Image"),
    registerImage
  );

// Route for getting an Image by ID
uploadRoutes
  .route("/images/:id")
  .get(protect, getImages)
  .patch(
    protect,
    validateExactFields(allowedEditFields),
    updateImageValidatorMiddleware,
    auditLogMiddleware("Image"),
    updateImage
  );

// Delete image data
uploadRoutes
  .route("/images/delete")
  .post(
    protect,
    validateExactFields(["ids", "urls"]),
    deleteImageValidatorMiddleware,
    auditLogMiddleware("Image"),
    deleteImages
  );

export default uploadRoutes;
