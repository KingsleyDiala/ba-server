import { Router } from "express";
import {
  createFeaturedImageController,
  getFeaturedImageController,
  listFeaturedImagesController,
  updateFeaturedImageController,
  deleteFeaturedImageController,
} from "../../controllers/fahrschule/featured-image-controller.js";
import { protect } from "../../../src/middleware/authMiddleware.js";
import {
  validateCreateFeaturedImage,
  validateFeaturedImageIdParam,
  validateUpdateFeaturedImage,
} from "../../../src/middleware/validators/fahrschule/featured-image-validation-middleware.js";

const featuredImageRouter = Router();

featuredImageRouter.post(
  "/",
  protect,
  validateCreateFeaturedImage,
  createFeaturedImageController
);
featuredImageRouter.get("/", protect, listFeaturedImagesController);
featuredImageRouter.get(
  "/:id",
  protect,
  validateFeaturedImageIdParam,
  getFeaturedImageController
);
featuredImageRouter.patch(
  "/:id",
  protect,
  validateFeaturedImageIdParam,
  validateUpdateFeaturedImage,
  updateFeaturedImageController
);
featuredImageRouter.delete(
  "/:id",
  protect,
  validateFeaturedImageIdParam,
  deleteFeaturedImageController
);

export default featuredImageRouter;
