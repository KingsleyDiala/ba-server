import { Router } from "express";
import {
  createFeaturedImageController,
  getFeaturedImageController,
  listFeaturedImagesController,
  updateFeaturedImageController,
  deleteFeaturedImageController,
} from "@/controllers/fahrschule/featured-image-controller.js";
import { authenticateAccount, requirePermissions } from "@/middleware/account-auth-middleware.js";
import {
  validateCreateFeaturedImage,
  validateFeaturedImageIdParam,
  validateUpdateFeaturedImage,
} from "@/middleware/validators/fahrschule/featured-image-validation-middleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const featuredImageRouter = Router();

// All featured image routes require MANAGE_FAHRSCHULE permission
featuredImageRouter.use(authenticateAccount);
featuredImageRouter.use(requirePermissions("MANAGE_FAHRSCHULE"));

featuredImageRouter.post(
  "/",
  validateCreateFeaturedImage,
  auditLogMiddleware("FeaturedImage"),
  createFeaturedImageController
);
featuredImageRouter.get("/", listFeaturedImagesController);
featuredImageRouter.get("/:id", validateFeaturedImageIdParam, getFeaturedImageController);
featuredImageRouter.patch(
  "/:id",
  validateFeaturedImageIdParam,
  validateUpdateFeaturedImage,
  auditLogMiddleware("FeaturedImage"),
  updateFeaturedImageController
);
featuredImageRouter.delete(
  "/:id",
  validateFeaturedImageIdParam,
  auditLogMiddleware("FeaturedImage"),
  deleteFeaturedImageController
);

export default featuredImageRouter;
