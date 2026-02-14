/**
 * Standalone Payment Controller Unit Tests
 *
 * Tests the standalone payment controller functions for:
 * - Stripe payment link creation
 * - PayPal order creation and capture
 * - Manual payment recording
 * - Payment status retrieval
 * - Error handling
 */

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

// Mock the standalone payment service
jest.unstable_mockModule("../../../../src/services/db/standalone/standalonePaymentService.js", () => ({
  __esModule: true,
  createStripePaymentLink: jest.fn() as jest.Mock<any>,
  recordPaymentService: jest.fn() as jest.Mock<any>,
  getPaymentStatusService: jest.fn() as jest.Mock<any>,
  getPaymentLinkService: jest.fn() as jest.Mock<any>,
}));

// Mock the PayPal payment service
jest.unstable_mockModule("../../../../src/services/paypal/paypal-payment-service.js", () => ({
  __esModule: true,
  createPayPalOrder: jest.fn() as jest.Mock<any>,
  capturePayPalOrder: jest.fn() as jest.Mock<any>,
  getPayPalOrderStatus: jest.fn() as jest.Mock<any>,
}));

// Mock env config
jest.unstable_mockModule("../../../../src/config/env.js", () => ({
  __esModule: true,
  env: {
    CLIENT_URL: "http://localhost:3000",
  },
}));

// Helper to create mock request/response
function createMockReqRes() {
  const req = {
    params: {},
    body: {},
    query: {},
    account: { id: "account-123" },
    headers: {},
  } as unknown as Request;

  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
    send: jest.fn().mockReturnThis(),
  } as unknown as Response;

  const next = jest.fn() as NextFunction;

  return { req, res, next };
}

