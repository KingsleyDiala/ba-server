import { Router } from "express";
import {
  createFeaturedImageController,
  getFeaturedImageController,
  listFeaturedImagesController,
  updateFeaturedImageController,
  deleteFeaturedImageController,
} from "@/controllers/fahrschule/featured-image-controller.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";
import {
  validateCreateFeaturedImage,
  validateFeaturedImageIdParam,
  validateUpdateFeaturedImage,
} from "@/middleware/validators/fahrschule/featured-image-validation-middleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const featuredImageRouter = Router();

featuredImageRouter.post(
  "/",
  authenticateAccount,
  validateCreateFeaturedImage,
  auditLogMiddleware("FeaturedImage"),
  createFeaturedImageController
);
featuredImageRouter.get("/", authenticateAccount, listFeaturedImagesController);
featuredImageRouter.get(
  "/:id",
  authenticateAccount,
  validateFeaturedImageIdParam,
  getFeaturedImageController
);
featuredImageRouter.patch(
  "/:id",
  authenticateAccount,
  validateFeaturedImageIdParam,
  validateUpdateFeaturedImage,
  auditLogMiddleware("FeaturedImage"),
  updateFeaturedImageController
);
featuredImageRouter.delete(
  "/:id",
  authenticateAccount,
  validateFeaturedImageIdParam,
  auditLogMiddleware("FeaturedImage"),
  deleteFeaturedImageController
);

export default featuredImageRouter;
