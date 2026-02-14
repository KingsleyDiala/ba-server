import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getCouponsService,
  getCouponService,
  getCouponByCodeService,
  createCouponService,
  updateCouponService,
  deleteCouponService,
  validateCouponService,
  redeemCouponService,
} from "@/services/db/fahrschule/couponService.js";
import { getLanguageFromReq } from "@/utils/response-translation-helper.js";
import { translateSuccess, translateError } from "@/utils/translate.js";

/**
 * @desc    Get all coupons
 * @route   GET /api/v1/fahrschule/coupons
 * @access  Private
 */
export const getCouponsController: RequestHandler = asyncHandler(async (_req, res, next) => {
  try {
    const coupons = await getCouponsService();

    res.json({
      success: true,
      data: coupons,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @desc    Get single coupon by ID
 * @route   GET /api/v1/fahrschule/coupons/:id
 * @access  Private
 */
export const getCouponController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    const coupon = await getCouponService(id);

    res.json({
      success: true,
      data: coupon,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @desc    Get coupon by code
 * @route   GET /api/v1/fahrschule/coupons/code/:code
 * @access  Private
 */
export const getCouponByCodeController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { code } = req.params;
    const coupon = await getCouponByCodeService(code);

    if (!coupon) {
      res.status(404).json({
        success: false,
        message: translateError("payment.coupon_not_found", language),
      });
      return;
    }

    res.json({
      success: true,
      data: coupon,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @desc    Create a new coupon
 * @route   POST /api/v1/fahrschule/coupons
 * @access  Private (Admin)
 */
export const createCouponController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const coupon = await createCouponService(req.body);

    res.status(201).json({
      success: true,
      message: translateSuccess("coupon.created", language),
      data: coupon,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @desc    Update a coupon
 * @route   PUT /api/v1/fahrschule/coupons/:id
 * @access  Private (Admin)
 */
export const updateCouponController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { id } = req.params;
    const coupon = await updateCouponService(id, req.body);

    res.json({
      success: true,
      message: translateSuccess("coupon.updated", language),
      data: coupon,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @desc    Delete (soft) a coupon
 * @route   DELETE /api/v1/fahrschule/coupons/:id
 * @access  Private (Admin)
 */
export const deleteCouponController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { id } = req.params;
    await deleteCouponService(id);

    res.json({
      success: true,
      message: translateSuccess("coupon.deleted", language),
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @desc    Validate a coupon for a student and purchase
 * @route   POST /api/v1/fahrschule/coupons/validate
 * @access  Private
 */
export const validateCouponController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { code, student_id, purchase_amount, category } = req.body;

    const { Decimal } = await import("@prisma/client/runtime/library");
    const result = await validateCouponService(
      code,
      student_id,
      new Decimal(purchase_amount),
      category
    );

    if (!result.valid) {
      res.status(400).json({
        success: false,
        valid: false,
        message: result.error,
      });
      return;
    }

    res.json({
      success: true,
      valid: true,
      message: translateSuccess("coupon.validated", language, {
        amount: result.discountAmount?.toNumber() || 0,
      }),
      data: {
        discount_amount: result.discountAmount?.toNumber(),
        coupon: result.coupon,
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @desc    Redeem a coupon
 * @route   POST /api/v1/fahrschule/coupons/redeem
 * @access  Private
 */
export const redeemCouponController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { coupon_id, student_id, transaction_id, discount_applied } = req.body;

    const { Decimal } = await import("@prisma/client/runtime/library");
    const redemption = await redeemCouponService(
      coupon_id,
      student_id,
      transaction_id,
      new Decimal(discount_applied)
    );

    res.status(201).json({
      success: true,
      message: translateSuccess("coupon.redeemed", language, {
        amount: redemption.discount_applied.toNumber(),
      }),
      data: redemption,
    });
  } catch (error) {
    next(error);
  }
});