describe("Standalone Payment Controller", () => {
  let paymentService: any;
  let paypalService: any;
  let controller: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    paymentService = await import(
      "../../../../src/services/db/standalone/standalonePaymentService.js"
    );
    paypalService = await import("../../../../src/services/paypal/paypal-payment-service.js");
    controller = await import(
      "../../../../src/controllers/standalone/standalone-payment-controller.js"
    );
  });

  describe("createStripePaymentLinkController", () => {
    it("should return 200 with payment link on success", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "invoice-123" };
      req.body = {
        business_id: "business-123",
        success_url: "https://example.com/success",
        cancel_url: "https://example.com/cancel",
      };

      const mockResult = {
        url: "https://checkout.stripe.com/pay/xxx",
        payment_link_id: "plink_xxx",
        expires_at: new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString(),
      };
      (paymentService.createStripePaymentLink as jest.Mock<any>).mockResolvedValue(mockResult);

      await controller.createStripePaymentLinkController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockResult,
        })
      );
    });

    it("should return 400 when business_id is missing", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "invoice-123" };
      req.body = {};

      await controller.createStripePaymentLinkController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
        })
      );
    });

    it("should use default URLs when not provided", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "invoice-123" };
      req.body = { business_id: "business-123" };

      (paymentService.createStripePaymentLink as jest.Mock<any>).mockResolvedValue({
        url: "https://checkout.stripe.com/pay/xxx",
      });

      await controller.createStripePaymentLinkController(req, res, next);

      expect(paymentService.createStripePaymentLink).toHaveBeenCalledWith(
        expect.objectContaining({
          successUrl: "http://localhost:3000/invoice/pay/success",
          cancelUrl: "http://localhost:3000/invoice/pay/cancel",
        })
      );
    });

    it("should pass error to next on service failure", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "invoice-123" };
      req.body = { business_id: "business-123" };

      const error = new Error("Stripe not enabled");
      (paymentService.createStripePaymentLink as jest.Mock<any>).mockRejectedValue(error);

      await controller.createStripePaymentLinkController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  describe("createPayPalOrderController", () => {
    it("should return 200 with PayPal order on success", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "invoice-123" };
      req.body = {
        business_id: "business-123",
        return_url: "https://example.com/success",
        cancel_url: "https://example.com/cancel",
      };

      const mockResult = {
        id: "paypal-order-123",
        approve_url: "https://www.paypal.com/checkoutnow?token=xxx",
      };
      (paypalService.createPayPalOrder as jest.Mock<any>).mockResolvedValue(mockResult);

      await controller.createPayPalOrderController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockResult,
        })
      );
    });

    it("should return 400 when business_id is missing", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "invoice-123" };
      req.body = {};

      await controller.createPayPalOrderController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should use default URLs when not provided", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "invoice-123" };
      req.body = { business_id: "business-123" };

      (paypalService.createPayPalOrder as jest.Mock<any>).mockResolvedValue({
        id: "paypal-order-123",
      });

      await controller.createPayPalOrderController(req, res, next);

      expect(paypalService.createPayPalOrder).toHaveBeenCalledWith(
        expect.objectContaining({
          returnUrl: "http://localhost:3000/invoice/pay/paypal/success",
          cancelUrl: "http://localhost:3000/invoice/pay/paypal/cancel",
        })
      );
    });

    it("should pass error to next on service failure", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "invoice-123" };
      req.body = { business_id: "business-123" };

      const error = new Error("PayPal not enabled");
      (paypalService.createPayPalOrder as jest.Mock<any>).mockRejectedValue(error);

      await controller.createPayPalOrderController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  describe("capturePayPalOrderController", () => {
    it("should return 200 on successful capture", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { orderId: "paypal-order-123" };
      req.body = { business_id: "business-123" };

      const mockResult = {
        status: "COMPLETED",
        capture_id: "capture-123",
        invoice_updated: true,
      };
      (paypalService.capturePayPalOrder as jest.Mock<any>).mockResolvedValue(mockResult);

      await controller.capturePayPalOrderController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockResult,
        })
      );
    });

    it("should return 400 when business_id is missing", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { orderId: "paypal-order-123" };
      req.body = {};

      await controller.capturePayPalOrderController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should pass error to next on capture failure", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { orderId: "paypal-order-123" };
      req.body = { business_id: "business-123" };

      const error = new Error("Capture failed");
      (paypalService.capturePayPalOrder as jest.Mock<any>).mockRejectedValue(error);

      await controller.capturePayPalOrderController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  describe("getPayPalOrderStatusController", () => {
    it("should return 200 with order status", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { orderId: "paypal-order-123" };
      req.query = { business_id: "business-123" };

      const mockResult = {
        order_id: "paypal-order-123",
        status: "APPROVED",
        amount: 119.0,
      };
      (paypalService.getPayPalOrderStatus as jest.Mock<any>).mockResolvedValue(mockResult);

      await controller.getPayPalOrderStatusController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockResult,
        })
      );
    });

    it("should return 400 when business_id is missing", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { orderId: "paypal-order-123" };
      req.query = {};

      await controller.getPayPalOrderStatusController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should pass error to next on service failure", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { orderId: "paypal-order-123" };
      req.query = { business_id: "business-123" };

      const error = new Error("Order not found");
      (paypalService.getPayPalOrderStatus as jest.Mock<any>).mockRejectedValue(error);

      await controller.getPayPalOrderStatusController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  describe("recordPaymentController", () => {
    it("should return 200 on successful payment recording", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "invoice-123" };
      req.body = {
        business_id: "business-123",
        amount: 119.0,
        payment_method: "bank_transfer",
        payment_reference: "REF-123456",
      };

      const mockResult = {
        id: "payment-123",
        invoice_id: "invoice-123",
        amount: 119.0,
        payment_method: "bank_transfer",
        payment_reference: "REF-123456",
        status: "COMPLETED",
      };
      (paymentService.recordPaymentService as jest.Mock<any>).mockResolvedValue(mockResult);

      await controller.recordPaymentController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockResult,
        })
      );
    });

    it("should return 400 when business_id is missing", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "invoice-123" };
      req.body = { amount: 100 };

      await controller.recordPaymentController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should use manual as default payment method", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "invoice-123" };
      req.body = {
        business_id: "business-123",
        amount: 119.0,
      };

      (paymentService.recordPaymentService as jest.Mock<any>).mockResolvedValue({
        id: "payment-123",
      });

      await controller.recordPaymentController(req, res, next);

      expect(paymentService.recordPaymentService).toHaveBeenCalledWith(
        expect.objectContaining({
          paymentMethod: "manual",
        })
      );
    });

    it("should pass error to next on service failure", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "invoice-123" };
      req.body = { business_id: "business-123", amount: 100 };

      const error = new Error("Invoice not found");
      (paymentService.recordPaymentService as jest.Mock<any>).mockRejectedValue(error);

      await controller.recordPaymentController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  describe("getPaymentStatusController", () => {
    it("should return 200 with payment status", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "invoice-123" };
      req.query = { business_id: "business-123" };

      const mockResult = {
        invoice_id: "invoice-123",
        status: "PENDING",
        amount_due: 119.0,
        amount_paid: 0,
        payments: [],
      };
      (paymentService.getPaymentStatusService as jest.Mock<any>).mockResolvedValue(mockResult);

      await controller.getPaymentStatusController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockResult,
        })
      );
    });

    it("should return 400 when business_id is missing", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "invoice-123" };
      req.query = {};

      await controller.getPaymentStatusController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should pass error to next on service failure", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "invoice-123" };
      req.query = { business_id: "business-123" };

      const error = new Error("Invoice not found");
      (paymentService.getPaymentStatusService as jest.Mock<any>).mockRejectedValue(error);

      await controller.getPaymentStatusController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  describe("getPaymentLinkController", () => {
    it("should return 200 with active payment link", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "invoice-123" };
      req.query = { business_id: "business-123" };

      const mockResult = {
        url: "https://checkout.stripe.com/pay/xxx",
        provider: "stripe",
        expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        is_active: true,
      };
      (paymentService.getPaymentLinkService as jest.Mock<any>).mockResolvedValue(mockResult);

      await controller.getPaymentLinkController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockResult,
        })
      );
    });

    it("should return 200 with null when no active link exists", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "invoice-123" };
      req.query = { business_id: "business-123" };

      (paymentService.getPaymentLinkService as jest.Mock<any>).mockResolvedValue(null);

      await controller.getPaymentLinkController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: null,
        })
      );
    });

    it("should return 400 when business_id is missing", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "invoice-123" };
      req.query = {};

      await controller.getPaymentLinkController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should pass error to next on service failure", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "invoice-123" };
      req.query = { business_id: "business-123" };

      const error = new Error("Invoice not found");
      (paymentService.getPaymentLinkService as jest.Mock<any>).mockRejectedValue(error);

      await controller.getPaymentLinkController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });
});
