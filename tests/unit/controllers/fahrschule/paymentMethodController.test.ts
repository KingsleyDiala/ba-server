import { jest, describe, it, expect, beforeAll, beforeEach, afterAll } from "@jest/globals";
import type { Request, Response, NextFunction } from "express";

// Silence console.warn and console.error during tests
const originalWarn = console.warn;
const originalError = console.error;
beforeAll(() => {
  console.warn = jest.fn();
  console.error = jest.fn();
});
afterAll(() => {
  console.warn = originalWarn;
  console.error = originalError;
});

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock the payment method service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/paymentMethods.js", () => ({
  __esModule: true,
  getAllPaymentMethods: jest.fn() as jest.Mock<any>,
  getPaymentMethod: jest.fn() as jest.Mock<any>,
  createPaymentMethod: jest.fn() as jest.Mock<any>,
  updatePaymentMethod: jest.fn() as jest.Mock<any>,
  deletePaymentMethods: jest.fn() as jest.Mock<any>,
}));

// Mock response translation helper
jest.unstable_mockModule("../../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn().mockReturnValue("de"),
  createResponseMessages: jest.fn().mockReturnValue({
    general: {
      recordsDeleted: () => "Datensätze gelöscht",
    },
  }),
}));

// Helper to create mock request/response
function createMockReqRes(
  overrides: {
    params?: Record<string, string>;
    query?: Record<string, string>;
    body?: Record<string, any>;
  } = {}
) {
  const req = {
    params: overrides.params || {},
    query: overrides.query || {},
    body: overrides.body || {},
    ip: "127.0.0.1",
    get: jest.fn().mockReturnValue("test-user-agent"),
    headers: { "accept-language": "de" },
  } as unknown as Request;

  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
    send: jest.fn().mockReturnThis(),
  } as unknown as Response;

  const next = jest.fn() as NextFunction;

  return { req, res, next };
}

// ============================================================================
// Payment Method Controller Tests
// ============================================================================

