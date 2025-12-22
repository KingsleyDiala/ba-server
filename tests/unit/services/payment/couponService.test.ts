import { jest } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock prisma
jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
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
    $transaction: jest.fn(),
  },
}));

// Import modules after mocking
const prisma = (await import("../../../../src/prismaClient.js")).default as any;

const {
  getCouponsService,
  getCouponService,
  getCouponByCodeService,
  createCouponService,
  updateCouponService,
  deleteCouponService,
  validateCouponService,
  redeemCouponService,
} = await import("../../../../src/services/db/fahrschule/couponService.js");

describe("CouponService", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("getCouponsService", () => {
    it("should return all non-deleted coupons", async () => {
      const mockCoupons = [
        { id: "1", code: "DISCOUNT10", is_active: true },
        { id: "2", code: "SUMMER20", is_active: true },
      ];

      prisma.coupons.findMany.mockResolvedValue(mockCoupons);

      const result = await getCouponsService();

      expect(prisma.coupons.findMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        include: expect.any(Object),
        orderBy: { created_at: "desc" },
      });
      expect(result).toHaveLength(2);
    });
  });

  describe("getCouponByCodeService", () => {
    it("should find coupon by code case-insensitively", async () => {
      const mockCoupon = { id: "1", code: "DISCOUNT10" };

      prisma.coupons.findFirst.mockResolvedValue(mockCoupon);

      const result = await getCouponByCodeService("discount10");

      expect(prisma.coupons.findFirst).toHaveBeenCalledWith({
        where: { code: "DISCOUNT10", deleted_at: null },
        include: expect.any(Object),
      });
      expect(result).toEqual(mockCoupon);
    });

    it("should return null for non-existent code", async () => {
      prisma.coupons.findFirst.mockResolvedValue(null);

      const result = await getCouponByCodeService("INVALID");

      expect(result).toBeNull();
    });
  });

  describe("createCouponService", () => {
    it("should create a coupon with uppercase code", async () => {
      const mockCreated = {
        id: "1",
        code: "NEWCODE",
        name: "New Discount",
        discount_type: "PERCENTAGE",
        discount_value: new Decimal(10),
      };

      prisma.coupons.findFirst.mockResolvedValue(null);
      prisma.coupons.create.mockResolvedValue(mockCreated);

      const result = await createCouponService({
        code: "newcode",
        name: "New Discount",
        discount_type: "PERCENTAGE",
        discount_value: 10,
      });

      expect(prisma.coupons.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            code: "NEWCODE", // Should be uppercase
          }),
        })
      );
      expect(result.code).toBe("NEWCODE");
    });

    it("should throw error for duplicate code", async () => {
      prisma.coupons.findFirst.mockResolvedValue({ id: "existing" });

      await expect(
        createCouponService({
          code: "EXISTING",
          name: "Test",
          discount_type: "FIXED_AMOUNT",
          discount_value: 10,
        })
      ).rejects.toThrow("A coupon with this code already exists");
    });
  });

  describe("validateCouponService", () => {
    const validCoupon = {
      id: "1",
      code: "VALID10",
      is_active: true,
      valid_from: new Date("2020-01-01"),
      valid_until: new Date("2030-12-31"),
      max_uses: 100,
      current_uses: 0,
      max_uses_per_student: 2,
      min_purchase_amount: new Decimal(50),
      max_discount_amount: new Decimal(50),
      applicable_categories: [],
      discount_type: "PERCENTAGE",
      discount_value: new Decimal(10),
    };

    it("should return valid for correct coupon", async () => {
      prisma.coupons.findFirst.mockResolvedValue(validCoupon);
      prisma.coupon_redemptions.count.mockResolvedValue(0);

      const result = await validateCouponService("VALID10", "S1", new Decimal(100));

      expect(result.valid).toBe(true);
      expect(result.discountAmount?.toNumber()).toBe(10); // 10% of 100
    });

    it("should return error for non-existent coupon", async () => {
      prisma.coupons.findFirst.mockResolvedValue(null);

      const result = await validateCouponService("NOTEXIST", "S1", new Decimal(100));

      expect(result.valid).toBe(false);
      expect(result.error).toBe("COUPON_NOT_FOUND");
    });

    it("should return error for inactive coupon", async () => {
      prisma.coupons.findFirst.mockResolvedValue({
        ...validCoupon,
        is_active: false,
      });

      const result = await validateCouponService("VALID10", "S1", new Decimal(100));

      expect(result.valid).toBe(false);
      expect(result.error).toBe("COUPON_INACTIVE");
    });

    it("should return error for expired coupon", async () => {
      prisma.coupons.findFirst.mockResolvedValue({
        ...validCoupon,
        valid_until: new Date("2020-01-01"),
      });

      const result = await validateCouponService("VALID10", "S1", new Decimal(100));

      expect(result.valid).toBe(false);
      expect(result.error).toBe("COUPON_EXPIRED");
    });

    it("should return error when max uses reached", async () => {
      prisma.coupons.findFirst.mockResolvedValue({
        ...validCoupon,
        current_uses: 100,
      });

      const result = await validateCouponService("VALID10", "S1", new Decimal(100));

      expect(result.valid).toBe(false);
      expect(result.error).toBe("COUPON_MAX_USES_REACHED");
    });

    it("should return error when max uses per student reached", async () => {
      prisma.coupons.findFirst.mockResolvedValue(validCoupon);
      prisma.coupon_redemptions.count.mockResolvedValue(2);

      const result = await validateCouponService("VALID10", "S1", new Decimal(100));

      expect(result.valid).toBe(false);
      expect(result.error).toBe("COUPON_MAX_USES_PER_STUDENT_REACHED");
    });

    it("should return error when min purchase not met", async () => {
      prisma.coupons.findFirst.mockResolvedValue(validCoupon);
      prisma.coupon_redemptions.count.mockResolvedValue(0);

      const result = await validateCouponService("VALID10", "S1", new Decimal(30)); // Less than min 50

      expect(result.valid).toBe(false);
      expect(result.error).toBe("COUPON_MIN_PURCHASE_NOT_MET");
    });

    it("should cap discount at max_discount_amount", async () => {
      prisma.coupons.findFirst.mockResolvedValue({
        ...validCoupon,
        discount_type: "PERCENTAGE",
        discount_value: new Decimal(50), // 50%
        max_discount_amount: new Decimal(20), // But capped at 20
      });
      prisma.coupon_redemptions.count.mockResolvedValue(0);

      const result = await validateCouponService("VALID10", "S1", new Decimal(100));

      expect(result.valid).toBe(true);
      expect(result.discountAmount?.toNumber()).toBe(20); // Capped at 20
    });

    it("should calculate fixed discount correctly", async () => {
      prisma.coupons.findFirst.mockResolvedValue({
        ...validCoupon,
        discount_type: "FIXED",
        discount_value: new Decimal(15),
        min_purchase_amount: null,
        max_discount_amount: null,
      });
      prisma.coupon_redemptions.count.mockResolvedValue(0);

      const result = await validateCouponService("VALID10", "S1", new Decimal(100));

      expect(result.valid).toBe(true);
      expect(result.discountAmount?.toNumber()).toBe(15);
    });

    it("should check category applicability", async () => {
      prisma.coupons.findFirst.mockResolvedValue({
        ...validCoupon,
        applicable_categories: ["THEORY"],
        min_purchase_amount: null,
      });
      prisma.coupon_redemptions.count.mockResolvedValue(0);

      const result = await validateCouponService("VALID10", "S1", new Decimal(100), "PRACTICE");

      expect(result.valid).toBe(false);
      expect(result.error).toBe("COUPON_CATEGORY_NOT_APPLICABLE");
    });
  });

  describe("redeemCouponService", () => {
    it("should create redemption and increment usage count", async () => {
      const mockRedemption = {
        id: "r1",
        coupon_id: "c1",
        student_id: "s1",
        transaction_id: "t1",
        discount_applied: new Decimal(10),
      };

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          coupon_redemptions: {
            create: jest.fn<any>().mockResolvedValue(mockRedemption),
          },
          coupons: {
            update: jest.fn(),
          },
        };
        return fn(tx);
      });

      const result = await redeemCouponService("c1", "s1", "t1", new Decimal(10));

      expect(result).toEqual(mockRedemption);
    });
  });
});
