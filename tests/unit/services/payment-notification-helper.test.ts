import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// ============================================================
// Mock Dependencies
// ============================================================

// Mock notification-service
const mockCreateNotification = jest.fn();
jest.unstable_mockModule("../../../src/services/notification-service.js", () => ({
  __esModule: true,
  createNotification: mockCreateNotification,
  fireWebPushIfEnabled: jest.fn().mockResolvedValue(undefined),
}));

// Mock logger
const mockLoggerInfo = jest.fn();
const mockLoggerError = jest.fn();
const mockLoggerDebug = jest.fn();
const mockLoggerWarn = jest.fn();
jest.unstable_mockModule("../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: mockLoggerInfo,
    warn: mockLoggerWarn,
    error: mockLoggerError,
    debug: mockLoggerDebug,
  },
}));

// ============================================================
// Import After Mocks
// ============================================================

describe("Payment Notification Helper", () => {
  let paymentNotificationHelper: typeof import("../../../src/services/payment-notification-helper.js");

  // Mock Prisma enums
  const NotificationType = {
    APPOINTMENT: "APPOINTMENT",
    SUCCESS: "SUCCESS",
    WARNING: "WARNING",
    INFO: "INFO",
  };

  const NotificationPriority = {
    HIGH: "HIGH",
    NORMAL: "NORMAL",
    LOW: "LOW",
  };

  beforeAll(async () => {
    paymentNotificationHelper = await import(
      "../../../src/services/payment-notification-helper.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
    // Default: notification creation succeeds
    mockCreateNotification.mockResolvedValue({
      id: "notification-123",
      account_id: "account-123",
      type: NotificationType.SUCCESS,
      title: "Test",
      message: "Test message",
      priority: NotificationPriority.NORMAL,
    });
  });

  // ============================================================
  // Test Data Factory
  // ============================================================

  const createPaymentNotificationData = (overrides = {}) => ({
    accountId: "account-123",
    receiptId: "receipt-456",
    receiptNumber: "RE-2025-00001",
    amount: "150,00",
    newBalance: "350,00",
    paymentMethod: "Banküberweisung",
    ...overrides,
  });

  const createRefundNotificationData = (overrides = {}) => ({
    accountId: "account-123",
    creditNoteId: "credit-note-789",
    creditNoteNumber: "GS-2025-00001",
    amount: "50,00",
    newBalance: "300,00",
    reason: "Stornierte Fahrstunde",
    ...overrides,
  });

  // ============================================================
  // Payment Received Notification Tests
  // ============================================================

  describe("createPaymentReceivedNotification", () => {
    it("should create notification for payment received", async () => {
      const data = createPaymentNotificationData();

      await paymentNotificationHelper.createPaymentReceivedNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          account_id: data.accountId,
          type: NotificationType.SUCCESS,
          title: "Zahlung erhalten",
          priority: NotificationPriority.NORMAL,
          entity_type: "receipt",
          entity_id: data.receiptId,
          action_url: "/(student)/balance",
        })
      );
    });

    it("should include amount and new balance in message", async () => {
      const data = createPaymentNotificationData({
        amount: "200,00",
        newBalance: "500,00",
      });

      await paymentNotificationHelper.createPaymentReceivedNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringContaining("200,00 €"),
        })
      );
      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringContaining("500,00 €"),
        })
      );
    });

    it("should include payment metadata", async () => {
      const data = createPaymentNotificationData({
        paymentMethod: "Kreditkarte",
      });

      await paymentNotificationHelper.createPaymentReceivedNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          metadata: expect.objectContaining({
            receiptId: data.receiptId,
            receiptNumber: data.receiptNumber,
            amount: data.amount,
            newBalance: data.newBalance,
            paymentMethod: "Kreditkarte",
          }),
        })
      );
    });

    it("should handle missing payment method", async () => {
      const data = createPaymentNotificationData({ paymentMethod: undefined });

      await paymentNotificationHelper.createPaymentReceivedNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          metadata: expect.objectContaining({
            paymentMethod: undefined,
          }),
        })
      );
    });

    it("should handle errors gracefully and log them", async () => {
      mockCreateNotification.mockRejectedValue(new Error("Database error"));
      const data = createPaymentNotificationData();

      // Should not throw
      await expect(
        paymentNotificationHelper.createPaymentReceivedNotification(data)
      ).resolves.not.toThrow();

      expect(mockLoggerError).toHaveBeenCalledWith(
        expect.stringContaining("Failed to create payment received notification"),
        expect.objectContaining({
          error: "Database error",
          data: expect.objectContaining({
            accountId: data.accountId,
            receiptNumber: data.receiptNumber,
            amount: data.amount,
          }),
        })
      );
    });

    it("should handle non-Error objects in catch block", async () => {
      mockCreateNotification.mockRejectedValue("String error");
      const data = createPaymentNotificationData();

      await expect(
        paymentNotificationHelper.createPaymentReceivedNotification(data)
      ).resolves.not.toThrow();

      expect(mockLoggerError).toHaveBeenCalledWith(
        expect.stringContaining("Failed to create payment received notification"),
        expect.objectContaining({
          error: "String error",
        })
      );
    });
  });

  // ============================================================
  // Refund Notification Tests
  // ============================================================

  describe("createRefundNotification", () => {
    it("should create notification for refund processed", async () => {
      const data = createRefundNotificationData();

      await paymentNotificationHelper.createRefundNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          account_id: data.accountId,
          type: NotificationType.INFO,
          title: "Rückerstattung verarbeitet",
          priority: NotificationPriority.NORMAL,
          entity_type: "credit_note",
          entity_id: data.creditNoteId,
          action_url: "/(student)/balance",
        })
      );
    });

    it("should include amount and new balance in message", async () => {
      const data = createRefundNotificationData({
        amount: "75,00",
        newBalance: "225,00",
      });

      await paymentNotificationHelper.createRefundNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringContaining("75,00 €"),
        })
      );
      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringContaining("225,00 €"),
        })
      );
    });

    it("should include refund metadata with reason", async () => {
      const data = createRefundNotificationData({
        reason: "Fahrstunde wegen Krankheit abgesagt",
      });

      await paymentNotificationHelper.createRefundNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          metadata: expect.objectContaining({
            creditNoteId: data.creditNoteId,
            creditNoteNumber: data.creditNoteNumber,
            amount: data.amount,
            newBalance: data.newBalance,
            reason: "Fahrstunde wegen Krankheit abgesagt",
          }),
        })
      );
    });

    it("should handle missing reason", async () => {
      const data = createRefundNotificationData({ reason: undefined });

      await paymentNotificationHelper.createRefundNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          metadata: expect.objectContaining({
            reason: undefined,
          }),
        })
      );
    });

    it("should handle errors gracefully and log them", async () => {
      mockCreateNotification.mockRejectedValue(new Error("Connection timeout"));
      const data = createRefundNotificationData();

      // Should not throw
      await expect(
        paymentNotificationHelper.createRefundNotification(data)
      ).resolves.not.toThrow();

      expect(mockLoggerError).toHaveBeenCalledWith(
        expect.stringContaining("Failed to create refund processed notification"),
        expect.objectContaining({
          error: "Connection timeout",
          data: expect.objectContaining({
            accountId: data.accountId,
            creditNoteNumber: data.creditNoteNumber,
            amount: data.amount,
          }),
        })
      );
    });

    it("should handle non-Error objects in catch block", async () => {
      mockCreateNotification.mockRejectedValue({ code: "UNKNOWN_ERROR" });
      const data = createRefundNotificationData();

      await expect(
        paymentNotificationHelper.createRefundNotification(data)
      ).resolves.not.toThrow();

      expect(mockLoggerError).toHaveBeenCalledWith(
        expect.stringContaining("Failed to create refund processed notification"),
        expect.objectContaining({
          error: { code: "UNKNOWN_ERROR" },
        })
      );
    });
  });

  // ============================================================
  // Format German Amount Tests
  // ============================================================

  describe("formatGermanAmount", () => {
    it("should format integer amount with two decimal places", () => {
      const result = paymentNotificationHelper.formatGermanAmount(150);
      expect(result).toBe("150,00");
    });

    it("should format decimal amount correctly", () => {
      const result = paymentNotificationHelper.formatGermanAmount(150.5);
      expect(result).toBe("150,50");
    });

    it("should format large amount with thousand separator", () => {
      const result = paymentNotificationHelper.formatGermanAmount(1500);
      expect(result).toBe("1.500,00");
    });

    it("should format zero correctly", () => {
      const result = paymentNotificationHelper.formatGermanAmount(0);
      expect(result).toBe("0,00");
    });

    it("should format negative amount correctly", () => {
      const result = paymentNotificationHelper.formatGermanAmount(-50);
      expect(result).toBe("-50,00");
    });

    it("should round to two decimal places", () => {
      const result = paymentNotificationHelper.formatGermanAmount(99.999);
      expect(result).toBe("100,00");
    });

    it("should handle very small amounts", () => {
      const result = paymentNotificationHelper.formatGermanAmount(0.01);
      expect(result).toBe("0,01");
    });

    it("should handle very large amounts", () => {
      const result = paymentNotificationHelper.formatGermanAmount(1000000);
      expect(result).toBe("1.000.000,00");
    });
  });

  // ============================================================
  // Entity Type and Action URL Tests
  // ============================================================

  describe("Entity Types", () => {
    it("should use 'receipt' entity_type for payment notifications", async () => {
      const data = createPaymentNotificationData();

      await paymentNotificationHelper.createPaymentReceivedNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          entity_type: "receipt",
          entity_id: data.receiptId,
        })
      );
    });

    it("should use 'credit_note' entity_type for refund notifications", async () => {
      const data = createRefundNotificationData();

      await paymentNotificationHelper.createRefundNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          entity_type: "credit_note",
          entity_id: data.creditNoteId,
        })
      );
    });
  });

  describe("Action URLs", () => {
    it("should use student balance action URL for payment notifications", async () => {
      const data = createPaymentNotificationData();

      await paymentNotificationHelper.createPaymentReceivedNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          action_url: "/(student)/balance",
        })
      );
    });

    it("should use student balance action URL for refund notifications", async () => {
      const data = createRefundNotificationData();

      await paymentNotificationHelper.createRefundNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          action_url: "/(student)/balance",
        })
      );
    });
  });

  // ============================================================
  // Message Content Tests
  // ============================================================

  describe("Message Content", () => {
    it("should include credit message for payment received", async () => {
      const data = createPaymentNotificationData({
        amount: "100,00",
        newBalance: "200,00",
      });

      await paymentNotificationHelper.createPaymentReceivedNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringMatching(/100,00.*€.*gutgeschrieben/),
        })
      );
    });

    it("should include debit message for refund processed", async () => {
      const data = createRefundNotificationData({
        amount: "50,00",
        newBalance: "150,00",
      });

      await paymentNotificationHelper.createRefundNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringMatching(/50,00.*€.*abgebucht/),
        })
      );
    });

    it("should include new balance in payment message", async () => {
      const data = createPaymentNotificationData({
        newBalance: "999,99",
      });

      await paymentNotificationHelper.createPaymentReceivedNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringContaining("999,99 €"),
        })
      );
    });

    it("should include new balance in refund message", async () => {
      const data = createRefundNotificationData({
        newBalance: "888,88",
      });

      await paymentNotificationHelper.createRefundNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringContaining("888,88 €"),
        })
      );
    });
  });

  // ============================================================
  // Notification Priority Tests
  // ============================================================

  describe("Notification Priority", () => {
    it("should use NORMAL priority for payment received", async () => {
      const data = createPaymentNotificationData();

      await paymentNotificationHelper.createPaymentReceivedNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          priority: NotificationPriority.NORMAL,
        })
      );
    });

    it("should use NORMAL priority for refund processed", async () => {
      const data = createRefundNotificationData();

      await paymentNotificationHelper.createRefundNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          priority: NotificationPriority.NORMAL,
        })
      );
    });
  });

  // ============================================================
  // Notification Type Tests
  // ============================================================

  describe("Notification Type", () => {
    it("should use SUCCESS type for payment received", async () => {
      const data = createPaymentNotificationData();

      await paymentNotificationHelper.createPaymentReceivedNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          type: NotificationType.SUCCESS,
        })
      );
    });

    it("should use INFO type for refund processed", async () => {
      const data = createRefundNotificationData();

      await paymentNotificationHelper.createRefundNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          type: NotificationType.INFO,
        })
      );
    });
  });

  // ============================================================
  // Edge Cases
  // ============================================================

  describe("Edge Cases", () => {
    it("should handle empty strings for optional fields", async () => {
      const data = createPaymentNotificationData({
        paymentMethod: "",
      });

      await paymentNotificationHelper.createPaymentReceivedNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          metadata: expect.objectContaining({
            paymentMethod: "",
          }),
        })
      );
    });

    it("should handle special characters in receipt number", async () => {
      const data = createPaymentNotificationData({
        receiptNumber: "RE-2025/00001-XYZ",
      });

      await paymentNotificationHelper.createPaymentReceivedNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          metadata: expect.objectContaining({
            receiptNumber: "RE-2025/00001-XYZ",
          }),
        })
      );
    });

    it("should handle special characters in credit note number", async () => {
      const data = createRefundNotificationData({
        creditNoteNumber: "GS-2025/00001-ABC",
      });

      await paymentNotificationHelper.createRefundNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          metadata: expect.objectContaining({
            creditNoteNumber: "GS-2025/00001-ABC",
          }),
        })
      );
    });

    it("should handle long reason text for refund", async () => {
      const longReason =
        "Diese Rückerstattung erfolgt aufgrund einer stornierten Fahrstunde, " +
        "die wegen unvorhergesehener Wetterbedingungen und technischer Probleme " +
        "mit dem Fahrschulfahrzeug nicht durchgeführt werden konnte.";

      const data = createRefundNotificationData({
        reason: longReason,
      });

      await paymentNotificationHelper.createRefundNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          metadata: expect.objectContaining({
            reason: longReason,
          }),
        })
      );
    });

    it("should handle amounts with many decimal places", async () => {
      // Note: formatGermanAmount rounds to 2 decimal places
      const result = paymentNotificationHelper.formatGermanAmount(123.456789);
      expect(result).toBe("123,46");
    });
  });

  // ============================================================
  // Transactional Notification Behavior Tests
  // ============================================================

  describe("Transactional Notification Behavior", () => {
    it("should not check notification preferences for payment notifications", async () => {
      // Payment notifications are transactional and always sent
      const data = createPaymentNotificationData();

      await paymentNotificationHelper.createPaymentReceivedNotification(data);

      // createNotification should be called directly without preference check
      expect(mockCreateNotification).toHaveBeenCalledTimes(1);
    });

    it("should not check notification preferences for refund notifications", async () => {
      // Refund notifications are transactional and always sent
      const data = createRefundNotificationData();

      await paymentNotificationHelper.createRefundNotification(data);

      // createNotification should be called directly without preference check
      expect(mockCreateNotification).toHaveBeenCalledTimes(1);
    });
  });

  // ============================================================
  // Multiple Notifications Tests
  // ============================================================

  describe("Multiple Notifications", () => {
    it("should handle multiple payment notifications sequentially", async () => {
      const data1 = createPaymentNotificationData({ receiptId: "receipt-1" });
      const data2 = createPaymentNotificationData({ receiptId: "receipt-2" });
      const data3 = createPaymentNotificationData({ receiptId: "receipt-3" });

      await paymentNotificationHelper.createPaymentReceivedNotification(data1);
      await paymentNotificationHelper.createPaymentReceivedNotification(data2);
      await paymentNotificationHelper.createPaymentReceivedNotification(data3);

      expect(mockCreateNotification).toHaveBeenCalledTimes(3);
    });

    it("should handle mixed payment and refund notifications", async () => {
      const paymentData = createPaymentNotificationData();
      const refundData = createRefundNotificationData();

      await paymentNotificationHelper.createPaymentReceivedNotification(paymentData);
      await paymentNotificationHelper.createRefundNotification(refundData);

      expect(mockCreateNotification).toHaveBeenCalledTimes(2);
      expect(mockCreateNotification).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({ entity_type: "receipt" })
      );
      expect(mockCreateNotification).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({ entity_type: "credit_note" })
      );
    });

    it("should continue processing if one notification fails", async () => {
      mockCreateNotification
        .mockRejectedValueOnce(new Error("First failed"))
        .mockResolvedValueOnce({ id: "notification-2" });

      const data1 = createPaymentNotificationData({ receiptId: "receipt-1" });
      const data2 = createPaymentNotificationData({ receiptId: "receipt-2" });

      // First should fail silently
      await expect(
        paymentNotificationHelper.createPaymentReceivedNotification(data1)
      ).resolves.not.toThrow();

      // Second should succeed
      await expect(
        paymentNotificationHelper.createPaymentReceivedNotification(data2)
      ).resolves.not.toThrow();

      expect(mockCreateNotification).toHaveBeenCalledTimes(2);
      expect(mockLoggerError).toHaveBeenCalledTimes(1);
    });
  });
});