describe("Payment Method Controller", () => {
  let paymentMethodService: any;
  let controller: any;

  const mockPaymentMethod = {
    id: "pm-1",
    name: "Überweisung",
    description: "Banküberweisung",
    is_active: true,
    created_at: new Date("2025-01-15T10:00:00Z"),
    updated_at: new Date("2025-01-15T10:00:00Z"),
  };

  const mockPaymentMethod2 = {
    id: "pm-2",
    name: "EC-Karte",
    description: "EC-Kartenzahlung",
    is_active: true,
    created_at: new Date("2025-01-15T11:00:00Z"),
    updated_at: new Date("2025-01-15T11:00:00Z"),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    paymentMethodService = await import(
      "../../../../src/services/db/fahrschule/paymentMethods.js"
    );
    controller = await import(
      "../../../../src/controllers/fahrschule/paymentMethodController.js"
    );
  });

  // ==========================================================================
  // GET /payment-methods
  // ==========================================================================

  describe("getPaymentMethods", () => {
    it("should return all payment methods with 200 status", async () => {
      const { req, res, next } = createMockReqRes();
      const mockPaymentMethods = [mockPaymentMethod, mockPaymentMethod2];

      (paymentMethodService.getAllPaymentMethods as jest.Mock).mockResolvedValue(mockPaymentMethods);

      await controller.getPaymentMethods(req, res, next);

      expect(paymentMethodService.getAllPaymentMethods).toHaveBeenCalledTimes(1);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockPaymentMethods);
      expect(next).not.toHaveBeenCalled();
    });

    it("should return empty array when no payment methods exist", async () => {
      const { req, res, next } = createMockReqRes();

      (paymentMethodService.getAllPaymentMethods as jest.Mock).mockResolvedValue([]);

      await controller.getPaymentMethods(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith([]);
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes();
      const error = new Error("Database error");

      (paymentMethodService.getAllPaymentMethods as jest.Mock).mockRejectedValue(error);

      await controller.getPaymentMethods(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /payment-methods/payment-method (uses query param for id)
  // ==========================================================================

  describe("getPaymentMethod", () => {
    it("should return single payment method with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "pm-1" },
      });

      (paymentMethodService.getPaymentMethod as jest.Mock).mockResolvedValue(mockPaymentMethod);

      await controller.getPaymentMethod(req, res, next);

      expect(paymentMethodService.getPaymentMethod).toHaveBeenCalledWith("pm-1");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockPaymentMethod);
    });

    it("should call next with error when payment method not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "non-existent" },
      });
      const error = new Error("Payment method not found");

      (paymentMethodService.getPaymentMethod as jest.Mock).mockRejectedValue(error);

      await controller.getPaymentMethod(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });

    it("should call service with undefined when id not provided", async () => {
      const { req, res, next } = createMockReqRes({
        params: {},
      });

      (paymentMethodService.getPaymentMethod as jest.Mock).mockResolvedValue(null);

      await controller.getPaymentMethod(req, res, next);

      expect(paymentMethodService.getPaymentMethod).toHaveBeenCalledWith(undefined);
    });
  });

  // ==========================================================================
  // POST /payment-methods
  // ==========================================================================

  describe("registerPaymentMethod", () => {
    it("should create payment method and return 201", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          name: "Überweisung",
          description: "Banküberweisung",
          is_active: true,
        },
      });

      (paymentMethodService.createPaymentMethod as jest.Mock).mockResolvedValue(mockPaymentMethod);

      await controller.registerPaymentMethod(req, res, next);

      expect(paymentMethodService.createPaymentMethod).toHaveBeenCalledWith(req.body);
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(mockPaymentMethod);
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          name: "New Payment Method",
        },
      });
      const error = new Error("Validation error");

      (paymentMethodService.createPaymentMethod as jest.Mock).mockRejectedValue(error);

      await controller.registerPaymentMethod(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });

    it("should create payment method with minimal data", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          name: "Cash",
        },
      });
      const minimalPaymentMethod = { ...mockPaymentMethod, name: "Cash", description: null };

      (paymentMethodService.createPaymentMethod as jest.Mock).mockResolvedValue(minimalPaymentMethod);

      await controller.registerPaymentMethod(req, res, next);

      expect(res.status).toHaveBeenCalledWith(201);
    });
  });

  // ==========================================================================
  // PATCH /payment-methods/:id
  // ==========================================================================

  describe("updatePaymentMethod", () => {
    it("should update payment method and return 200", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "pm-1" },
        body: { name: "Updated Überweisung" },
      });
      const updatedPaymentMethod = { ...mockPaymentMethod, name: "Updated Überweisung" };

      (paymentMethodService.updatePaymentMethod as jest.Mock).mockResolvedValue(updatedPaymentMethod);

      await controller.updatePaymentMethod(req, res, next);

      expect(paymentMethodService.updatePaymentMethod).toHaveBeenCalledWith("pm-1", {
        name: "Updated Überweisung",
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(updatedPaymentMethod);
    });

    it("should update payment method with multiple fields", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "pm-1" },
        body: {
          name: "Updated Method",
          description: "Updated description",
          is_active: false,
        },
      });
      const updatedPaymentMethod = {
        ...mockPaymentMethod,
        name: "Updated Method",
        description: "Updated description",
        is_active: false,
      };

      (paymentMethodService.updatePaymentMethod as jest.Mock).mockResolvedValue(updatedPaymentMethod);

      await controller.updatePaymentMethod(req, res, next);

      expect(paymentMethodService.updatePaymentMethod).toHaveBeenCalledWith("pm-1", {
        name: "Updated Method",
        description: "Updated description",
        is_active: false,
      });
    });

    it("should call next with error when payment method not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "non-existent" },
        body: { name: "Updated" },
      });
      const error = new Error("Payment method not found");

      (paymentMethodService.updatePaymentMethod as jest.Mock).mockRejectedValue(error);

      await controller.updatePaymentMethod(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // DELETE /payment-methods
  // ==========================================================================

  describe("deletePaymentMethod", () => {
    it("should delete payment methods and return success message", async () => {
      const { req, res, next } = createMockReqRes({
        body: { id: ["pm-1", "pm-2"] },
      });

      (paymentMethodService.deletePaymentMethods as jest.Mock).mockResolvedValue({ count: 2 });

      await controller.deletePaymentMethod(req, res, next);

      expect(paymentMethodService.deletePaymentMethods).toHaveBeenCalledWith(["pm-1", "pm-2"]);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        deleted: { count: 2 },
        message: "Datensätze gelöscht",
        records: ["pm-1", "pm-2"],
      });
    });

    it("should delete single payment method", async () => {
      const { req, res, next } = createMockReqRes({
        body: { id: ["pm-1"] },
      });

      (paymentMethodService.deletePaymentMethods as jest.Mock).mockResolvedValue({ count: 1 });

      await controller.deletePaymentMethod(req, res, next);

      expect(paymentMethodService.deletePaymentMethods).toHaveBeenCalledWith(["pm-1"]);
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        body: { id: ["pm-1"] },
      });
      const error = new Error("Database error");

      (paymentMethodService.deletePaymentMethods as jest.Mock).mockRejectedValue(error);

      await controller.deletePaymentMethod(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });
});
