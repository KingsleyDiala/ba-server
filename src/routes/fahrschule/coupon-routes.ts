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
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";
import {
  createCouponValidatorMiddleware,
  updateCouponValidatorMiddleware,
  validateCouponValidatorMiddleware,
  redeemCouponValidatorMiddleware,
} from "@/middleware/validators/fahrschule/coupon-validation-middleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const couponRoutes = Router();

// Get all coupons
couponRoutes.get("/", authenticateAccount, getCouponsController);

// Get coupon by code (must be before :id route)
couponRoutes.get("/code/:code", authenticateAccount, getCouponByCodeController);

// Get single coupon
couponRoutes.get("/:id", authenticateAccount, getCouponController);

// Create coupon
couponRoutes.post(
  "/",
  authenticateAccount,
  createCouponValidatorMiddleware,
  auditLogMiddleware("coupons"),
  createCouponController
);

// Update coupon
couponRoutes.put(
  "/:id",
  authenticateAccount,
  updateCouponValidatorMiddleware,
  auditLogMiddleware("coupons"),
  updateCouponController
);

// Delete coupon
couponRoutes.delete(
  "/:id",
  authenticateAccount,
  auditLogMiddleware("coupons"),
  deleteCouponController
);

// Validate coupon
couponRoutes.post(
  "/validate",
  authenticateAccount,
  validateCouponValidatorMiddleware,
  validateCouponController
);

// Redeem coupon
couponRoutes.post(
  "/redeem",
  authenticateAccount,
  redeemCouponValidatorMiddleware,
  auditLogMiddleware("coupon_redemptions"),
  redeemCouponController
);

export default couponRoutes;
