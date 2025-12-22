import { jest } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock coupon service
jest.unstable_mockModule("../../../src/services/db/fahrschule/couponService.js", () => ({
  __esModule: true,
  getCouponsService: jest.fn(),
  getCouponService: jest.fn(),
  getCouponByCodeService: jest.fn(),
  createCouponService: jest.fn(),
  updateCouponService: jest.fn(),
  deleteCouponService: jest.fn(),
  validateCouponService: jest.fn(),
  redeemCouponService: jest.fn(),
}));

// Mock translation helpers
jest.unstable_mockModule("../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn(() => "en"),
  createResponseMessages: jest.fn(() => ({})),
}));

jest.unstable_mockModule("../../../src/utils/translate.js", () => ({
  __esModule: true,
  translateSuccess: jest.fn(
    (key: string, _lang: string, params?: Record<string, any>) =>
      `Success: ${key} ${params ? JSON.stringify(params) : ""}`
  ),
  translateError: jest.fn((key: string) => `Error: ${key}`),
}));

// Import mocked services
const couponService = (await import("../../../src/services/db/fahrschule/couponService.js")) as any;

// Import controller functions dynamically after all mocks
const {
  getCouponsController,
  getCouponController,
  getCouponByCodeController,
  createCouponController,
  updateCouponController,
  deleteCouponController,
  validateCouponController,
  redeemCouponController,
} = await import("../../../src/controllers/fahrschule/coupon-controller.js");

