/**
 * Payment Method Routes Integration Tests
 *
 * Tests the payment method API endpoints for:
 * - CRUD operations on payment methods
 * - Permission-based access control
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

// Mock payment method controller
const mockGetPaymentMethods = jest.fn();
const mockGetPaymentMethod = jest.fn();
const mockRegisterPaymentMethod = jest.fn();
const mockUpdatePaymentMethod = jest.fn();
const mockDeletePaymentMethod = jest.fn();

jest.unstable_mockModule("../../../../src/controllers/fahrschule/paymentMethodController.js", () => ({
  __esModule: true,
  getPaymentMethods: mockGetPaymentMethods,
  getPaymentMethod: mockGetPaymentMethod,
  registerPaymentMethod: mockRegisterPaymentMethod,
  updatePaymentMethod: mockUpdatePaymentMethod,
  deletePaymentMethod: mockDeletePaymentMethod,
}));

// Track middleware calls
let authenticatedAccount: any = null;
let hasRequiredPermission = true;

// Mock authentication middleware
jest.unstable_mockModule("../../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: jest.fn((req: any, res: any, next: any) => {
    if (!authenticatedAccount) {
      return res.status(401).json({ success: false, message: "Authentication required" });
    }
    req.account = authenticatedAccount;
    next();
  }),
  requirePermissions: jest.fn(
    (...requiredPermissions: string[]) =>
      (req: any, res: any, next: any) => {
        if (!hasRequiredPermission) {
          return res.status(403).json({
            success: false,
            message: "Insufficient permissions",
            required: requiredPermissions,
          });
        }
        next();
      }
  ),
}));

// Import after mocks
let paymentMethodRouter: any;

describe("Payment Method Routes Integration Tests", () => {
  let app: express.Application;

  const mockPaymentMethod = {
    id: "pm-1",
    name: "Überweisung",
    description: "Banküberweisung",
    is_active: true,
    created_at: new Date().toISOString(),
  };

  beforeAll(async () => {
    paymentMethodRouter = await import("../../../../src/routes/fahrschule/paymentMethodRoutes.js");
  });

  beforeEach(() => {
    jest.clearAllMocks();

    // Reset authentication state
    authenticatedAccount = {
      id: "admin-account-id",
      entity_type: "ADMIN",
      entity_id: "test-admin-id",
      fahrschule_id: "test-fahrschule-id",
      permissions: ["MANAGE_PAYMENTS"],
    };
    hasRequiredPermission = true;

    // Set up express app
    app = express();
    app.use(express.json());
    app.use("/api/v1/fahrschule/payment-methods", paymentMethodRouter.default);

    // Set up default mock implementations
    setupDefaultMocks();
  });

  function setupDefaultMocks() {
    mockGetPaymentMethods.mockImplementation((req: any, res: any) =>
      res.status(200).json([mockPaymentMethod])
    );
    mockGetPaymentMethod.mockImplementation((req: any, res: any) =>
      res.status(200).json(mockPaymentMethod)
    );
    mockRegisterPaymentMethod.mockImplementation((req: any, res: any) =>
      res.status(201).json(mockPaymentMethod)
    );
    mockUpdatePaymentMethod.mockImplementation((req: any, res: any) =>
      res.status(200).json({ ...mockPaymentMethod, ...req.body })
    );
    mockDeletePaymentMethod.mockImplementation((req: any, res: any) =>
      res.status(200).json({ deleted: { count: 1 }, message: "Datensätze gelöscht" })
    );
  }

  // ==========================================================================
  // GET /payment-methods
  // ==========================================================================

  describe("GET /payment-methods", () => {
    it("should return all payment methods with 200 status", async () => {
      const response = await request(app).get("/api/v1/fahrschule/payment-methods").expect(200);

      expect(Array.isArray(response.body)).toBe(true);
      expect(mockGetPaymentMethods).toHaveBeenCalledTimes(1);
    });

    it("should return 401 when not authenticated", async () => {
      authenticatedAccount = null;

      const response = await request(app).get("/api/v1/fahrschule/payment-methods").expect(401);

      expect(response.body.success).toBe(false);
    });

    it("should return 403 when missing MANAGE_PAYMENTS permission", async () => {
      hasRequiredPermission = false;

      await request(app).get("/api/v1/fahrschule/payment-methods").expect(403);
    });
  });

  // ==========================================================================
  // GET /payment-methods/:id
  // ==========================================================================

  describe("GET /payment-methods/:id", () => {
    it("should return single payment method with 200 status", async () => {
      const response = await request(app)
        .get("/api/v1/fahrschule/payment-methods/pm-1")
        .expect(200);

      expect(response.body.id).toBe("pm-1");
      expect(mockGetPaymentMethod).toHaveBeenCalledTimes(1);
    });

    it("should return 401 when not authenticated", async () => {
      authenticatedAccount = null;

      await request(app).get("/api/v1/fahrschule/payment-methods/pm-1").expect(401);
    });

    it("should return 404 when payment method not found", async () => {
      mockGetPaymentMethod.mockImplementation((req: any, res: any) =>
        res.status(404).json({ success: false, message: "Payment method not found" })
      );

      await request(app).get("/api/v1/fahrschule/payment-methods/non-existent").expect(404);
    });
  });

  // ==========================================================================
  // POST /payment-methods
  // ==========================================================================

  describe("POST /payment-methods", () => {
    const validPayload = {
      name: "EC-Karte",
      description: "EC-Kartenzahlung",
      is_active: true,
    };

    it("should create payment method with 201 status", async () => {
      const response = await request(app)
        .post("/api/v1/fahrschule/payment-methods")
        .send(validPayload)
        .expect(201);

      expect(response.body.id).toBe("pm-1");
      expect(mockRegisterPaymentMethod).toHaveBeenCalledTimes(1);
    });

    it("should return 401 when not authenticated", async () => {
      authenticatedAccount = null;

      await request(app).post("/api/v1/fahrschule/payment-methods").send(validPayload).expect(401);
    });

    it("should return 403 when missing permission", async () => {
      hasRequiredPermission = false;

      await request(app).post("/api/v1/fahrschule/payment-methods").send(validPayload).expect(403);
    });

    it("should create payment method with minimal data", async () => {
      await request(app)
        .post("/api/v1/fahrschule/payment-methods")
        .send({ name: "Cash" })
        .expect(201);
    });
  });

  // ==========================================================================
  // PATCH /payment-methods/:id
  // ==========================================================================

  describe("PATCH /payment-methods/:id", () => {
    const updatePayload = {
      name: "Updated Method",
      is_active: false,
    };

    it("should update payment method with 200 status", async () => {
      const response = await request(app)
        .patch("/api/v1/fahrschule/payment-methods/pm-1")
        .send(updatePayload)
        .expect(200);

      expect(mockUpdatePaymentMethod).toHaveBeenCalledTimes(1);
    });

    it("should return 401 when not authenticated", async () => {
      authenticatedAccount = null;

      await request(app)
        .patch("/api/v1/fahrschule/payment-methods/pm-1")
        .send(updatePayload)
        .expect(401);
    });

    it("should return 403 when missing permission", async () => {
      hasRequiredPermission = false;

      await request(app)
        .patch("/api/v1/fahrschule/payment-methods/pm-1")
        .send(updatePayload)
        .expect(403);
    });
  });

  // ==========================================================================
  // DELETE /payment-methods
  // ==========================================================================

  describe("DELETE /payment-methods", () => {
    it("should delete payment methods with 200 status", async () => {
      const response = await request(app)
        .delete("/api/v1/fahrschule/payment-methods")
        .send({ id: ["pm-1", "pm-2"] })
        .expect(200);

      expect(response.body.deleted).toBeDefined();
      expect(mockDeletePaymentMethod).toHaveBeenCalledTimes(1);
    });

    it("should return 401 when not authenticated", async () => {
      authenticatedAccount = null;

      await request(app)
        .delete("/api/v1/fahrschule/payment-methods")
        .send({ id: ["pm-1"] })
        .expect(401);
    });

    it("should return 403 when missing permission", async () => {
      hasRequiredPermission = false;

      await request(app)
        .delete("/api/v1/fahrschule/payment-methods")
        .send({ id: ["pm-1"] })
        .expect(403);
    });
  });
});
