import { jest, describe, it, expect, beforeAll, beforeEach, afterAll } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";
import type { CoverageCategory, DiscountType } from "@prisma/client";

// Silence console output during tests
const originalWarn = console.warn;
const originalError = console.error;
const originalLog = console.log;
beforeAll(() => {
  console.warn = jest.fn();
  console.error = jest.fn();
  console.log = jest.fn();
});
afterAll(() => {
  console.warn = originalWarn;
  console.error = originalError;
  console.log = originalLog;
});

/**
 * Helper to create a Decimal value for tests
 */
function toDecimal(value: number): Decimal {
  return new Decimal(value);
}

// Mock Prisma client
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
  $transaction: jest.fn((callback) => callback(mockPrisma)),
};

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock service translation helper
jest.unstable_mockModule("../../../../src/utils/service-translation-helper.js", () => ({
  __esModule: true,
  serviceMessages: {
    validation: {
      fieldRequired: (field: string) => `${field} is required`,
      recordNotFound: (entity: string) => `${entity} not found`,
      idRequired: (entity: string) => `${entity} ID is required`,
    },
  },
}));

// Import modules after mocking
let getCouponsService: any;
let getActiveCouponsService: any;
let getCouponService: any;
let getCouponByCodeService: any;
let createCouponService: any;
let updateCouponService: any;
let deleteCouponService: any;
let validateCouponService: any;
let redeemCouponService: any;
let BadRequestError: any;
let NotFoundError: any;

beforeAll(async () => {
  const couponModule = await import("../../../../src/services/db/fahrschule/couponService.js");
  getCouponsService = couponModule.getCouponsService;
  getActiveCouponsService = couponModule.getActiveCouponsService;
  getCouponService = couponModule.getCouponService;
  getCouponByCodeService = couponModule.getCouponByCodeService;
  createCouponService = couponModule.createCouponService;
  updateCouponService = couponModule.updateCouponService;
  deleteCouponService = couponModule.deleteCouponService;
  validateCouponService = couponModule.validateCouponService;
  redeemCouponService = couponModule.redeemCouponService;

  const errorModule = await import("../../../../src/middleware/appError.js");
  BadRequestError = errorModule.BadRequestError;
  NotFoundError = errorModule.NotFoundError;
});

beforeEach(() => {
  jest.clearAllMocks();
  // Reset default $transaction behavior
  mockPrisma.$transaction.mockImplementation((callback) => callback(mockPrisma));
});

// =============================================================================
// Test Data Helpers
// =============================================================================
const createMockCoupon = (overrides = {}) => ({
  id: "coupon-1",
  code: "DISCOUNT10",
  name: "10% Discount",
  description: "10% off on all purchases",
  discount_type: "PERCENTAGE" as DiscountType,
  discount_value: toDecimal(10),
  min_purchase_amount: toDecimal(50),
  max_discount_amount: toDecimal(100),
  max_uses: 100,
  current_uses: 0,
  max_uses_per_student: 2,
  applicable_categories: [] as CoverageCategory[],
  class_ids: [],
  is_active: true,
  valid_from: new Date("2020-01-01"),
  valid_until: new Date("2030-12-31"),
  deleted_at: null,
  created_at: new Date("2020-01-01"),
  updated_at: new Date("2020-01-01"),
  coupon_redemptions: [],
  invoice_line_items: [],
  ...overrides,
});