describe("Coupon Controller Tests", () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  const mockCoupon = {
    id: "coupon-1",
    code: "SAVE10",
    name: "10% Off",
    discount_type: "PERCENTAGE",
    discount_value: new Decimal(10),
    is_active: true,
    valid_from: new Date("2024-01-01"),
    valid_until: new Date("2024-12-31"),
    current_uses: 5,
    max_uses: 100,
    redemptions: [],
    line_items: [],
  };

  beforeEach(() => {
    jest.clearAllMocks();

    mockReq = {
      body: {},
      params: {},
      query: {},
      getLanguage: jest.fn().mockReturnValue("en"),
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    mockNext = jest.fn();
  });

  describe("getCouponsController", () => {
    it("should return all coupons successfully", async () => {
      const mockCoupons = [mockCoupon, { ...mockCoupon, id: "coupon-2", code: "SUMMER20" }];
      couponService.getCouponsService.mockResolvedValue(mockCoupons);

      await getCouponsController(mockReq, mockRes, mockNext);

      expect(couponService.getCouponsService).toHaveBeenCalled();
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockCoupons,
      });
    });

    it("should call next on error", async () => {
      const error = new Error("Database error");
      couponService.getCouponsService.mockRejectedValue(error);

      await getCouponsController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe("getCouponController", () => {
    it("should return single coupon by ID", async () => {
      mockReq.params = { id: "coupon-1" };
      couponService.getCouponService.mockResolvedValue(mockCoupon);

      await getCouponController(mockReq, mockRes, mockNext);

      expect(couponService.getCouponService).toHaveBeenCalledWith("coupon-1");
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockCoupon,
      });
    });
  });

  describe("getCouponByCodeController", () => {
    it("should return coupon by code", async () => {
      mockReq.params = { code: "SAVE10" };
      couponService.getCouponByCodeService.mockResolvedValue(mockCoupon);

      await getCouponByCodeController(mockReq, mockRes, mockNext);

      expect(couponService.getCouponByCodeService).toHaveBeenCalledWith("SAVE10");
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockCoupon,
      });
    });

    it("should return 404 when coupon not found", async () => {
      mockReq.params = { code: "INVALID" };
      couponService.getCouponByCodeService.mockResolvedValue(null);

      await getCouponByCodeController(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(404);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: expect.stringContaining("payment.coupon_not_found"),
      });
    });
  });

  describe("createCouponController", () => {
    it("should create coupon successfully", async () => {
      mockReq.body = {
        code: "NEWCODE",
        name: "New Coupon",
        discount_type: "FIXED",
        discount_value: 25,
        valid_from: "2024-01-01",
      };

      const createdCoupon = {
        ...mockCoupon,
        id: "coupon-new",
        code: "NEWCODE",
        name: "New Coupon",
        discount_type: "FIXED",
        discount_value: new Decimal(25),
      };
      couponService.createCouponService.mockResolvedValue(createdCoupon);

      await createCouponController(mockReq, mockRes, mockNext);

      expect(couponService.createCouponService).toHaveBeenCalledWith(mockReq.body);
      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: expect.stringContaining("coupon.created"),
        data: createdCoupon,
      });
    });
  });

  describe("updateCouponController", () => {
    it("should update coupon successfully", async () => {
      mockReq.params = { id: "coupon-1" };
      mockReq.body = { name: "Updated Name", is_active: false };

      const updatedCoupon = { ...mockCoupon, name: "Updated Name", is_active: false };
      couponService.updateCouponService.mockResolvedValue(updatedCoupon);

      await updateCouponController(mockReq, mockRes, mockNext);

      expect(couponService.updateCouponService).toHaveBeenCalledWith("coupon-1", mockReq.body);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: expect.stringContaining("coupon.updated"),
        data: updatedCoupon,
      });
    });
  });

  describe("deleteCouponController", () => {
    it("should delete coupon successfully", async () => {
      mockReq.params = { id: "coupon-1" };
      couponService.deleteCouponService.mockResolvedValue(true);

      await deleteCouponController(mockReq, mockRes, mockNext);

      expect(couponService.deleteCouponService).toHaveBeenCalledWith("coupon-1");
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: expect.stringContaining("coupon.deleted"),
      });
    });
  });

  describe("validateCouponController", () => {
    it("should validate coupon successfully", async () => {
      mockReq.body = {
        code: "SAVE10",
        student_id: "student-1",
        purchase_amount: 100,
        category: "THEORY",
      };

      const validationResult = {
        valid: true,
        coupon: mockCoupon,
        discountAmount: new Decimal(10),
      };
      couponService.validateCouponService.mockResolvedValue(validationResult);

      await validateCouponController(mockReq, mockRes, mockNext);

      expect(couponService.validateCouponService).toHaveBeenCalledWith(
        "SAVE10",
        "student-1",
        expect.any(Object), // Decimal
        "THEORY"
      );
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        valid: true,
        message: expect.stringContaining("coupon.validated"),
        data: {
          discount_amount: 10,
          coupon: mockCoupon,
        },
      });
    });

    it("should return invalid when coupon validation fails", async () => {
      mockReq.body = {
        code: "EXPIRED",
        student_id: "student-1",
        purchase_amount: 100,
      };

      const validationResult = {
        valid: false,
        error: "COUPON_EXPIRED",
      };
      couponService.validateCouponService.mockResolvedValue(validationResult);

      await validateCouponController(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        valid: false,
        message: "COUPON_EXPIRED",
      });
    });
  });

  describe("redeemCouponController", () => {
    it("should redeem coupon successfully", async () => {
      mockReq.body = {
        coupon_id: "coupon-1",
        student_id: "student-1",
        transaction_id: "tx-1",
        discount_applied: 10,
      };

      const mockRedemption = {
        id: "redemption-1",
        coupon_id: "coupon-1",
        student_id: "student-1",
        transaction_id: "tx-1",
        discount_applied: new Decimal(10),
        coupon: mockCoupon,
        student: { id: "student-1", name: "Test Student" },
        transaction: { id: "tx-1" },
      };
      couponService.redeemCouponService.mockResolvedValue(mockRedemption);

      await redeemCouponController(mockReq, mockRes, mockNext);

      expect(couponService.redeemCouponService).toHaveBeenCalledWith(
        "coupon-1",
        "student-1",
        "tx-1",
        expect.any(Object) // Decimal
      );
      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: expect.stringContaining("coupon.redeemed"),
        data: mockRedemption,
      });
    });
  });
});
