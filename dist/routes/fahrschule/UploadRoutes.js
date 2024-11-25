import express from "express";
import { protect } from "../../middleware/authMiddleware.js";
import { getImages, registerImage, updateImage, } from "../../controllers/fahrschule/uploadController.js";
import { createImageValidatorMiddleware, updateImageValidatorMiddleware, } from "../../middleware/validators/fahrschule/uploadMiddleware.js";
const uploadRoutes = express.Router();
// Route to retrieve and create images
uploadRoutes
    .route("/images")
    .get(protect, getImages)
    .post(protect, createImageValidatorMiddleware, registerImage);
// Route for getting an Image by ID
uploadRoutes
    .route("/images/:id")
    .get(protect, getImages)
    .patch(protect, updateImageValidatorMiddleware, updateImage);
export default uploadRoutes;
//# sourceMappingURL=UploadRoutes.js.map