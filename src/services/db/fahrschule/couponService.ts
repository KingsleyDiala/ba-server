import { Decimal } from "@prisma/client/runtime/library";
import { v4 as uuidv4 } from "uuid";
import { BadRequestError, NotFoundError } from "@/middleware/appError.js";
import { serviceMessages } from "@/utils/service-translation-helper.js";
import prisma from "../../../prismaClient.js";
import { CoverageCategory, DiscountType, Prisma } from "@prisma/client";

/**
 * Coupon Service
 * Manages discount coupons and redemption tracking
 * Note: Coupons are global (no branch_id) based on schema design
 */

const couponInclude: Prisma.couponsInclude = {
  coupon_redemptions: {
    include: { Student: true },
  },
  invoice_line_items: true,
};

async function getCouponsService() {
  return prisma.coupons.findMany({
    where: { deleted_at: null },
    include: couponInclude,
    orderBy: { created_at: "desc" },
  });
}

async function getActiveCouponsService() {
  const now = new Date();
  return prisma.coupons.findMany({
    where: {
      is_active: true,
      deleted_at: null,
      valid_from: { lte: now },
      OR: [{ valid_until: null }, { valid_until: { gte: now } }],
    },
    include: couponInclude,
    orderBy: { created_at: "desc" },
  });
}

async function getCouponService(id: string) {
  const coupon = await prisma.coupons.findUnique({
    where: { id },
    include: couponInclude,
  });
  if (!coupon) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Coupon"));
  }
  return coupon;
}

async function getCouponByCodeService(code: string) {
  const coupon = await prisma.coupons.findFirst({
    where: {
      code: code.toUpperCase(),
      deleted_at: null,
    },
    include: couponInclude,
  });
  return coupon;
}

async function createCouponService(data: CouponCreateInput) {
  // Check for duplicate code
  const existing = await prisma.coupons.findFirst({
    where: { code: data.code.toUpperCase(), deleted_at: null },
  });
  if (existing) {
    throw new BadRequestError("A coupon with this code already exists");
  }

  const coupon = await prisma.coupons.create({
    data: {
      id: uuidv4(),
      code: data.code.toUpperCase(),
      name: data.name,
      description: data.description,
      discount_type: data.discount_type,
      discount_value: new Decimal(data.discount_value),
      min_purchase_amount: data.min_purchase_amount ? new Decimal(data.min_purchase_amount) : null,
      max_discount_amount: data.max_discount_amount ? new Decimal(data.max_discount_amount) : null,
      max_uses: data.max_uses,
      max_uses_per_student: data.max_uses_per_student,
      applicable_categories: data.applicable_categories ?? [],
      class_ids: data.class_ids ?? [],
      is_active: data.is_active ?? true,
      valid_from: data.valid_from || new Date(),
      valid_until: data.valid_until,
    },
    include: couponInclude,
  });

  return coupon;
}

async function updateCouponService(id: string, data: CouponUpdateInput) {
  const existing = await prisma.coupons.findUnique({ where: { id } });
  if (!existing) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Coupon"));
  }

  // Check for duplicate code if updating
  if (data.code && data.code.toUpperCase() !== existing.code) {
    const duplicate = await prisma.coupons.findFirst({
      where: {
        code: data.code.toUpperCase(),
        deleted_at: null,
        id: { not: id },
      },
    });
    if (duplicate) {
      throw new BadRequestError("A coupon with this code already exists");
    }
  }

  const coupon = await prisma.coupons.update({
    where: { id },
    data: {
      ...(data.code !== undefined && { code: data.code.toUpperCase() }),
      ...(data.name !== undefined && { name: data.name }),
      ...(data.description !== undefined && { description: data.description }),
      ...(data.discount_type !== undefined && { discount_type: data.discount_type }),
      ...(data.discount_value !== undefined && {
        discount_value: new Decimal(data.discount_value),
      }),
      ...(data.min_purchase_amount !== undefined && {
        min_purchase_amount: data.min_purchase_amount
          ? new Decimal(data.min_purchase_amount)
          : null,
      }),
      ...(data.max_discount_amount !== undefined && {
        max_discount_amount: data.max_discount_amount
          ? new Decimal(data.max_discount_amount)
          : null,
      }),
      ...(data.max_uses !== undefined && { max_uses: data.max_uses }),
      ...(data.max_uses_per_student !== undefined && {
        max_uses_per_student: data.max_uses_per_student,
      }),
      ...(data.applicable_categories !== undefined && {
        applicable_categories: data.applicable_categories,
      }),
      ...(data.class_ids !== undefined && { class_ids: data.class_ids }),
      ...(data.is_active !== undefined && { is_active: data.is_active }),
      ...(data.valid_from !== undefined && { valid_from: data.valid_from }),
      ...(data.valid_until !== undefined && { valid_until: data.valid_until }),
    },
    include: couponInclude,
  });

  return coupon;
}

