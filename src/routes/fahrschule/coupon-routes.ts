import { Router } from "express";
import {
  getCouponsController,
  getCouponController,
  getCouponByCodeController,
  createCouponController,
  updateCouponController,
  deleteCouponController,
  validateCouponController,
  redeemCouponController,
} from "@/controllers/fahrschule/coupon-controller.js";
import { authenticateAccount, requirePermissions } from "@/middleware/account-auth-middleware.js";
import {
  createCouponValidatorMiddleware,
  updateCouponValidatorMiddleware,
  validateCouponValidatorMiddleware,
  redeemCouponValidatorMiddleware,
} from "@/middleware/validators/fahrschule/coupon-validation-middleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const couponRoutes = Router();

// All coupon routes require MANAGE_PAYMENTS permission
couponRoutes.use(authenticateAccount);
couponRoutes.use(requirePermissions("MANAGE_PAYMENTS"));

// Get all coupons
couponRoutes.get("/", getCouponsController);

// Get coupon by code (must be before :id route)
couponRoutes.get("/code/:code", getCouponByCodeController);

// Get single coupon
couponRoutes.get("/:id", getCouponController);

// Create coupon
couponRoutes.post(
  "/",
  createCouponValidatorMiddleware,
  auditLogMiddleware("coupons"),
  createCouponController
);

// Update coupon
couponRoutes.put(
  "/:id",
  updateCouponValidatorMiddleware,
  auditLogMiddleware("coupons"),
  updateCouponController
);

// Delete coupon
couponRoutes.delete("/:id", auditLogMiddleware("coupons"), deleteCouponController);

// Validate coupon
couponRoutes.post("/validate", validateCouponValidatorMiddleware, validateCouponController);

// Redeem coupon
couponRoutes.post(
  "/redeem",
  redeemCouponValidatorMiddleware,
  auditLogMiddleware("coupon_redemptions"),
  redeemCouponController
);

export default couponRoutes;
