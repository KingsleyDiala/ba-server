import { Router } from "express";
import {
  createFeaturedImageController,
  getFeaturedImageController,
  listFeaturedImagesController,
  updateFeaturedImageController,
  deleteFeaturedImageController,
} from "@/controllers/fahrschule/featured-image-controller.js";
import { protect } from "@/middleware/account-auth-middleware.js";
import {
  validateCreateFeaturedImage,
  validateFeaturedImageIdParam,
  validateUpdateFeaturedImage,
} from "@/middleware/validators/fahrschule/featured-image-validation-middleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const featuredImageRouter = Router();

featuredImageRouter.post(
  "/",
  protect,
  validateCreateFeaturedImage,
  auditLogMiddleware("FeaturedImage"),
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
  auditLogMiddleware("FeaturedImage"),
  updateFeaturedImageController
);
featuredImageRouter.delete(
  "/:id",
  protect,
  validateFeaturedImageIdParam,
  auditLogMiddleware("FeaturedImage"),
  deleteFeaturedImageController
);

export default featuredImageRouter;