async function deleteCouponService(id: string) {
  const existing = await prisma.coupons.findUnique({ where: { id } });
  if (!existing) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Coupon"));
  }

  await prisma.coupons.update({
    where: { id },
    data: { deleted_at: new Date() },
  });

  return true;
}

/**
 * Validate and apply a coupon for a student
 */
async function validateCouponService(
  code: string,
  studentId: string,
  purchaseAmount: Decimal,
  category?: CoverageCategory
): Promise<CouponValidationResult> {
  const coupon = await getCouponByCodeService(code);

  if (!coupon) {
    return { valid: false, error: "COUPON_NOT_FOUND" };
  }

  const now = new Date();

  // Check if active
  if (!coupon.is_active) {
    return { valid: false, error: "COUPON_INACTIVE" };
  }

  // Check validity period
  if (now < coupon.valid_from) {
    return { valid: false, error: "COUPON_NOT_YET_VALID" };
  }

  if (coupon.valid_until && now > coupon.valid_until) {
    return { valid: false, error: "COUPON_EXPIRED" };
  }

  // Check usage limits
  if (coupon.max_uses !== null && coupon.current_uses >= coupon.max_uses) {
    return { valid: false, error: "COUPON_MAX_USES_REACHED" };
  }

  if (coupon.max_uses_per_student !== null) {
    const studentUses = await prisma.coupon_redemptions.count({
      where: { coupon_id: coupon.id, student_id: studentId },
    });
    if (studentUses >= coupon.max_uses_per_student) {
      return { valid: false, error: "COUPON_MAX_USES_PER_STUDENT_REACHED" };
    }
  }

  // Check minimum purchase amount
  if (coupon.min_purchase_amount && purchaseAmount.lessThan(coupon.min_purchase_amount)) {
    return {
      valid: false,
      error: "COUPON_MIN_PURCHASE_NOT_MET",
      minPurchase: coupon.min_purchase_amount,
    };
  }

  // Check applicable categories
  if (category && coupon.applicable_categories.length > 0) {
    if (!coupon.applicable_categories.includes(category)) {
      return { valid: false, error: "COUPON_CATEGORY_NOT_APPLICABLE" };
    }
  }

  // Calculate discount
  let discountAmount: Decimal;
  if (coupon.discount_type === "PERCENTAGE") {
    discountAmount = purchaseAmount.times(coupon.discount_value.dividedBy(100));
  } else {
    discountAmount = Decimal.min(purchaseAmount, coupon.discount_value);
  }

  // Apply max discount cap
  if (coupon.max_discount_amount && discountAmount.greaterThan(coupon.max_discount_amount)) {
    discountAmount = coupon.max_discount_amount;
  }

  return {
    valid: true,
    coupon,
    discountAmount,
  };
}

/**
 * Redeem a coupon for a student - creates a CouponRedemption record
 * Note: Must be called after creating a credit transaction for the discount
 */
async function redeemCouponService(
  couponId: string,
  studentId: string,
  transactionId: string,
  discountAmount: Decimal
) {
  const redemption = await prisma.$transaction(async tx => {
    // Create redemption record
    const redemption = await tx.coupon_redemptions.create({
      data: {
        id: uuidv4(),
        coupons: { connect: { id: couponId } },
        Student: { connect: { id: studentId } },
        CreditTransaction: { connect: { id: transactionId } },
        discount_applied: discountAmount,
      },
      include: {
        coupons: true,
        Student: true,
        CreditTransaction: true,
      },
    });

    // Increment current_uses
    await tx.coupons.update({
      where: { id: couponId },
      data: { current_uses: { increment: 1 } },
    });

    return redemption;
  });

  return redemption;
}

export {
  getCouponsService,
  getActiveCouponsService,
  getCouponService,
  getCouponByCodeService,
  createCouponService,
  updateCouponService,
  deleteCouponService,
  validateCouponService,
  redeemCouponService,
};

export type CouponCreateInput = {
  code: string;
  name: string;
  description?: string;
  discount_type: DiscountType;
  discount_value: Decimal | number;
  min_purchase_amount?: Decimal | number;
  max_discount_amount?: Decimal | number;
  max_uses?: number;
  max_uses_per_student?: number;
  applicable_categories?: CoverageCategory[];
  class_ids?: string[];
  is_active?: boolean;
  valid_from?: Date;
  valid_until?: Date;
};

export type CouponUpdateInput = {
  code?: string;
  name?: string;
  description?: string | null;
  discount_type?: DiscountType;
  discount_value?: Decimal | number;
  min_purchase_amount?: Decimal | number | null;
  max_discount_amount?: Decimal | number | null;
  max_uses?: number | null;
  max_uses_per_student?: number | null;
  applicable_categories?: CoverageCategory[];
  class_ids?: string[];
  is_active?: boolean;
  valid_from?: Date;
  valid_until?: Date | null;
};

export type CouponValidationResult = {
  valid: boolean;
  error?: string;
  coupon?: Awaited<ReturnType<typeof getCouponService>>;
  discountAmount?: Decimal;
  minPurchase?: Decimal;
};
