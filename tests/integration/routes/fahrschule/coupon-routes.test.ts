/**
 * Coupon Routes Integration Tests
 *
 * Tests the coupon API endpoints for:
 * - Getting all coupons
 * - Getting coupon by code
 * - Getting single coupon by ID
 * - Creating coupons
 * - Updating coupons
 * - Deleting coupons
 * - Validating coupons
 * - Redeeming coupons
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import request from "supertest";
import express from "express";

// Mock express-rate-limit
jest.unstable_mockModule("express-rate-limit", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn((fn: any) => fn),
}));

// Mock audit log middleware
jest.unstable_mockModule("../../../../src/middleware/auditLogMiddleware.js", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock coupon controllers
const mockGetCouponsController = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: [] })
);
const mockGetCouponController = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: {} })
);
const mockGetCouponByCodeController = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: {} })
);
const mockCreateCouponController = jest.fn((req: any, res: any) =>
  res.status(201).json({ success: true, data: {} })
);
const mockUpdateCouponController = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: {} })
);
const mockDeleteCouponController = jest.fn((req: any, res: any) =>
  res.json({ success: true, message: "Deleted" })
);
const mockValidateCouponController = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: {} })
);
const mockRedeemCouponController = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: {} })
);

jest.unstable_mockModule(
  "../../../../src/controllers/fahrschule/coupon-controller.js",
  () => ({
    __esModule: true,
    getCouponsController: mockGetCouponsController,
    getCouponController: mockGetCouponController,
    getCouponByCodeController: mockGetCouponByCodeController,
    createCouponController: mockCreateCouponController,
    updateCouponController: mockUpdateCouponController,
    deleteCouponController: mockDeleteCouponController,
    validateCouponController: mockValidateCouponController,
    redeemCouponController: mockRedeemCouponController,
  })
);

// Mock validators
jest.unstable_mockModule(
  "../../../../src/middleware/validators/fahrschule/coupon-validation-middleware.js",
  () => ({
    __esModule: true,
    createCouponValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    updateCouponValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    validateCouponValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    redeemCouponValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
  })
);

// Control flags for middleware behavior
let shouldAuthenticate = true;

// Mock account auth middleware
const mockAuthenticateAccount = jest.fn((req: any, res: any, next: any) => {
  if (!shouldAuthenticate) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }
  req.account = {
    id: "account-123",
    entity_type: "ADMIN",
    entity_id: "admin-123",
    permissions: ["MANAGE_COUPONS", "READ_COUPONS"],
  };
  next();
});

jest.unstable_mockModule("../../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: mockAuthenticateAccount,
  requirePermissions: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

describe("Coupon Routes Integration Tests", () => {
  let app: express.Express;
  let couponRoutes: any;

  beforeAll(async () => {
    // Import route after mocks are set up
    const routeModule = await import(
      "../../../../src/routes/fahrschule/coupon-routes.js"
    );
    couponRoutes = routeModule.default;

    // Set up Express app
    app = express();
    app.use(express.json());
    app.use("/api/v1/fahrschule/coupons", couponRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldAuthenticate = true;
  });

  describe("Authentication", () => {
    it("should return 401 for unauthenticated requests to get coupons", async () => {
      shouldAuthenticate = false;

      await request(app).get("/api/v1/fahrschule/coupons").expect(401);
    });

    it("should return 401 for unauthenticated requests to create coupon", async () => {
      shouldAuthenticate = false;

      await request(app)
        .post("/api/v1/fahrschule/coupons")
        .send({ code: "TEST10", discount_type: "PERCENTAGE" })
        .expect(401);
    });

    it("should allow authenticated requests", async () => {
      mockGetCouponsController.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/coupons")
        .expect(200);

      expect(response.body.success).toBe(true);
    });
  });

  describe("GET /coupons", () => {
    it("should get all coupons", async () => {
      const mockData = [
        {
          id: "coupon-1",
          code: "SUMMER2024",
          discount_type: "PERCENTAGE",
          discount_value: 10,
          is_active: true,
          uses_remaining: 50,
        },
        {
          id: "coupon-2",
          code: "WELCOME50",
          discount_type: "FIXED",
          discount_value: 50,
          is_active: true,
          uses_remaining: null,
        },
        {
          id: "coupon-3",
          code: "EXPIRED",
          discount_type: "PERCENTAGE",
          discount_value: 20,
          is_active: false,
          uses_remaining: 0,
        },
      ];
      mockGetCouponsController.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/coupons")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(3);
      expect(mockGetCouponsController).toHaveBeenCalled();
    });

    it("should return empty array when no coupons exist", async () => {
      mockGetCouponsController.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/coupons")
        .expect(200);

      expect(response.body.data).toHaveLength(0);
    });
  });

  describe("GET /coupons/code/:code", () => {
    it("should get coupon by code", async () => {
      const mockCoupon = {
        id: "coupon-123",
        code: "SUMMER2024",
        discount_type: "PERCENTAGE",
        discount_value: 15,
        is_active: true,
        valid_from: "2024-06-01",
        valid_until: "2024-08-31",
      };
      mockGetCouponByCodeController.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockCoupon });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/coupons/code/SUMMER2024")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.code).toBe("SUMMER2024");
      expect(mockGetCouponByCodeController).toHaveBeenCalled();
    });

    it("should pass code parameter correctly", async () => {
      mockGetCouponByCodeController.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/coupons/code/TEST-CODE-123")
        .expect(200);

      expect(response.body.params.code).toBe("TEST-CODE-123");
    });
  });

  describe("GET /coupons/:id", () => {
    it("should get a single coupon by ID", async () => {
      const mockCoupon = {
        id: "coupon-123",
        code: "NEWSTUDENT",
        discount_type: "FIXED",
        discount_value: 100,
        is_active: true,
        max_uses: 100,
        uses_remaining: 75,
        valid_from: "2024-01-01",
        valid_until: "2024-12-31",
        min_purchase_amount: 200,
        applicable_services: ["LESSON_STANDARD", "LESSON_HIGHWAY"],
      };
      mockGetCouponController.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockCoupon });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/coupons/coupon-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe("coupon-123");
      expect(response.body.data.code).toBe("NEWSTUDENT");
      expect(mockGetCouponController).toHaveBeenCalled();
    });

    it("should pass id parameter correctly", async () => {
      mockGetCouponController.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/coupons/test-coupon-id")
        .expect(200);

      expect(response.body.params.id).toBe("test-coupon-id");
    });
  });

  describe("POST /coupons", () => {
    it("should create a new percentage coupon", async () => {
      const couponData = {
        code: "NEWYEAR25",
        discount_type: "PERCENTAGE",
        discount_value: 25,
        max_uses: 100,
        valid_from: "2025-01-01",
        valid_until: "2025-01-31",
      };
      const mockCreated = {
        id: "coupon-new",
        ...couponData,
        is_active: true,
        uses_remaining: 100,
        created_at: new Date().toISOString(),
      };
      mockCreateCouponController.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: mockCreated });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/coupons")
        .send(couponData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.code).toBe("NEWYEAR25");
      expect(response.body.data.discount_type).toBe("PERCENTAGE");
      expect(mockCreateCouponController).toHaveBeenCalled();
    });

    it("should create a new fixed amount coupon", async () => {
      const couponData = {
        code: "SAVE50",
        discount_type: "FIXED",
        discount_value: 50,
        min_purchase_amount: 150,
      };
      mockCreateCouponController.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "coupon-new", ...couponData },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/coupons")
        .send(couponData)
        .expect(201);

      expect(response.body.data.discount_type).toBe("FIXED");
      expect(response.body.data.discount_value).toBe(50);
    });
  });

  describe("PUT /coupons/:id", () => {
    it("should update a coupon", async () => {
      const updateData = {
        discount_value: 30,
        max_uses: 200,
      };
      mockUpdateCouponController.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            id: "coupon-123",
            code: "SUMMER2024",
            ...updateData,
          },
        });
      });

      const response = await request(app)
        .put("/api/v1/fahrschule/coupons/coupon-123")
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.discount_value).toBe(30);
      expect(response.body.data.max_uses).toBe(200);
      expect(mockUpdateCouponController).toHaveBeenCalled();
    });

    it("should deactivate a coupon", async () => {
      mockUpdateCouponController.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { id: "coupon-123", is_active: false },
        });
      });

      const response = await request(app)
        .put("/api/v1/fahrschule/coupons/coupon-123")
        .send({ is_active: false })
        .expect(200);

      expect(response.body.data.is_active).toBe(false);
    });
  });

  describe("DELETE /coupons/:id", () => {
    it("should delete a coupon", async () => {
      mockDeleteCouponController.mockImplementation((req: any, res: any) => {
        res.json({ success: true, message: "Coupon deleted successfully" });
      });

      const response = await request(app)
        .delete("/api/v1/fahrschule/coupons/coupon-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe("Coupon deleted successfully");
      expect(mockDeleteCouponController).toHaveBeenCalled();
    });

    it("should pass id parameter correctly", async () => {
      mockDeleteCouponController.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .delete("/api/v1/fahrschule/coupons/test-delete-id")
        .expect(200);

      expect(response.body.params.id).toBe("test-delete-id");
    });
  });

  describe("POST /coupons/validate", () => {
    it("should validate a coupon", async () => {
      const validateData = {
        code: "SUMMER2024",
        student_id: "student-123",
        purchase_amount: 300,
      };
      mockValidateCouponController.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            valid: true,
            coupon: {
              id: "coupon-1",
              code: "SUMMER2024",
              discount_type: "PERCENTAGE",
              discount_value: 15,
            },
            discount_amount: 45,
            final_amount: 255,
          },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/coupons/validate")
        .send(validateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.valid).toBe(true);
      expect(response.body.data.discount_amount).toBe(45);
      expect(mockValidateCouponController).toHaveBeenCalled();
    });

    it("should return invalid for expired coupon", async () => {
      mockValidateCouponController.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            valid: false,
            reason: "Coupon has expired",
          },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/coupons/validate")
        .send({ code: "EXPIRED2023" })
        .expect(200);

      expect(response.body.data.valid).toBe(false);
      expect(response.body.data.reason).toBe("Coupon has expired");
    });

    it("should return invalid for minimum purchase not met", async () => {
      mockValidateCouponController.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            valid: false,
            reason: "Minimum purchase amount not met",
            min_purchase_amount: 200,
          },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/coupons/validate")
        .send({ code: "BIGSPENDER", purchase_amount: 100 })
        .expect(200);

      expect(response.body.data.valid).toBe(false);
      expect(response.body.data.min_purchase_amount).toBe(200);
    });
  });

  describe("POST /coupons/redeem", () => {
    it("should redeem a coupon", async () => {
      const redeemData = {
        code: "SUMMER2024",
        student_id: "student-123",
        invoice_id: "invoice-456",
        purchase_amount: 300,
      };
      mockRedeemCouponController.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            redemption_id: "redemption-new",
            coupon_id: "coupon-1",
            discount_amount: 45,
            redeemed_at: new Date().toISOString(),
          },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/coupons/redeem")
        .send(redeemData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.redemption_id).toBe("redemption-new");
      expect(response.body.data.discount_amount).toBe(45);
      expect(mockRedeemCouponController).toHaveBeenCalled();
    });

    it("should pass redemption data to controller", async () => {
      mockRedeemCouponController.mockImplementation((req: any, res: any) => {
        res.json({ success: true, body: req.body });
      });

      const redeemData = {
        code: "TEST-CODE",
        student_id: "student-test",
        invoice_id: "invoice-test",
      };

      const response = await request(app)
        .post("/api/v1/fahrschule/coupons/redeem")
        .send(redeemData)
        .expect(200);

      expect(response.body.body.code).toBe("TEST-CODE");
      expect(response.body.body.student_id).toBe("student-test");
    });
  });

  describe("Discount Types", () => {
    it("should handle PERCENTAGE discount type", async () => {
      mockValidateCouponController.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            valid: true,
            coupon: { discount_type: "PERCENTAGE", discount_value: 20 },
            discount_amount: 60,
            final_amount: 240,
          },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/coupons/validate")
        .send({ code: "PERCENT20", purchase_amount: 300 })
        .expect(200);

      expect(response.body.data.coupon.discount_type).toBe("PERCENTAGE");
      expect(response.body.data.discount_amount).toBe(60);
    });

    it("should handle FIXED discount type", async () => {
      mockValidateCouponController.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            valid: true,
            coupon: { discount_type: "FIXED", discount_value: 50 },
            discount_amount: 50,
            final_amount: 250,
          },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/coupons/validate")
        .send({ code: "FIXED50", purchase_amount: 300 })
        .expect(200);

      expect(response.body.data.coupon.discount_type).toBe("FIXED");
      expect(response.body.data.discount_amount).toBe(50);
    });
  });

  describe("Response Format", () => {
    it("should return consistent success response format", async () => {
      mockGetCouponsController.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/coupons")
        .expect(200);

      expect(response.body).toHaveProperty("success");
      expect(response.body).toHaveProperty("data");
    });

    it("should return consistent error response format", async () => {
      shouldAuthenticate = false;

      const response = await request(app)
        .get("/api/v1/fahrschule/coupons")
        .expect(401);

      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });
  });
});