describe("CouponService", () => {
  // =============================================================================
  // getCouponsService Tests
  // =============================================================================
  describe("getCouponsService", () => {
    it("should return all non-deleted coupons ordered by created_at desc", async () => {
      const mockCoupons = [
        createMockCoupon({ id: "coupon-2", code: "SUMMER20", created_at: new Date("2024-02-01") }),
        createMockCoupon({ id: "coupon-1", code: "DISCOUNT10", created_at: new Date("2024-01-01") }),
      ];

      mockPrisma.coupons.findMany.mockResolvedValue(mockCoupons);

      const result = await getCouponsService();

      expect(result).toHaveLength(2);
      expect(result[0].code).toBe("SUMMER20");
      expect(mockPrisma.coupons.findMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        include: expect.objectContaining({
          coupon_redemptions: expect.any(Object),
          invoice_line_items: true,
        }),
        orderBy: { created_at: "desc" },
      });
    });

    it("should return empty array when no coupons exist", async () => {
      mockPrisma.coupons.findMany.mockResolvedValue([]);

      const result = await getCouponsService();

      expect(result).toEqual([]);
      expect(result).toHaveLength(0);
    });

    it("should include coupon_redemptions with Student relation", async () => {
      const mockCoupons = [
        createMockCoupon({
          coupon_redemptions: [
            { id: "redemption-1", Student: { id: "student-1", first_name: "Max" } },
          ],
        }),
      ];

      mockPrisma.coupons.findMany.mockResolvedValue(mockCoupons);

      const result = await getCouponsService();

      expect(result[0].coupon_redemptions).toHaveLength(1);
      expect(result[0].coupon_redemptions[0].Student.first_name).toBe("Max");
    });
  });

  // =============================================================================
  // getActiveCouponsService Tests
  // =============================================================================
  describe("getActiveCouponsService", () => {
    it("should return only active coupons within validity period", async () => {
      const activeCoupon = createMockCoupon({
        id: "active-coupon",
        is_active: true,
        valid_from: new Date("2020-01-01"),
        valid_until: new Date("2030-12-31"),
      });

      mockPrisma.coupons.findMany.mockResolvedValue([activeCoupon]);

      const result = await getActiveCouponsService();

      expect(result).toHaveLength(1);
      expect(result[0].is_active).toBe(true);
      expect(mockPrisma.coupons.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            is_active: true,
            deleted_at: null,
            valid_from: expect.any(Object),
            OR: expect.any(Array),
          }),
        })
      );
    });

    it("should exclude inactive coupons", async () => {
      mockPrisma.coupons.findMany.mockResolvedValue([]);

      const result = await getActiveCouponsService();

      expect(result).toEqual([]);
      expect(mockPrisma.coupons.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            is_active: true,
          }),
        })
      );
    });

    it("should include coupons with null valid_until (no expiration)", async () => {
      const noExpirationCoupon = createMockCoupon({
        id: "no-expiration",
        valid_until: null,
      });

      mockPrisma.coupons.findMany.mockResolvedValue([noExpirationCoupon]);

      const result = await getActiveCouponsService();

      expect(result).toHaveLength(1);
      expect(result[0].valid_until).toBeNull();
    });
  });

  // =============================================================================
  // getCouponService Tests
  // =============================================================================
  describe("getCouponService", () => {
    it("should return a coupon by ID with all relations", async () => {
      const mockCoupon = createMockCoupon();

      mockPrisma.coupons.findUnique.mockResolvedValue(mockCoupon);

      const result = await getCouponService("coupon-1");

      expect(result).toEqual(mockCoupon);
      expect(mockPrisma.coupons.findUnique).toHaveBeenCalledWith({
        where: { id: "coupon-1" },
        include: expect.objectContaining({
          coupon_redemptions: expect.any(Object),
          invoice_line_items: true,
        }),
      });
    });

    it("should throw NotFoundError when coupon does not exist", async () => {
      mockPrisma.coupons.findUnique.mockResolvedValue(null);

      await expect(getCouponService("non-existent")).rejects.toThrow(NotFoundError);
      await expect(getCouponService("non-existent")).rejects.toThrow("Coupon not found");
    });

    it("should include coupon_redemptions with Student data", async () => {
      const mockCouponWithRedemptions = createMockCoupon({
        coupon_redemptions: [
          {
            id: "redemption-1",
            discount_applied: toDecimal(15),
            Student: { id: "student-1", first_name: "Max", last_name: "Mustermann" },
          },
        ],
      });

      mockPrisma.coupons.findUnique.mockResolvedValue(mockCouponWithRedemptions);

      const result = await getCouponService("coupon-1");

      expect(result.coupon_redemptions).toHaveLength(1);
      expect(result.coupon_redemptions[0].Student.first_name).toBe("Max");
    });
  });

  // =============================================================================
  // getCouponByCodeService Tests
  // =============================================================================
  describe("getCouponByCodeService", () => {
    it("should find coupon by code case-insensitively", async () => {
      const mockCoupon = createMockCoupon({ code: "DISCOUNT10" });

      mockPrisma.coupons.findFirst.mockResolvedValue(mockCoupon);

      const result = await getCouponByCodeService("discount10");

      expect(result).toEqual(mockCoupon);
      expect(mockPrisma.coupons.findFirst).toHaveBeenCalledWith({
        where: {
          code: "DISCOUNT10", // Should be uppercase
          deleted_at: null,
        },
        include: expect.any(Object),
      });
    });

    it("should convert lowercase code to uppercase for lookup", async () => {
      mockPrisma.coupons.findFirst.mockResolvedValue(createMockCoupon());

      await getCouponByCodeService("summer20");

      expect(mockPrisma.coupons.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            code: "SUMMER20",
          }),
        })
      );
    });

    it("should return null for non-existent code", async () => {
      mockPrisma.coupons.findFirst.mockResolvedValue(null);

      const result = await getCouponByCodeService("INVALID");

      expect(result).toBeNull();
    });

    it("should not return deleted coupons", async () => {
      mockPrisma.coupons.findFirst.mockResolvedValue(null);

      await getCouponByCodeService("DELETED_COUPON");

      expect(mockPrisma.coupons.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            deleted_at: null,
          }),
        })
      );
    });
  });

  // =============================================================================
  // createCouponService Tests
  // =============================================================================
  describe("createCouponService", () => {
    const validCreateData = {
      code: "newcode",
      name: "New Discount",
      discount_type: "PERCENTAGE" as DiscountType,
      discount_value: 10,
    };

    it("should create a coupon with uppercase code", async () => {
      const createdCoupon = createMockCoupon({
        id: "new-coupon",
        code: "NEWCODE",
        name: "New Discount",
      });

      mockPrisma.coupons.findFirst.mockResolvedValue(null); // No duplicate
      mockPrisma.coupons.create.mockResolvedValue(createdCoupon);

      const result = await createCouponService(validCreateData);

      expect(result.code).toBe("NEWCODE");
      expect(mockPrisma.coupons.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            code: "NEWCODE",
          }),
        })
      );
    });

    it("should throw BadRequestError for duplicate code", async () => {
      mockPrisma.coupons.findFirst.mockResolvedValue(createMockCoupon()); // Duplicate exists

      await expect(createCouponService(validCreateData)).rejects.toThrow(BadRequestError);
      await expect(createCouponService(validCreateData)).rejects.toThrow(
        "A coupon with this code already exists"
      );
    });

    it("should create coupon with all optional fields", async () => {
      const fullCreateData = {
        ...validCreateData,
        description: "Full discount",
        min_purchase_amount: 50,
        max_discount_amount: 100,
        max_uses: 1000,
        max_uses_per_student: 5,
        applicable_categories: ["THEORY", "PRACTICE"] as CoverageCategory[],
        class_ids: ["class-B", "class-A"],
        is_active: true,
        valid_from: new Date("2024-01-01"),
        valid_until: new Date("2025-12-31"),
      };

      const createdCoupon = createMockCoupon({
        ...fullCreateData,
        code: "NEWCODE",
        discount_value: toDecimal(10),
        min_purchase_amount: toDecimal(50),
        max_discount_amount: toDecimal(100),
      });

      mockPrisma.coupons.findFirst.mockResolvedValue(null);
      mockPrisma.coupons.create.mockResolvedValue(createdCoupon);

      const result = await createCouponService(fullCreateData);

      expect(result.min_purchase_amount.toNumber()).toBe(50);
      expect(result.max_discount_amount.toNumber()).toBe(100);
      expect(result.applicable_categories).toContain("THEORY");
    });

    it("should create coupon with FIXED_AMOUNT discount type", async () => {
      const fixedDiscountData = {
        code: "FIXED50",
        name: "50 Euro Off",
        discount_type: "FIXED_AMOUNT" as DiscountType,
        discount_value: 50,
      };

      const createdCoupon = createMockCoupon({
        code: "FIXED50",
        discount_type: "FIXED_AMOUNT",
        discount_value: toDecimal(50),
      });

      mockPrisma.coupons.findFirst.mockResolvedValue(null);
      mockPrisma.coupons.create.mockResolvedValue(createdCoupon);

      const result = await createCouponService(fixedDiscountData);

      expect(result.discount_type).toBe("FIXED_AMOUNT");
      expect(result.discount_value.toNumber()).toBe(50);
    });

    it("should set default values when optional fields are not provided", async () => {
      mockPrisma.coupons.findFirst.mockResolvedValue(null);
      mockPrisma.coupons.create.mockResolvedValue(
        createMockCoupon({
          code: "NEWCODE",
          applicable_categories: [],
          class_ids: [],
          is_active: true,
        })
      );

      await createCouponService(validCreateData);

      expect(mockPrisma.coupons.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            applicable_categories: [],
            class_ids: [],
            is_active: true,
          }),
        })
      );
    });

    it("should generate a UUID for the coupon ID", async () => {
      mockPrisma.coupons.findFirst.mockResolvedValue(null);
      mockPrisma.coupons.create.mockResolvedValue(createMockCoupon());

      await createCouponService(validCreateData);

      expect(mockPrisma.coupons.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            id: expect.any(String),
          }),
        })
      );
    });

    it("should convert discount_value to Decimal", async () => {
      mockPrisma.coupons.findFirst.mockResolvedValue(null);
      mockPrisma.coupons.create.mockResolvedValue(createMockCoupon());

      await createCouponService({
        ...validCreateData,
        discount_value: 15.5,
      });

      expect(mockPrisma.coupons.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            discount_value: expect.any(Decimal),
          }),
        })
      );
    });
  });

  // =============================================================================
  // updateCouponService Tests
  // =============================================================================
  describe("updateCouponService", () => {
    const updateData = {
      name: "Updated Discount",
      discount_value: 20,
    };

    it("should update coupon successfully", async () => {
      const existingCoupon = createMockCoupon();
      const updatedCoupon = createMockCoupon({
        name: "Updated Discount",
        discount_value: toDecimal(20),
      });

      mockPrisma.coupons.findUnique.mockResolvedValue(existingCoupon);
      mockPrisma.coupons.update.mockResolvedValue(updatedCoupon);

      const result = await updateCouponService("coupon-1", updateData);

      expect(result.name).toBe("Updated Discount");
      expect(result.discount_value.toNumber()).toBe(20);
    });

    it("should throw NotFoundError when coupon does not exist", async () => {
      mockPrisma.coupons.findUnique.mockResolvedValue(null);

      await expect(updateCouponService("non-existent", updateData)).rejects.toThrow(NotFoundError);
      await expect(updateCouponService("non-existent", updateData)).rejects.toThrow(
        "Coupon not found"
      );
    });

    it("should check for duplicate code when updating code", async () => {
      const existingCoupon = createMockCoupon({ code: "OLDCODE" });

      mockPrisma.coupons.findUnique.mockResolvedValue(existingCoupon);
      mockPrisma.coupons.findFirst.mockResolvedValue(createMockCoupon({ id: "other-coupon" })); // Duplicate exists

      await expect(updateCouponService("coupon-1", { code: "NEWCODE" })).rejects.toThrow(
        "A coupon with this code already exists"
      );
    });

    it("should allow updating to same code (case insensitive)", async () => {
      const existingCoupon = createMockCoupon({ code: "MYCODE" });

      mockPrisma.coupons.findUnique.mockResolvedValue(existingCoupon);
      mockPrisma.coupons.update.mockResolvedValue(existingCoupon);

      // Same code, just different case - should not trigger duplicate check
      await expect(updateCouponService("coupon-1", { code: "mycode" })).resolves.not.toThrow();
    });

    it("should convert updated code to uppercase", async () => {
      const existingCoupon = createMockCoupon({ code: "OLDCODE" });
      const updatedCoupon = createMockCoupon({ code: "NEWCODE" });

      mockPrisma.coupons.findUnique.mockResolvedValue(existingCoupon);
      mockPrisma.coupons.findFirst.mockResolvedValue(null); // No duplicate
      mockPrisma.coupons.update.mockResolvedValue(updatedCoupon);

      await updateCouponService("coupon-1", { code: "newcode" });

      expect(mockPrisma.coupons.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            code: "NEWCODE",
          }),
        })
      );
    });

    it("should update is_active status", async () => {
      const existingCoupon = createMockCoupon({ is_active: true });
      const updatedCoupon = createMockCoupon({ is_active: false });

      mockPrisma.coupons.findUnique.mockResolvedValue(existingCoupon);
      mockPrisma.coupons.update.mockResolvedValue(updatedCoupon);

      const result = await updateCouponService("coupon-1", { is_active: false });

      expect(result.is_active).toBe(false);
    });

    it("should update validity period", async () => {
      const existingCoupon = createMockCoupon();
      const newValidFrom = new Date("2025-01-01");
      const newValidUntil = new Date("2025-12-31");
      const updatedCoupon = createMockCoupon({
        valid_from: newValidFrom,
        valid_until: newValidUntil,
      });

      mockPrisma.coupons.findUnique.mockResolvedValue(existingCoupon);
      mockPrisma.coupons.update.mockResolvedValue(updatedCoupon);

      const result = await updateCouponService("coupon-1", {
        valid_from: newValidFrom,
        valid_until: newValidUntil,
      });

      expect(result.valid_from).toEqual(newValidFrom);
      expect(result.valid_until).toEqual(newValidUntil);
    });

    it("should update applicable_categories", async () => {
      const existingCoupon = createMockCoupon({ applicable_categories: [] });
      const updatedCoupon = createMockCoupon({
        applicable_categories: ["THEORY", "PRACTICE"] as CoverageCategory[],
      });

      mockPrisma.coupons.findUnique.mockResolvedValue(existingCoupon);
      mockPrisma.coupons.update.mockResolvedValue(updatedCoupon);

      const result = await updateCouponService("coupon-1", {
        applicable_categories: ["THEORY", "PRACTICE"] as CoverageCategory[],
      });

      expect(result.applicable_categories).toContain("THEORY");
      expect(result.applicable_categories).toContain("PRACTICE");
    });

    it("should allow setting min_purchase_amount to null", async () => {
      const existingCoupon = createMockCoupon({ min_purchase_amount: toDecimal(50) });
      const updatedCoupon = createMockCoupon({ min_purchase_amount: null });

      mockPrisma.coupons.findUnique.mockResolvedValue(existingCoupon);
      mockPrisma.coupons.update.mockResolvedValue(updatedCoupon);

      const result = await updateCouponService("coupon-1", { min_purchase_amount: null });

      expect(result.min_purchase_amount).toBeNull();
    });
  });

  // =============================================================================
  // deleteCouponService Tests
  // =============================================================================
  describe("deleteCouponService", () => {
    it("should soft delete coupon by setting deleted_at", async () => {
      const existingCoupon = createMockCoupon();

      mockPrisma.coupons.findUnique.mockResolvedValue(existingCoupon);
      mockPrisma.coupons.update.mockResolvedValue({ ...existingCoupon, deleted_at: new Date() });

      const result = await deleteCouponService("coupon-1");

      expect(result).toBe(true);
      expect(mockPrisma.coupons.update).toHaveBeenCalledWith({
        where: { id: "coupon-1" },
        data: { deleted_at: expect.any(Date) },
      });
    });

    it("should throw NotFoundError when coupon does not exist", async () => {
      mockPrisma.coupons.findUnique.mockResolvedValue(null);

      await expect(deleteCouponService("non-existent")).rejects.toThrow(NotFoundError);
      await expect(deleteCouponService("non-existent")).rejects.toThrow("Coupon not found");
    });
  });

  // =============================================================================
  // validateCouponService Tests
  // =============================================================================
  describe("validateCouponService", () => {
    const validCoupon = createMockCoupon({
      id: "valid-coupon",
      code: "VALID10",
      is_active: true,
      valid_from: new Date("2020-01-01"),
      valid_until: new Date("2030-12-31"),
      max_uses: 100,
      current_uses: 0,
      max_uses_per_student: 2,
      min_purchase_amount: toDecimal(50),
      max_discount_amount: toDecimal(50),
      applicable_categories: [],
      discount_type: "PERCENTAGE",
      discount_value: toDecimal(10),
    });

    // --- Success Cases ---
    describe("Success Cases", () => {
      it("should return valid=true for a valid percentage coupon", async () => {
        mockPrisma.coupons.findFirst.mockResolvedValue(validCoupon);
        mockPrisma.coupon_redemptions.count.mockResolvedValue(0);

        const result = await validateCouponService("VALID10", "student-1", toDecimal(100));

        expect(result.valid).toBe(true);
        expect(result.coupon).toEqual(validCoupon);
        expect(result.discountAmount?.toNumber()).toBe(10); // 10% of 100
      });

      it("should calculate percentage discount correctly", async () => {
        const percentageCoupon = createMockCoupon({
          discount_type: "PERCENTAGE",
          discount_value: toDecimal(25),
          min_purchase_amount: null,
          max_discount_amount: null,
        });

        mockPrisma.coupons.findFirst.mockResolvedValue(percentageCoupon);
        mockPrisma.coupon_redemptions.count.mockResolvedValue(0);

        const result = await validateCouponService("CODE", "student-1", toDecimal(200));

        expect(result.valid).toBe(true);
        expect(result.discountAmount?.toNumber()).toBe(50); // 25% of 200
      });

      it("should calculate fixed discount correctly", async () => {
        const fixedCoupon = createMockCoupon({
          discount_type: "FIXED_AMOUNT",
          discount_value: toDecimal(30),
          min_purchase_amount: null,
          max_discount_amount: null,
        });

        mockPrisma.coupons.findFirst.mockResolvedValue(fixedCoupon);
        mockPrisma.coupon_redemptions.count.mockResolvedValue(0);

        const result = await validateCouponService("CODE", "student-1", toDecimal(100));

        expect(result.valid).toBe(true);
        expect(result.discountAmount?.toNumber()).toBe(30);
      });

      it("should not exceed purchase amount for fixed discount", async () => {
        const fixedCoupon = createMockCoupon({
          discount_type: "FIXED_AMOUNT",
          discount_value: toDecimal(100),
          min_purchase_amount: null,
          max_discount_amount: null,
        });

        mockPrisma.coupons.findFirst.mockResolvedValue(fixedCoupon);
        mockPrisma.coupon_redemptions.count.mockResolvedValue(0);

        // Purchase amount is 50, but coupon is for 100 off
        const result = await validateCouponService("CODE", "student-1", toDecimal(50));

        expect(result.valid).toBe(true);
        expect(result.discountAmount?.toNumber()).toBe(50); // Capped at purchase amount
      });

      it("should cap discount at max_discount_amount", async () => {
        const cappedCoupon = createMockCoupon({
          discount_type: "PERCENTAGE",
          discount_value: toDecimal(50), // 50%
          max_discount_amount: toDecimal(20), // But capped at 20
          min_purchase_amount: null,
        });

        mockPrisma.coupons.findFirst.mockResolvedValue(cappedCoupon);
        mockPrisma.coupon_redemptions.count.mockResolvedValue(0);

        const result = await validateCouponService("CODE", "student-1", toDecimal(100));

        expect(result.valid).toBe(true);
        expect(result.discountAmount?.toNumber()).toBe(20); // Capped at max_discount_amount
      });

      it("should validate coupon with applicable category matching", async () => {
        const categoryCoupon = createMockCoupon({
          applicable_categories: ["THEORY"] as CoverageCategory[],
          min_purchase_amount: null,
        });

        mockPrisma.coupons.findFirst.mockResolvedValue(categoryCoupon);
        mockPrisma.coupon_redemptions.count.mockResolvedValue(0);

        const result = await validateCouponService(
          "CODE",
          "student-1",
          toDecimal(100),
          "THEORY" as CoverageCategory
        );

        expect(result.valid).toBe(true);
      });

      it("should validate coupon when no category restriction and category provided", async () => {
        const noCategoryCoupon = createMockCoupon({
          applicable_categories: [],
          min_purchase_amount: null,
        });

        mockPrisma.coupons.findFirst.mockResolvedValue(noCategoryCoupon);
        mockPrisma.coupon_redemptions.count.mockResolvedValue(0);

        const result = await validateCouponService(
          "CODE",
          "student-1",
          toDecimal(100),
          "PRACTICE" as CoverageCategory
        );

        expect(result.valid).toBe(true);
      });
    });

    // --- Error Cases ---
    describe("Error Cases", () => {
      it("should return COUPON_NOT_FOUND for non-existent coupon", async () => {
        mockPrisma.coupons.findFirst.mockResolvedValue(null);

        const result = await validateCouponService("NOTEXIST", "student-1", toDecimal(100));

        expect(result.valid).toBe(false);
        expect(result.error).toBe("COUPON_NOT_FOUND");
      });

      it("should return COUPON_INACTIVE for inactive coupon", async () => {
        const inactiveCoupon = createMockCoupon({ is_active: false });

        mockPrisma.coupons.findFirst.mockResolvedValue(inactiveCoupon);

        const result = await validateCouponService("CODE", "student-1", toDecimal(100));

        expect(result.valid).toBe(false);
        expect(result.error).toBe("COUPON_INACTIVE");
      });

      it("should return COUPON_NOT_YET_VALID for future start date", async () => {
        const futureCoupon = createMockCoupon({
          valid_from: new Date("2099-01-01"),
        });

        mockPrisma.coupons.findFirst.mockResolvedValue(futureCoupon);

        const result = await validateCouponService("CODE", "student-1", toDecimal(100));

        expect(result.valid).toBe(false);
        expect(result.error).toBe("COUPON_NOT_YET_VALID");
      });

      it("should return COUPON_EXPIRED for past end date", async () => {
        const expiredCoupon = createMockCoupon({
          valid_until: new Date("2020-01-01"),
        });

        mockPrisma.coupons.findFirst.mockResolvedValue(expiredCoupon);

        const result = await validateCouponService("CODE", "student-1", toDecimal(100));

        expect(result.valid).toBe(false);
        expect(result.error).toBe("COUPON_EXPIRED");
      });

      it("should return COUPON_MAX_USES_REACHED when global limit exceeded", async () => {
        const maxedCoupon = createMockCoupon({
          max_uses: 100,
          current_uses: 100,
        });

        mockPrisma.coupons.findFirst.mockResolvedValue(maxedCoupon);

        const result = await validateCouponService("CODE", "student-1", toDecimal(100));

        expect(result.valid).toBe(false);
        expect(result.error).toBe("COUPON_MAX_USES_REACHED");
      });

      it("should return COUPON_MAX_USES_PER_STUDENT_REACHED when student limit exceeded", async () => {
        const studentLimitCoupon = createMockCoupon({
          max_uses_per_student: 2,
        });

        mockPrisma.coupons.findFirst.mockResolvedValue(studentLimitCoupon);
        mockPrisma.coupon_redemptions.count.mockResolvedValue(2); // Student has used 2 times

        const result = await validateCouponService("CODE", "student-1", toDecimal(100));

        expect(result.valid).toBe(false);
        expect(result.error).toBe("COUPON_MAX_USES_PER_STUDENT_REACHED");
      });

      it("should return COUPON_MIN_PURCHASE_NOT_MET when purchase amount too low", async () => {
        const minPurchaseCoupon = createMockCoupon({
          min_purchase_amount: toDecimal(100),
        });

        mockPrisma.coupons.findFirst.mockResolvedValue(minPurchaseCoupon);
        mockPrisma.coupon_redemptions.count.mockResolvedValue(0);

        const result = await validateCouponService("CODE", "student-1", toDecimal(50)); // Below minimum

        expect(result.valid).toBe(false);
        expect(result.error).toBe("COUPON_MIN_PURCHASE_NOT_MET");
        expect(result.minPurchase?.toNumber()).toBe(100);
      });

      it("should return COUPON_CATEGORY_NOT_APPLICABLE when category mismatch", async () => {
        const categoryCoupon = createMockCoupon({
          applicable_categories: ["THEORY"] as CoverageCategory[],
          min_purchase_amount: null,
        });

        mockPrisma.coupons.findFirst.mockResolvedValue(categoryCoupon);
        mockPrisma.coupon_redemptions.count.mockResolvedValue(0);

        const result = await validateCouponService(
          "CODE",
          "student-1",
          toDecimal(100),
          "PRACTICE" as CoverageCategory
        );

        expect(result.valid).toBe(false);
        expect(result.error).toBe("COUPON_CATEGORY_NOT_APPLICABLE");
      });
    });

    // --- Edge Cases ---
    describe("Edge Cases", () => {
      it("should handle coupon with null max_uses (unlimited)", async () => {
        const unlimitedCoupon = createMockCoupon({
          max_uses: null,
          current_uses: 10000,
          min_purchase_amount: null,
        });

        mockPrisma.coupons.findFirst.mockResolvedValue(unlimitedCoupon);
        mockPrisma.coupon_redemptions.count.mockResolvedValue(0);

        const result = await validateCouponService("CODE", "student-1", toDecimal(100));

        expect(result.valid).toBe(true);
      });

      it("should handle coupon with null max_uses_per_student (unlimited per student)", async () => {
        const unlimitedPerStudentCoupon = createMockCoupon({
          max_uses_per_student: null,
          min_purchase_amount: null,
        });

        mockPrisma.coupons.findFirst.mockResolvedValue(unlimitedPerStudentCoupon);
        // count should not be called when max_uses_per_student is null

        const result = await validateCouponService("CODE", "student-1", toDecimal(100));

        expect(result.valid).toBe(true);
        expect(mockPrisma.coupon_redemptions.count).not.toHaveBeenCalled();
      });

      it("should handle coupon with null valid_until (no expiration)", async () => {
        const noExpirationCoupon = createMockCoupon({
          valid_until: null,
          min_purchase_amount: null,
        });

        mockPrisma.coupons.findFirst.mockResolvedValue(noExpirationCoupon);
        mockPrisma.coupon_redemptions.count.mockResolvedValue(0);

        const result = await validateCouponService("CODE", "student-1", toDecimal(100));

        expect(result.valid).toBe(true);
      });

      it("should handle coupon with null min_purchase_amount", async () => {
        const noMinCoupon = createMockCoupon({
          min_purchase_amount: null,
        });

        mockPrisma.coupons.findFirst.mockResolvedValue(noMinCoupon);
        mockPrisma.coupon_redemptions.count.mockResolvedValue(0);

        const result = await validateCouponService("CODE", "student-1", toDecimal(1)); // Very small purchase

        expect(result.valid).toBe(true);
      });

      it("should handle exactly meeting min_purchase_amount", async () => {
        const exactMinCoupon = createMockCoupon({
          min_purchase_amount: toDecimal(100),
        });

        mockPrisma.coupons.findFirst.mockResolvedValue(exactMinCoupon);
        mockPrisma.coupon_redemptions.count.mockResolvedValue(0);

        const result = await validateCouponService("CODE", "student-1", toDecimal(100)); // Exactly 100

        expect(result.valid).toBe(true);
      });

      it("should handle 100% percentage discount", async () => {
        const fullDiscountCoupon = createMockCoupon({
          discount_type: "PERCENTAGE",
          discount_value: toDecimal(100),
          min_purchase_amount: null,
          max_discount_amount: null,
        });

        mockPrisma.coupons.findFirst.mockResolvedValue(fullDiscountCoupon);
        mockPrisma.coupon_redemptions.count.mockResolvedValue(0);

        const result = await validateCouponService("CODE", "student-1", toDecimal(100));

        expect(result.valid).toBe(true);
        expect(result.discountAmount?.toNumber()).toBe(100); // Full discount
      });

      it("should handle very small discount value", async () => {
        const smallDiscountCoupon = createMockCoupon({
          discount_type: "PERCENTAGE",
          discount_value: toDecimal(0.5), // 0.5%
          min_purchase_amount: null,
          max_discount_amount: null,
        });

        mockPrisma.coupons.findFirst.mockResolvedValue(smallDiscountCoupon);
        mockPrisma.coupon_redemptions.count.mockResolvedValue(0);

        const result = await validateCouponService("CODE", "student-1", toDecimal(1000));

        expect(result.valid).toBe(true);
        expect(result.discountAmount?.toNumber()).toBe(5); // 0.5% of 1000
      });
    });
  });

  // =============================================================================
  // redeemCouponService Tests
  // =============================================================================
  describe("redeemCouponService", () => {
    it("should create redemption record and increment usage count", async () => {
      const mockRedemption = {
        id: "redemption-1",
        coupon_id: "coupon-1",
        student_id: "student-1",
        transaction_id: "transaction-1",
        discount_applied: toDecimal(10),
        coupons: createMockCoupon(),
        Student: { id: "student-1", first_name: "Max" },
        CreditTransaction: { id: "transaction-1" },
      };

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          coupon_redemptions: {
            create: jest.fn().mockResolvedValue(mockRedemption),
          },
          coupons: {
            update: jest.fn().mockResolvedValue(createMockCoupon({ current_uses: 1 })),
          },
        };
        return callback(tx);
      });

      const result = await redeemCouponService(
        "coupon-1",
        "student-1",
        "transaction-1",
        toDecimal(10)
      );

      expect(result).toEqual(mockRedemption);
      expect(result.discount_applied.toNumber()).toBe(10);
    });

    it("should use transaction for atomicity", async () => {
      const mockRedemption = {
        id: "redemption-1",
        coupon_id: "coupon-1",
        student_id: "student-1",
        discount_applied: toDecimal(15),
        coupons: createMockCoupon(),
        Student: { id: "student-1" },
        CreditTransaction: { id: "tx-1" },
      };

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          coupon_redemptions: {
            create: jest.fn().mockResolvedValue(mockRedemption),
          },
          coupons: {
            update: jest.fn().mockResolvedValue({}),
          },
        };
        return callback(tx);
      });

      await redeemCouponService("coupon-1", "student-1", "tx-1", toDecimal(15));

      expect(mockPrisma.$transaction).toHaveBeenCalledWith(expect.any(Function));
    });

    it("should connect to coupon, student, and transaction", async () => {
      let createCallArgs: any = null;

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          coupon_redemptions: {
            create: jest.fn().mockImplementation((args: any) => {
              createCallArgs = args;
              return Promise.resolve({
                id: "redemption-1",
                coupon_id: "coupon-1",
                student_id: "student-1",
                discount_applied: toDecimal(20),
                coupons: createMockCoupon(),
                Student: { id: "student-1" },
                CreditTransaction: { id: "tx-1" },
              });
            }),
          },
          coupons: {
            update: jest.fn().mockResolvedValue({}),
          },
        };
        return callback(tx);
      });

      await redeemCouponService("coupon-1", "student-1", "tx-1", toDecimal(20));

      expect(createCallArgs.data).toMatchObject({
        coupons: { connect: { id: "coupon-1" } },
        Student: { connect: { id: "student-1" } },
        CreditTransaction: { connect: { id: "tx-1" } },
        discount_applied: expect.any(Decimal),
      });
    });

    it("should increment coupon current_uses", async () => {
      let updateCallArgs: any = null;

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          coupon_redemptions: {
            create: jest.fn().mockResolvedValue({
              id: "redemption-1",
              coupons: createMockCoupon(),
              Student: { id: "student-1" },
              CreditTransaction: { id: "tx-1" },
            }),
          },
          coupons: {
            update: jest.fn().mockImplementation((args: any) => {
              updateCallArgs = args;
              return Promise.resolve({});
            }),
          },
        };
        return callback(tx);
      });

      await redeemCouponService("coupon-1", "student-1", "tx-1", toDecimal(25));

      expect(updateCallArgs).toMatchObject({
        where: { id: "coupon-1" },
        data: { current_uses: { increment: 1 } },
      });
    });

    it("should include relations in the redemption response", async () => {
      const mockRedemption = {
        id: "redemption-1",
        coupon_id: "coupon-1",
        student_id: "student-1",
        discount_applied: toDecimal(30),
        coupons: createMockCoupon({ code: "REDEMPTION_TEST" }),
        Student: { id: "student-1", first_name: "Anna", last_name: "Schmidt" },
        CreditTransaction: { id: "tx-1", amount: toDecimal(100) },
      };

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          coupon_redemptions: {
            create: jest.fn().mockResolvedValue(mockRedemption),
          },
          coupons: {
            update: jest.fn().mockResolvedValue({}),
          },
        };
        return callback(tx);
      });

      const result = await redeemCouponService("coupon-1", "student-1", "tx-1", toDecimal(30));

      expect(result.coupons.code).toBe("REDEMPTION_TEST");
      expect(result.Student.first_name).toBe("Anna");
      expect(result.CreditTransaction.id).toBe("tx-1");
    });
  });

  // =============================================================================
  // Integration-like Tests (Multiple Operations)
  // =============================================================================
  describe("Integration Scenarios", () => {
    it("should create, validate, and redeem a coupon successfully", async () => {
      // 1. Create coupon
      const createData = {
        code: "NEWCOUPON",
        name: "New Coupon",
        discount_type: "PERCENTAGE" as DiscountType,
        discount_value: 15,
      };

      const createdCoupon = createMockCoupon({
        id: "new-coupon-id",
        code: "NEWCOUPON",
        discount_value: toDecimal(15),
        min_purchase_amount: null,
      });

      mockPrisma.coupons.findFirst.mockResolvedValue(null);
      mockPrisma.coupons.create.mockResolvedValue(createdCoupon);

      const created = await createCouponService(createData);
      expect(created.code).toBe("NEWCOUPON");

      // 2. Validate coupon
      mockPrisma.coupons.findFirst.mockResolvedValue(createdCoupon);
      mockPrisma.coupon_redemptions.count.mockResolvedValue(0);

      const validation = await validateCouponService("NEWCOUPON", "student-1", toDecimal(100));
      expect(validation.valid).toBe(true);
      expect(validation.discountAmount?.toNumber()).toBe(15);

      // 3. Redeem coupon
      const mockRedemption = {
        id: "redemption-1",
        discount_applied: toDecimal(15),
        coupons: createdCoupon,
        Student: { id: "student-1" },
        CreditTransaction: { id: "tx-1" },
      };

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          coupon_redemptions: {
            create: jest.fn().mockResolvedValue(mockRedemption),
          },
          coupons: {
            update: jest.fn().mockResolvedValue({ ...createdCoupon, current_uses: 1 }),
          },
        };
        return callback(tx);
      });

      const redeemed = await redeemCouponService(
        "new-coupon-id",
        "student-1",
        "tx-1",
        toDecimal(15)
      );
      expect(redeemed.discount_applied.toNumber()).toBe(15);
    });

    it("should prevent validation after coupon is deactivated", async () => {
      // First validation - coupon is active
      const activeCoupon = createMockCoupon({
        is_active: true,
        min_purchase_amount: null,
      });

      mockPrisma.coupons.findFirst.mockResolvedValue(activeCoupon);
      mockPrisma.coupon_redemptions.count.mockResolvedValue(0);

      const firstValidation = await validateCouponService("CODE", "student-1", toDecimal(100));
      expect(firstValidation.valid).toBe(true);

      // Deactivate coupon via update
      mockPrisma.coupons.findUnique.mockResolvedValue(activeCoupon);
      mockPrisma.coupons.update.mockResolvedValue({ ...activeCoupon, is_active: false });

      await updateCouponService("coupon-1", { is_active: false });

      // Second validation - coupon is now inactive
      mockPrisma.coupons.findFirst.mockResolvedValue({ ...activeCoupon, is_active: false });

      const secondValidation = await validateCouponService("CODE", "student-1", toDecimal(100));
      expect(secondValidation.valid).toBe(false);
      expect(secondValidation.error).toBe("COUPON_INACTIVE");
    });
  });
});
