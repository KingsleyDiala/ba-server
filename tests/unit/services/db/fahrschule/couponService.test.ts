import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import { appErrorMock } from "../../../../helpers/app-error.mock.js";
import { DiscountType, CoverageCategory } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";

// Mock app errors
jest.unstable_mockModule("@/middleware/appError.js", () => appErrorMock);

// Mock service translation helper
jest.unstable_mockModule("@/utils/service-translation-helper.js", () => ({
  __esModule: true,
  serviceMessages: {
    validation: {
      recordNotFound: (entity: string) => `${entity} not found`,
    },
  },
}));

// Mock uuid
const mockUuidV4 = jest.fn().mockReturnValue("new-coupon-uuid");
jest.unstable_mockModule("uuid", () => ({
  __esModule: true,
  v4: mockUuidV4,
}));

// Mock prisma
const mockPrisma = {
  coupons: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  coupon_redemptions: {
    count: jest.fn(),
    create: jest.fn(),
  },
  $transaction: jest.fn((callback: any) => callback(mockPrisma)),
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

describe("Coupon Service", () => {
  let getCouponsService: typeof import("../../../../../src/services/db/fahrschule/couponService.js").getCouponsService;
  let getActiveCouponsService: typeof import("../../../../../src/services/db/fahrschule/couponService.js").getActiveCouponsService;
  let getCouponService: typeof import("../../../../../src/services/db/fahrschule/couponService.js").getCouponService;
  let getCouponByCodeService: typeof import("../../../../../src/services/db/fahrschule/couponService.js").getCouponByCodeService;
  let createCouponService: typeof import("../../../../../src/services/db/fahrschule/couponService.js").createCouponService;
  let updateCouponService: typeof import("../../../../../src/services/db/fahrschule/couponService.js").updateCouponService;
  let deleteCouponService: typeof import("../../../../../src/services/db/fahrschule/couponService.js").deleteCouponService;
  let validateCouponService: typeof import("../../../../../src/services/db/fahrschule/couponService.js").validateCouponService;
  let redeemCouponService: typeof import("../../../../../src/services/db/fahrschule/couponService.js").redeemCouponService;

  // Use dynamic dates to ensure coupon is always valid during tests
  const pastDate = new Date();
  pastDate.setFullYear(pastDate.getFullYear() - 1); // 1 year ago
  const futureDate = new Date();
  futureDate.setFullYear(futureDate.getFullYear() + 1); // 1 year from now

  const mockCoupon = {
    id: "coupon-123",
    code: "SUMMER20",
    name: "Summer Discount",
    description: "20% off for summer",
    discount_type: DiscountType.PERCENTAGE,
    discount_value: new Decimal(20),
    min_purchase_amount: new Decimal(100),
    max_discount_amount: new Decimal(50),
    max_uses: 100,
    max_uses_per_student: 1,
    current_uses: 0,
    applicable_categories: [CoverageCategory.PRACTICE],
    class_ids: [],
    is_active: true,
    valid_from: pastDate,
    valid_until: futureDate,
    deleted_at: null,
    created_at: new Date(),
    updated_at: new Date(),
    coupon_redemptions: [],
    invoice_line_items: [],
  };

  beforeAll(async () => {
    const module = await import("../../../../../src/services/db/fahrschule/couponService.js");
    getCouponsService = module.getCouponsService;
    getActiveCouponsService = module.getActiveCouponsService;
    getCouponService = module.getCouponService;
    getCouponByCodeService = module.getCouponByCodeService;
    createCouponService = module.createCouponService;
    updateCouponService = module.updateCouponService;
    deleteCouponService = module.deleteCouponService;
    validateCouponService = module.validateCouponService;
    redeemCouponService = module.redeemCouponService;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockUuidV4.mockReturnValue("new-coupon-uuid");
  });

  describe("getCouponsService", () => {
    it("should return all non-deleted coupons ordered by created_at desc", async () => {
      const mockCoupons = [mockCoupon, { ...mockCoupon, id: "coupon-456", code: "WINTER10" }];
      mockPrisma.coupons.findMany.mockResolvedValue(mockCoupons);

      const result = await getCouponsService();

      expect(result).toEqual(mockCoupons);
      expect(mockPrisma.coupons.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { deleted_at: null },
          orderBy: { created_at: "desc" },
        })
      );
    });

    it("should include coupon_redemptions and invoice_line_items", async () => {
      mockPrisma.coupons.findMany.mockResolvedValue([mockCoupon]);

      await getCouponsService();

      expect(mockPrisma.coupons.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          include: expect.objectContaining({
            coupon_redemptions: expect.any(Object),
            invoice_line_items: true,
          }),
        })
      );
    });
  });

  describe("getActiveCouponsService", () => {
    it("should return only active coupons within valid date range", async () => {
      mockPrisma.coupons.findMany.mockResolvedValue([mockCoupon]);

      const result = await getActiveCouponsService();

      expect(result).toEqual([mockCoupon]);
      expect(mockPrisma.coupons.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            is_active: true,
            deleted_at: null,
            valid_from: expect.any(Object),
          }),
        })
      );
    });

    it("should include coupons with null valid_until (no expiry)", async () => {
      const noExpiryCoupon = { ...mockCoupon, valid_until: null };
      mockPrisma.coupons.findMany.mockResolvedValue([noExpiryCoupon]);

      await getActiveCouponsService();

      expect(mockPrisma.coupons.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: [{ valid_until: null }, { valid_until: expect.any(Object) }],
          }),
        })
      );
    });
  });

  describe("getCouponService", () => {
    it("should return a coupon by ID", async () => {
      mockPrisma.coupons.findUnique.mockResolvedValue(mockCoupon);

      const result = await getCouponService("coupon-123");

      expect(result).toEqual(mockCoupon);
      expect(mockPrisma.coupons.findUnique).toHaveBeenCalledWith({
        where: { id: "coupon-123" },
        include: expect.any(Object),
      });
    });

    it("should throw NotFoundError when coupon does not exist", async () => {
      mockPrisma.coupons.findUnique.mockResolvedValue(null);

      await expect(getCouponService("non-existent")).rejects.toThrow(appErrorMock.NotFoundError);
    });
  });

  describe("getCouponByCodeService", () => {
    it("should return a coupon by code (case insensitive)", async () => {
      mockPrisma.coupons.findFirst.mockResolvedValue(mockCoupon);

      const result = await getCouponByCodeService("summer20");

      expect(result).toEqual(mockCoupon);
      expect(mockPrisma.coupons.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            code: "SUMMER20",
            deleted_at: null,
          },
        })
      );
    });

    it("should return null when coupon code not found", async () => {
      mockPrisma.coupons.findFirst.mockResolvedValue(null);

      const result = await getCouponByCodeService("NONEXISTENT");

      expect(result).toBeNull();
    });
  });

  describe("createCouponService", () => {
    const createData = {
      code: "NEWCODE",
      name: "New Coupon",
      discount_type: DiscountType.PERCENTAGE,
      discount_value: 15,
    };

    it("should create a new coupon with uppercase code", async () => {
      mockPrisma.coupons.findFirst.mockResolvedValue(null);
      mockPrisma.coupons.create.mockResolvedValue({
        ...mockCoupon,
        id: "new-coupon-uuid",
        code: "NEWCODE",
      });

      const result = await createCouponService(createData);

      expect(result.code).toBe("NEWCODE");
      expect(mockPrisma.coupons.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            id: "new-coupon-uuid",
            code: "NEWCODE",
          }),
        })
      );
    });

    it("should throw BadRequestError when coupon code already exists", async () => {
      mockPrisma.coupons.findFirst.mockResolvedValue(mockCoupon);

      await expect(createCouponService({ ...createData, code: "SUMMER20" })).rejects.toThrow(
        appErrorMock.BadRequestError
      );
    });

    it("should set default is_active to true", async () => {
      mockPrisma.coupons.findFirst.mockResolvedValue(null);
      mockPrisma.coupons.create.mockResolvedValue(mockCoupon);

      await createCouponService(createData);

      expect(mockPrisma.coupons.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            is_active: true,
          }),
        })
      );
    });

    it("should handle fixed amount discount type", async () => {
      mockPrisma.coupons.findFirst.mockResolvedValue(null);
      mockPrisma.coupons.create.mockResolvedValue({
        ...mockCoupon,
        discount_type: DiscountType.FIXED_AMOUNT,
        discount_value: new Decimal(25),
      });

      await createCouponService({
        ...createData,
        discount_type: DiscountType.FIXED_AMOUNT,
        discount_value: 25,
      });

      expect(mockPrisma.coupons.create).toHaveBeenCalled();
    });
  });

  describe("updateCouponService", () => {
    it("should update an existing coupon", async () => {
      mockPrisma.coupons.findUnique.mockResolvedValue(mockCoupon);
      mockPrisma.coupons.findFirst.mockResolvedValue(null);
      mockPrisma.coupons.update.mockResolvedValue({
        ...mockCoupon,
        name: "Updated Coupon",
      });

      const result = await updateCouponService("coupon-123", { name: "Updated Coupon" });

      expect(result.name).toBe("Updated Coupon");
    });

    it("should throw NotFoundError when coupon does not exist", async () => {
      mockPrisma.coupons.findUnique.mockResolvedValue(null);

      await expect(updateCouponService("non-existent", { name: "Test" })).rejects.toThrow(
        appErrorMock.NotFoundError
      );
    });

    it("should throw BadRequestError when updating to duplicate code", async () => {
      mockPrisma.coupons.findUnique.mockResolvedValue(mockCoupon);
      mockPrisma.coupons.findFirst.mockResolvedValue({ id: "other-coupon", code: "EXISTING" });

      await expect(
        updateCouponService("coupon-123", { code: "EXISTING" })
      ).rejects.toThrow(appErrorMock.BadRequestError);
    });

    it("should allow keeping the same code", async () => {
      mockPrisma.coupons.findUnique.mockResolvedValue(mockCoupon);
      mockPrisma.coupons.update.mockResolvedValue(mockCoupon);

      await updateCouponService("coupon-123", { code: "SUMMER20" });

      // Should not check for duplicate since code hasn't changed
      expect(mockPrisma.coupons.findFirst).not.toHaveBeenCalled();
    });
  });

  describe("deleteCouponService", () => {
    it("should soft delete a coupon", async () => {
      mockPrisma.coupons.findUnique.mockResolvedValue(mockCoupon);
      mockPrisma.coupons.update.mockResolvedValue({
        ...mockCoupon,
        deleted_at: new Date(),
      });

      const result = await deleteCouponService("coupon-123");

      expect(result).toBe(true);
      expect(mockPrisma.coupons.update).toHaveBeenCalledWith({
        where: { id: "coupon-123" },
        data: { deleted_at: expect.any(Date) },
      });
    });

    it("should throw NotFoundError when coupon does not exist", async () => {
      mockPrisma.coupons.findUnique.mockResolvedValue(null);

      await expect(deleteCouponService("non-existent")).rejects.toThrow(appErrorMock.NotFoundError);
    });
  });

  describe("validateCouponService", () => {
    const studentId = "student-123";
    const purchaseAmount = new Decimal(200);

    it("should return valid result for valid percentage coupon", async () => {
      mockPrisma.coupons.findFirst.mockResolvedValue(mockCoupon);
      mockPrisma.coupon_redemptions.count.mockResolvedValue(0);

      const result = await validateCouponService("SUMMER20", studentId, purchaseAmount);

      expect(result.valid).toBe(true);
      expect(result.discountAmount).toBeDefined();
      // 20% of 200 = 40, but capped at max_discount_amount of 50
      expect(result.discountAmount!.toNumber()).toBe(40);
    });

    it("should return COUPON_NOT_FOUND error for invalid code", async () => {
      mockPrisma.coupons.findFirst.mockResolvedValue(null);

      const result = await validateCouponService("INVALID", studentId, purchaseAmount);

      expect(result.valid).toBe(false);
      expect(result.error).toBe("COUPON_NOT_FOUND");
    });

    it("should return COUPON_INACTIVE error for inactive coupon", async () => {
      mockPrisma.coupons.findFirst.mockResolvedValue({
        ...mockCoupon,
        is_active: false,
      });

      const result = await validateCouponService("SUMMER20", studentId, purchaseAmount);

      expect(result.valid).toBe(false);
      expect(result.error).toBe("COUPON_INACTIVE");
    });

    it("should return COUPON_NOT_YET_VALID for future coupon", async () => {
      const futureDate = new Date();
      futureDate.setFullYear(futureDate.getFullYear() + 1);
      mockPrisma.coupons.findFirst.mockResolvedValue({
        ...mockCoupon,
        valid_from: futureDate,
      });

      const result = await validateCouponService("SUMMER20", studentId, purchaseAmount);

      expect(result.valid).toBe(false);
      expect(result.error).toBe("COUPON_NOT_YET_VALID");
    });

    it("should return COUPON_EXPIRED for expired coupon", async () => {
      const pastDate = new Date();
      pastDate.setFullYear(pastDate.getFullYear() - 1);
      mockPrisma.coupons.findFirst.mockResolvedValue({
        ...mockCoupon,
        valid_until: pastDate,
      });

      const result = await validateCouponService("SUMMER20", studentId, purchaseAmount);

      expect(result.valid).toBe(false);
      expect(result.error).toBe("COUPON_EXPIRED");
    });

    it("should return COUPON_MAX_USES_REACHED when global limit exceeded", async () => {
      mockPrisma.coupons.findFirst.mockResolvedValue({
        ...mockCoupon,
        max_uses: 10,
        current_uses: 10,
      });

      const result = await validateCouponService("SUMMER20", studentId, purchaseAmount);

      expect(result.valid).toBe(false);
      expect(result.error).toBe("COUPON_MAX_USES_REACHED");
    });

    it("should return COUPON_MAX_USES_PER_STUDENT_REACHED when student limit exceeded", async () => {
      mockPrisma.coupons.findFirst.mockResolvedValue({
        ...mockCoupon,
        max_uses_per_student: 1,
      });
      mockPrisma.coupon_redemptions.count.mockResolvedValue(1);

      const result = await validateCouponService("SUMMER20", studentId, purchaseAmount);

      expect(result.valid).toBe(false);
      expect(result.error).toBe("COUPON_MAX_USES_PER_STUDENT_REACHED");
    });

    it("should return COUPON_MIN_PURCHASE_NOT_MET for insufficient purchase", async () => {
      mockPrisma.coupons.findFirst.mockResolvedValue(mockCoupon);
      mockPrisma.coupon_redemptions.count.mockResolvedValue(0);

      const result = await validateCouponService(
        "SUMMER20",
        studentId,
        new Decimal(50) // Less than min_purchase_amount of 100
      );

      expect(result.valid).toBe(false);
      expect(result.error).toBe("COUPON_MIN_PURCHASE_NOT_MET");
      expect(result.minPurchase).toEqual(mockCoupon.min_purchase_amount);
    });

    it("should return COUPON_CATEGORY_NOT_APPLICABLE for wrong category", async () => {
      // Create a valid coupon that only applies to PRACTICE category
      const validCouponWithCategory = {
        ...mockCoupon,
        applicable_categories: [CoverageCategory.PRACTICE],
        min_purchase_amount: null, // Remove min purchase check to isolate category check
      };
      mockPrisma.coupons.findFirst.mockResolvedValue(validCouponWithCategory);
      mockPrisma.coupon_redemptions.count.mockResolvedValue(0);

      const result = await validateCouponService(
        "SUMMER20",
        studentId,
        purchaseAmount,
        CoverageCategory.THEORY // Different category - should fail
      );

      expect(result.valid).toBe(false);
      expect(result.error).toBe("COUPON_CATEGORY_NOT_APPLICABLE");
    });

    it("should apply max_discount_amount cap for percentage discounts", async () => {
      mockPrisma.coupons.findFirst.mockResolvedValue({
        ...mockCoupon,
        discount_value: new Decimal(50), // 50%
        max_discount_amount: new Decimal(30), // Cap at 30
      });
      mockPrisma.coupon_redemptions.count.mockResolvedValue(0);

      const result = await validateCouponService(
        "SUMMER20",
        studentId,
        new Decimal(200) // 50% of 200 = 100, but capped at 30
      );

      expect(result.valid).toBe(true);
      expect(result.discountAmount!.toNumber()).toBe(30);
    });

    it("should calculate fixed amount discount correctly", async () => {
      mockPrisma.coupons.findFirst.mockResolvedValue({
        ...mockCoupon,
        discount_type: DiscountType.FIXED_AMOUNT,
        discount_value: new Decimal(25),
        min_purchase_amount: null,
        max_discount_amount: null,
      });
      mockPrisma.coupon_redemptions.count.mockResolvedValue(0);

      const result = await validateCouponService("SUMMER20", studentId, purchaseAmount);

      expect(result.valid).toBe(true);
      expect(result.discountAmount!.toNumber()).toBe(25);
    });

    it("should not exceed purchase amount for fixed discount", async () => {
      mockPrisma.coupons.findFirst.mockResolvedValue({
        ...mockCoupon,
        discount_type: DiscountType.FIXED_AMOUNT,
        discount_value: new Decimal(100),
        min_purchase_amount: null,
        max_discount_amount: null,
      });
      mockPrisma.coupon_redemptions.count.mockResolvedValue(0);

      const result = await validateCouponService(
        "SUMMER20",
        studentId,
        new Decimal(50) // Less than discount value
      );

      expect(result.valid).toBe(true);
      expect(result.discountAmount!.toNumber()).toBe(50); // Capped at purchase amount
    });
  });

  describe("redeemCouponService", () => {
    it("should create redemption record and increment uses", async () => {
      const mockRedemption = {
        id: "redemption-123",
        coupon_id: "coupon-123",
        student_id: "student-123",
        transaction_id: "transaction-123",
        discount_applied: new Decimal(20),
        coupons: mockCoupon,
        Student: { id: "student-123" },
        CreditTransaction: { id: "transaction-123" },
      };

      mockPrisma.coupon_redemptions.create.mockResolvedValue(mockRedemption);
      mockPrisma.coupons.update.mockResolvedValue({
        ...mockCoupon,
        current_uses: 1,
      });

      const result = await redeemCouponService(
        "coupon-123",
        "student-123",
        "transaction-123",
        new Decimal(20)
      );

      expect(result).toEqual(mockRedemption);
      expect(mockPrisma.coupons.update).toHaveBeenCalledWith({
        where: { id: "coupon-123" },
        data: { current_uses: { increment: 1 } },
      });
    });

    it("should use transaction for atomic operations", async () => {
      mockPrisma.coupon_redemptions.create.mockResolvedValue({
        id: "redemption-123",
      });
      mockPrisma.coupons.update.mockResolvedValue(mockCoupon);

      await redeemCouponService(
        "coupon-123",
        "student-123",
        "transaction-123",
        new Decimal(20)
      );

      expect(mockPrisma.$transaction).toHaveBeenCalled();
    });
  });

  describe("Edge Cases", () => {
    it("should handle coupon with no max_uses (unlimited)", async () => {
      mockPrisma.coupons.findFirst.mockResolvedValue({
        ...mockCoupon,
        max_uses: null,
        current_uses: 1000,
        min_purchase_amount: null,
      });
      mockPrisma.coupon_redemptions.count.mockResolvedValue(0);

      const result = await validateCouponService("SUMMER20", "student-123", new Decimal(100));

      expect(result.valid).toBe(true);
    });

    it("should handle coupon with no max_uses_per_student (unlimited per student)", async () => {
      mockPrisma.coupons.findFirst.mockResolvedValue({
        ...mockCoupon,
        max_uses_per_student: null,
        min_purchase_amount: null,
      });

      const result = await validateCouponService("SUMMER20", "student-123", new Decimal(100));

      expect(result.valid).toBe(true);
      // Should not check per-student redemption count
    });

    it("should handle coupon with empty applicable_categories (all categories)", async () => {
      mockPrisma.coupons.findFirst.mockResolvedValue({
        ...mockCoupon,
        applicable_categories: [],
        min_purchase_amount: null,
      });
      mockPrisma.coupon_redemptions.count.mockResolvedValue(0);

      const result = await validateCouponService(
        "SUMMER20",
        "student-123",
        new Decimal(100),
        CoverageCategory.EXAM
      );

      expect(result.valid).toBe(true);
    });

    it("should handle coupon with no valid_until (never expires)", async () => {
      mockPrisma.coupons.findFirst.mockResolvedValue({
        ...mockCoupon,
        valid_until: null,
        min_purchase_amount: null,
      });
      mockPrisma.coupon_redemptions.count.mockResolvedValue(0);

      const result = await validateCouponService("SUMMER20", "student-123", new Decimal(100));

      expect(result.valid).toBe(true);
    });
  });
});
