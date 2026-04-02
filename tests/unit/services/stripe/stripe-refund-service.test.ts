import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import {
  StripeRefundStatus,
  StripeRefundType,
  StripeRefundDestination,
  StripePaymentStatus,
} from "@prisma/client";

// ============================================================================
// Stripe Refund Service Tests
// Tests for refund processing
// ============================================================================

// Mock Prisma client
const mockStripePaymentIntent = {
  findUnique: jest.fn(),
};
const mockStripeRefund = {
  create: jest.fn(),
  findUnique: jest.fn(),
  findMany: jest.fn(),
  updateMany: jest.fn(),
};

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    stripePaymentIntent: mockStripePaymentIntent,
    stripeRefund: mockStripeRefund,
  },
}));

// Mock Stripe client service
const mockValidateStripeEnabled = jest.fn();
const mockGetStripeClient = jest.fn();

jest.unstable_mockModule("../../../../src/services/stripe/stripe-client.js", () => ({
  __esModule: true,
  validateStripeEnabled: mockValidateStripeEnabled,
  getStripeClient: mockGetStripeClient,
}));

// Mock logger
jest.unstable_mockModule("../../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    error: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
  },
}));

// Mock AppError
jest.unstable_mockModule("../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  AppError: class AppError extends Error {
    constructor(
      message: string,
      public statusCode: number
    ) {
      super(message);
      this.name = "AppError";
    }
  },
  BadRequestError: class BadRequestError extends Error {
    statusCode = 400;
    constructor(message: string) {
      super(message);
      this.name = "BadRequestError";
    }
  },
  NotFoundError: class NotFoundError extends Error {
    statusCode = 404;
    constructor(message: string) {
      super(message);
      this.name = "NotFoundError";
    }
  },
}));

describe("Stripe Refund Service", () => {
  let refundService: typeof import("../../../../src/services/stripe/stripe-refund-service.js");
  let mockStripe: {
    refunds: {
      create: jest.Mock<any>;
    };
  };

  const mockPaymentIntent = {
    id: "local-pi-1",
    stripe_payment_intent_id: "pi_123",
    status: StripePaymentStatus.SUCCEEDED,
    amount: 100, // Plain number, as Prisma Decimal.toNumber() is called
    refunds: [],
  };

  beforeAll(async () => {
    refundService = await import("../../../../src/services/stripe/stripe-refund-service.js");
  });

  beforeEach(() => {
    jest.clearAllMocks();

    mockStripe = {
      refunds: {
        create: jest.fn(),
      },
    };
    mockGetStripeClient.mockResolvedValue(mockStripe);
    mockValidateStripeEnabled.mockResolvedValue(undefined);
  });

  // ==========================================================================
  // createRefund Tests
  // ==========================================================================

  describe("createRefund", () => {
    it("should create full refund to card", async () => {
      mockStripePaymentIntent.findUnique.mockResolvedValueOnce(mockPaymentIntent);
      mockStripe.refunds.create.mockResolvedValueOnce({
        id: "re_123",
        status: "succeeded",
      });
      mockStripeRefund.create.mockResolvedValueOnce({
        id: "local-refund-1",
        stripe_refund_id: "re_123",
        amount: { toNumber: () => 100 },
        status: StripeRefundStatus.SUCCEEDED,
      });

      const result = await refundService.createRefund({
        paymentIntentId: "local-pi-1",
        destination: StripeRefundDestination.CARD,
        initiatedByAccountId: "admin-1",
      });

      expect(result.stripeRefundId).toBe("re_123");
      expect(result.amount).toBe(100);
      expect(result.type).toBe(StripeRefundType.FULL);
      expect(result.destination).toBe(StripeRefundDestination.CARD);
      expect(mockStripe.refunds.create).toHaveBeenCalledWith({
        payment_intent: "pi_123",
        amount: 10000, // 100 EUR in cents
        reason: undefined,
        metadata: expect.objectContaining({
          initiated_by: "admin-1",
        }),
      });
    });

    it("should create partial refund", async () => {
      mockStripePaymentIntent.findUnique.mockResolvedValueOnce(mockPaymentIntent);
      mockStripe.refunds.create.mockResolvedValueOnce({
        id: "re_partial",
        status: "succeeded",
      });
      mockStripeRefund.create.mockResolvedValueOnce({
        id: "local-refund-2",
        stripe_refund_id: "re_partial",
        amount: { toNumber: () => 50 },
        status: StripeRefundStatus.SUCCEEDED,
      });

      const result = await refundService.createRefund({
        paymentIntentId: "local-pi-1",
        amount: 50,
        destination: StripeRefundDestination.CARD,
        initiatedByAccountId: "admin-1",
      });

      expect(result.amount).toBe(50);
      expect(result.type).toBe(StripeRefundType.PARTIAL);
      expect(mockStripe.refunds.create).toHaveBeenCalledWith(
        expect.objectContaining({
          amount: 5000, // 50 EUR in cents
        })
      );
    });

    it("should throw error when payment not found", async () => {
      mockStripePaymentIntent.findUnique.mockResolvedValueOnce(null);

      await expect(
        refundService.createRefund({
          paymentIntentId: "nonexistent",
          destination: StripeRefundDestination.CARD,
          initiatedByAccountId: "admin-1",
        })
      ).rejects.toThrow("Payment not found");
    });

    it("should throw error when payment not succeeded", async () => {
      mockStripePaymentIntent.findUnique.mockResolvedValueOnce({
        ...mockPaymentIntent,
        status: StripePaymentStatus.PENDING,
      });

      await expect(
        refundService.createRefund({
          paymentIntentId: "local-pi-1",
          destination: StripeRefundDestination.CARD,
          initiatedByAccountId: "admin-1",
        })
      ).rejects.toThrow("Can only refund successful payments");
    });

    it("should throw error for non-positive refund amount", async () => {
      mockStripePaymentIntent.findUnique.mockResolvedValueOnce({
        ...mockPaymentIntent,
        refunds: [
          { status: "SUCCEEDED", amount: 100 }, // Already refunded full amount
        ],
      });

      await expect(
        refundService.createRefund({
          paymentIntentId: "local-pi-1",
          destination: StripeRefundDestination.CARD,
          initiatedByAccountId: "admin-1",
        })
      ).rejects.toThrow("Refund amount must be positive");
    });

    it("should throw error when refund exceeds remaining amount", async () => {
      mockStripePaymentIntent.findUnique.mockResolvedValueOnce({
        ...mockPaymentIntent,
        refunds: [
          { status: "SUCCEEDED", amount: 80 }, // 80 already refunded, only 20 remaining
        ],
      });

      await expect(
        refundService.createRefund({
          paymentIntentId: "local-pi-1",
          amount: 50, // Only 20 remaining but trying to refund 50
          destination: StripeRefundDestination.CARD,
          initiatedByAccountId: "admin-1",
        })
      ).rejects.toThrow("Cannot refund more than remaining amount");
    });

    it("should create balance refund without calling Stripe", async () => {
      mockStripePaymentIntent.findUnique.mockResolvedValueOnce(mockPaymentIntent);
      mockStripeRefund.create.mockResolvedValueOnce({
        id: "local-balance-1",
        stripe_refund_id: "balance_123_abc",
        amount: { toNumber: () => 100 },
        status: StripeRefundStatus.SUCCEEDED,
      });

      const result = await refundService.createRefund({
        paymentIntentId: "local-pi-1",
        destination: StripeRefundDestination.BALANCE,
        initiatedByAccountId: "admin-1",
        notes: "Customer requested balance credit",
      });

      expect(result.destination).toBe(StripeRefundDestination.BALANCE);
      expect(result.status).toBe(StripeRefundStatus.SUCCEEDED);
      expect(mockStripe.refunds.create).not.toHaveBeenCalled();
    });

    it("should handle duplicate charge error from Stripe", async () => {
      mockStripePaymentIntent.findUnique.mockResolvedValueOnce(mockPaymentIntent);
      mockStripe.refunds.create.mockRejectedValueOnce({
        code: "charge_already_refunded",
        message: "Charge already refunded",
      });

      await expect(
        refundService.createRefund({
          paymentIntentId: "local-pi-1",
          destination: StripeRefundDestination.CARD,
          initiatedByAccountId: "admin-1",
        })
      ).rejects.toThrow("This payment has already been refunded");
    });

    it("should include reason in Stripe refund", async () => {
      mockStripePaymentIntent.findUnique.mockResolvedValueOnce(mockPaymentIntent);
      mockStripe.refunds.create.mockResolvedValueOnce({
        id: "re_reason",
        status: "succeeded",
      });
      mockStripeRefund.create.mockResolvedValueOnce({ id: "local" });

      await refundService.createRefund({
        paymentIntentId: "local-pi-1",
        destination: StripeRefundDestination.CARD,
        initiatedByAccountId: "admin-1",
        reason: "requested_by_customer",
      });

      expect(mockStripe.refunds.create).toHaveBeenCalledWith(
        expect.objectContaining({
          reason: "requested_by_customer",
        })
      );
    });

    it("should handle refund with existing partial refunds", async () => {
      const paymentWithPartialRefund = {
        ...mockPaymentIntent,
        amount: 100,
        refunds: [
          { status: "SUCCEEDED", amount: 30 },
        ],
      };
      mockStripePaymentIntent.findUnique.mockResolvedValueOnce(paymentWithPartialRefund);
      mockStripe.refunds.create.mockResolvedValueOnce({
        id: "re_additional",
        status: "succeeded",
      });
      mockStripeRefund.create.mockResolvedValueOnce({ id: "local" });

      await refundService.createRefund({
        paymentIntentId: "local-pi-1",
        amount: 70, // Remaining amount - exactly equals remaining so should be FULL
        destination: StripeRefundDestination.CARD,
        initiatedByAccountId: "admin-1",
      });

      // Should be FULL since it refunds all remaining amount (70 = 100 - 30)
      expect(mockStripeRefund.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            refund_type: StripeRefundType.FULL,
          }),
        })
      );
    });
  });

  // ==========================================================================
  // getRefundById Tests
  // ==========================================================================

  describe("getRefundById", () => {
    it("should return refund with relations", async () => {
      const mockRefund = {
        id: "local-refund-1",
        stripe_refund_id: "re_123",
        stripe_payment_intent: mockPaymentIntent,
        initiated_by: { id: "admin-1", email: "admin@example.com" },
      };
      mockStripeRefund.findUnique.mockResolvedValueOnce(mockRefund);

      const result = await refundService.getRefundById("local-refund-1");

      expect(result).toEqual(mockRefund);
      expect(mockStripeRefund.findUnique).toHaveBeenCalledWith({
        where: { id: "local-refund-1" },
        include: {
          stripe_payment_intent: true,
          initiated_by: {
            select: {
              id: true,
              email: true,
              entity_type: true,
              entity_id: true,
            },
          },
        },
      });
    });
  });

  // ==========================================================================
  // getRefundByStripeId Tests
  // ==========================================================================

  describe("getRefundByStripeId", () => {
    it("should return refund by Stripe refund ID", async () => {
      const mockRefund = { id: "local-1", stripe_refund_id: "re_123" };
      mockStripeRefund.findUnique.mockResolvedValueOnce(mockRefund);

      const result = await refundService.getRefundByStripeId("re_123");

      expect(result).toEqual(mockRefund);
      expect(mockStripeRefund.findUnique).toHaveBeenCalledWith({
        where: { stripe_refund_id: "re_123" },
        include: expect.any(Object),
      });
    });
  });

  // ==========================================================================
  // getRefundsForPaymentIntent Tests
  // ==========================================================================

  describe("getRefundsForPaymentIntent", () => {
    it("should return all refunds for a payment intent", async () => {
      const mockRefunds = [{ id: "refund-1" }, { id: "refund-2" }];
      mockStripeRefund.findMany.mockResolvedValueOnce(mockRefunds);

      const result = await refundService.getRefundsForPaymentIntent("local-pi-1");

      expect(result).toEqual(mockRefunds);
      expect(mockStripeRefund.findMany).toHaveBeenCalledWith({
        where: { stripe_payment_intent_id: "local-pi-1" },
        orderBy: { created_at: "desc" },
        include: {
          initiated_by: {
            select: {
              id: true,
              email: true,
            },
          },
        },
      });
    });
  });

  // ==========================================================================
  // getRecentRefunds Tests
  // ==========================================================================

  describe("getRecentRefunds", () => {
    it("should return recent refunds with default limit", async () => {
      const mockRefunds = [{ id: "1" }, { id: "2" }];
      mockStripeRefund.findMany.mockResolvedValueOnce(mockRefunds);

      const result = await refundService.getRecentRefunds();

      expect(result).toEqual(mockRefunds);
      expect(mockStripeRefund.findMany).toHaveBeenCalledWith({
        orderBy: { created_at: "desc" },
        take: 20,
        include: expect.any(Object),
      });
    });

    it("should respect custom limit", async () => {
      mockStripeRefund.findMany.mockResolvedValueOnce([]);

      await refundService.getRecentRefunds(5);

      expect(mockStripeRefund.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          take: 5,
        })
      );
    });
  });

  // ==========================================================================
  // syncRefundStatus Tests
  // ==========================================================================

  describe("syncRefundStatus", () => {
    it("should sync succeeded status", async () => {
      mockStripeRefund.updateMany.mockResolvedValueOnce({ count: 1 });

      await refundService.syncRefundStatus("re_123", "succeeded");

      expect(mockStripeRefund.updateMany).toHaveBeenCalledWith({
        where: { stripe_refund_id: "re_123" },
        data: expect.objectContaining({
          status: StripeRefundStatus.SUCCEEDED,
          succeeded_at: expect.any(Date),
        }),
      });
    });

    it("should sync failed status", async () => {
      mockStripeRefund.updateMany.mockResolvedValueOnce({ count: 1 });

      await refundService.syncRefundStatus("re_123", "failed");

      expect(mockStripeRefund.updateMany).toHaveBeenCalledWith({
        where: { stripe_refund_id: "re_123" },
        data: expect.objectContaining({
          status: StripeRefundStatus.FAILED,
          failed_at: expect.any(Date),
        }),
      });
    });

    it("should sync canceled status", async () => {
      mockStripeRefund.updateMany.mockResolvedValueOnce({ count: 1 });

      await refundService.syncRefundStatus("re_123", "canceled");

      expect(mockStripeRefund.updateMany).toHaveBeenCalledWith({
        where: { stripe_refund_id: "re_123" },
        data: expect.objectContaining({
          status: StripeRefundStatus.CANCELED,
        }),
      });
    });

    it("should map pending status", async () => {
      mockStripeRefund.updateMany.mockResolvedValueOnce({ count: 1 });

      await refundService.syncRefundStatus("re_123", "pending");

      expect(mockStripeRefund.updateMany).toHaveBeenCalledWith({
        where: { stripe_refund_id: "re_123" },
        data: expect.objectContaining({
          status: StripeRefundStatus.PENDING,
        }),
      });
    });

    it("should default to pending for unknown status", async () => {
      mockStripeRefund.updateMany.mockResolvedValueOnce({ count: 1 });

      await refundService.syncRefundStatus("re_123", "unknown_status");

      expect(mockStripeRefund.updateMany).toHaveBeenCalledWith({
        where: { stripe_refund_id: "re_123" },
        data: expect.objectContaining({
          status: StripeRefundStatus.PENDING,
        }),
      });
    });
  });
});
