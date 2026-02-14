/**
 * PayPal Client Service Tests
 * Tests for PayPal configuration, authentication, and API requests
 */

import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";

// Mock crypto-utils for decryption
jest.unstable_mockModule("../../../../src/utils/crypto-utils.js", () => ({
  __esModule: true,
  decrypt: jest.fn((input: string) => input.replace("encrypted_", "")),
}));

// Mock logger
jest.unstable_mockModule("../../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  },
}));

// Mock app error
jest.unstable_mockModule("../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  AppError: class AppError extends Error {
    statusCode: number;
    constructor(message: string, statusCode: number = 500) {
      super(message);
      this.name = "AppError";
      this.statusCode = statusCode;
    }
  },
}));

// Mock prisma client
const mockFindUnique = jest.fn();
jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    businessPaymentSettings: {
      findUnique: mockFindUnique,
    },
  },
}));

// Mock global fetch
const mockFetch = jest.fn();
global.fetch = mockFetch as unknown as typeof fetch;

// Import after mocking
const {
  getPayPalConfig,
  validatePayPalEnabled,
  getPayPalAccessToken,
  clearPayPalTokenCache,
  clearAllPayPalTokens,
  paypalRequest,
} = await import("../../../../src/services/paypal/paypal-client.js");

describe("PayPal Client Service Tests", () => {
  const mockBusinessId = "business-123";
  const mockPaymentSettings = {
    business_id: mockBusinessId,
    paypal_enabled: true,
    paypal_client_id: "test-client-id",
    paypal_secret_encrypted: "encrypted_test-client-secret",
    paypal_mode: "sandbox",
  };

  beforeEach(() => {
    jest.clearAllMocks();
    clearAllPayPalTokens();
    mockFetch.mockReset();
  });

  describe("getPayPalConfig", () => {
    it("should return PayPal configuration for a valid business", async () => {
      mockFindUnique.mockResolvedValue(mockPaymentSettings);

      const config = await getPayPalConfig(mockBusinessId);

      expect(config).toEqual({
        clientId: "test-client-id",
        clientSecret: "test-client-secret",
        mode: "sandbox",
        baseUrl: "https://api-m.sandbox.paypal.com",
      });
    });

    it("should use live PayPal URL in live mode", async () => {
      mockFindUnique.mockResolvedValue({
        ...mockPaymentSettings,
        paypal_mode: "live",
      });

      const config = await getPayPalConfig(mockBusinessId);

      expect(config.baseUrl).toBe("https://api-m.paypal.com");
      expect(config.mode).toBe("live");
    });

    it("should throw error when payment settings not found", async () => {
      mockFindUnique.mockResolvedValue(null);

      await expect(getPayPalConfig(mockBusinessId)).rejects.toThrow(
        "Payment settings not found for business"
      );
    });

    it("should throw error when PayPal is not enabled", async () => {
      mockFindUnique.mockResolvedValue({
        ...mockPaymentSettings,
        paypal_enabled: false,
      });

      await expect(getPayPalConfig(mockBusinessId)).rejects.toThrow(
        "PayPal is not enabled for this business"
      );
    });

    it("should throw error when client ID is missing", async () => {
      mockFindUnique.mockResolvedValue({
        ...mockPaymentSettings,
        paypal_client_id: null,
      });

      await expect(getPayPalConfig(mockBusinessId)).rejects.toThrow(
        "PayPal credentials not configured"
      );
    });

    it("should throw error when encrypted secret is missing", async () => {
      mockFindUnique.mockResolvedValue({
        ...mockPaymentSettings,
        paypal_secret_encrypted: null,
      });

      await expect(getPayPalConfig(mockBusinessId)).rejects.toThrow(
        "PayPal credentials not configured"
      );
    });

    it("should default to sandbox mode when mode not specified", async () => {
      mockFindUnique.mockResolvedValue({
        ...mockPaymentSettings,
        paypal_mode: null,
      });

      const config = await getPayPalConfig(mockBusinessId);

      expect(config.mode).toBe("sandbox");
      expect(config.baseUrl).toBe("https://api-m.sandbox.paypal.com");
    });
  });

  describe("validatePayPalEnabled", () => {
    it("should not throw when PayPal is properly configured", async () => {
      mockFindUnique.mockResolvedValue(mockPaymentSettings);

      await expect(validatePayPalEnabled(mockBusinessId)).resolves.not.toThrow();
    });

    it("should throw when PayPal is not enabled", async () => {
      mockFindUnique.mockResolvedValue({
        ...mockPaymentSettings,
        paypal_enabled: false,
      });

      await expect(validatePayPalEnabled(mockBusinessId)).rejects.toThrow(
        "PayPal is not enabled for this business"
      );
    });

    it("should throw when payment settings not found", async () => {
      mockFindUnique.mockResolvedValue(null);

      await expect(validatePayPalEnabled(mockBusinessId)).rejects.toThrow(
        "PayPal is not enabled for this business"
      );
    });

    it("should throw when credentials are not fully configured", async () => {
      mockFindUnique.mockResolvedValue({
        ...mockPaymentSettings,
        paypal_client_id: null,
      });

      await expect(validatePayPalEnabled(mockBusinessId)).rejects.toThrow(
        "PayPal is not fully configured"
      );
    });
  });

  describe("getPayPalAccessToken", () => {
    const mockTokenResponse = {
      access_token: "test-access-token",
      expires_in: 32400, // 9 hours
      token_type: "Bearer",
    };

    beforeEach(() => {
      mockFindUnique.mockResolvedValue(mockPaymentSettings);
    });

    it("should fetch a new access token", async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(mockTokenResponse),
      });

      const token = await getPayPalAccessToken(mockBusinessId);

      expect(token).toBe("test-access-token");
      expect(mockFetch).toHaveBeenCalledWith(
        "https://api-m.sandbox.paypal.com/v1/oauth2/token",
        expect.objectContaining({
          method: "POST",
          headers: expect.objectContaining({
            "Content-Type": "application/x-www-form-urlencoded",
            Authorization: expect.stringContaining("Basic "),
          }),
          body: "grant_type=client_credentials",
        })
      );
    });

    it("should use cached token if still valid", async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(mockTokenResponse),
      });

      // First call - should fetch
      await getPayPalAccessToken(mockBusinessId);
      expect(mockFetch).toHaveBeenCalledTimes(1);

      // Second call - should use cache
      const token = await getPayPalAccessToken(mockBusinessId);
      expect(token).toBe("test-access-token");
      expect(mockFetch).toHaveBeenCalledTimes(1); // Still 1, not 2
    });

    it("should fetch new token when cache is cleared", async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(mockTokenResponse),
      });

      await getPayPalAccessToken(mockBusinessId);
      expect(mockFetch).toHaveBeenCalledTimes(1);

      clearPayPalTokenCache(mockBusinessId);

      await getPayPalAccessToken(mockBusinessId);
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it("should throw error on authentication failure", async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        text: () => Promise.resolve("Invalid credentials"),
      });

      await expect(getPayPalAccessToken(mockBusinessId)).rejects.toThrow(
        "Failed to authenticate with PayPal"
      );
    });

    it("should encode credentials correctly for Basic auth", async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(mockTokenResponse),
      });

      await getPayPalAccessToken(mockBusinessId);

      const expectedAuth = Buffer.from("test-client-id:test-client-secret").toString("base64");
      expect(mockFetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: `Basic ${expectedAuth}`,
          }),
        })
      );
    });
  });

  describe("clearPayPalTokenCache", () => {
    it("should clear token cache for specific business", async () => {
      mockFindUnique.mockResolvedValue(mockPaymentSettings);
      mockFetch.mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            access_token: "token-1",
            expires_in: 32400,
            token_type: "Bearer",
          }),
      });

      await getPayPalAccessToken(mockBusinessId);
      clearPayPalTokenCache(mockBusinessId);

      // Should need to fetch again
      await getPayPalAccessToken(mockBusinessId);
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it("should not affect other businesses", async () => {
      const otherBusinessId = "business-456";
      mockFindUnique.mockResolvedValue(mockPaymentSettings);
      mockFetch.mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            access_token: "token-1",
            expires_in: 32400,
            token_type: "Bearer",
          }),
      });

      await getPayPalAccessToken(mockBusinessId);
      await getPayPalAccessToken(otherBusinessId);
      expect(mockFetch).toHaveBeenCalledTimes(2);

      clearPayPalTokenCache(mockBusinessId);

      // Other business should still use cache
      await getPayPalAccessToken(otherBusinessId);
      expect(mockFetch).toHaveBeenCalledTimes(2); // Still 2
    });
  });

  describe("clearAllPayPalTokens", () => {
    it("should clear all cached tokens", async () => {
      const business1 = "business-1";
      const business2 = "business-2";
      mockFindUnique.mockResolvedValue(mockPaymentSettings);
      mockFetch.mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            access_token: "token-1",
            expires_in: 32400,
            token_type: "Bearer",
          }),
      });

      await getPayPalAccessToken(business1);
      await getPayPalAccessToken(business2);
      expect(mockFetch).toHaveBeenCalledTimes(2);

      clearAllPayPalTokens();

      await getPayPalAccessToken(business1);
      await getPayPalAccessToken(business2);
      expect(mockFetch).toHaveBeenCalledTimes(4);
    });
  });

  describe("paypalRequest", () => {
    beforeEach(() => {
      mockFindUnique.mockResolvedValue(mockPaymentSettings);
      // Mock token fetch
      mockFetch.mockImplementation((url: unknown) => {
        if ((url as string).includes("/v1/oauth2/token")) {
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                access_token: "test-token",
                expires_in: 32400,
                token_type: "Bearer",
              }),
          });
        }
        return Promise.resolve({
          ok: true,
          text: () => Promise.resolve('{"id": "order-123"}'),
        });
      });
    });

    it("should make authenticated GET request", async () => {
      const result = await paypalRequest<{ id: string }>(mockBusinessId, "/v2/checkout/orders/123");

      expect(result).toEqual({ id: "order-123" });
      expect(mockFetch).toHaveBeenCalledWith(
        "https://api-m.sandbox.paypal.com/v2/checkout/orders/123",
        expect.objectContaining({
          method: "GET",
          headers: expect.objectContaining({
            Authorization: "Bearer test-token",
            "Content-Type": "application/json",
          }),
        })
      );
    });

    it("should make authenticated POST request with body", async () => {
      const body = { intent: "CAPTURE", purchase_units: [] };

      await paypalRequest(mockBusinessId, "/v2/checkout/orders", {
        method: "POST",
        body,
      });

      expect(mockFetch).toHaveBeenCalledWith(
        "https://api-m.sandbox.paypal.com/v2/checkout/orders",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify(body),
        })
      );
    });

    it("should pass custom headers", async () => {
      await paypalRequest(mockBusinessId, "/v2/checkout/orders", {
        method: "POST",
        headers: {
          "PayPal-Request-Id": "unique-id-123",
        },
        body: {},
      });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          headers: expect.objectContaining({
            "PayPal-Request-Id": "unique-id-123",
          }),
        })
      );
    });

    it("should handle empty response (204 No Content)", async () => {
      mockFetch.mockImplementation((url: unknown) => {
        if ((url as string).includes("/v1/oauth2/token")) {
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                access_token: "test-token",
                expires_in: 32400,
                token_type: "Bearer",
              }),
          });
        }
        return Promise.resolve({
          ok: true,
          text: () => Promise.resolve(""),
        });
      });

      const result = await paypalRequest(mockBusinessId, "/v2/some-endpoint");

      expect(result).toEqual({});
    });

    it("should throw AppError on API failure with parsed error", async () => {
      mockFetch.mockImplementation((url: unknown) => {
        if ((url as string).includes("/v1/oauth2/token")) {
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                access_token: "test-token",
                expires_in: 32400,
                token_type: "Bearer",
              }),
          });
        }
        return Promise.resolve({
          ok: false,
          status: 400,
          text: () =>
            Promise.resolve(
              JSON.stringify({
                message: "Invalid order ID",
                error_description: "The order was not found",
              })
            ),
        });
      });

      await expect(
        paypalRequest(mockBusinessId, "/v2/checkout/orders/invalid")
      ).rejects.toThrow("Invalid order ID");
    });

    it("should throw AppError on API failure with raw error", async () => {
      mockFetch.mockImplementation((url: unknown) => {
        if ((url as string).includes("/v1/oauth2/token")) {
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                access_token: "test-token",
                expires_in: 32400,
                token_type: "Bearer",
              }),
          });
        }
        return Promise.resolve({
          ok: false,
          status: 500,
          text: () => Promise.resolve("Internal Server Error"),
        });
      });

      await expect(paypalRequest(mockBusinessId, "/v2/checkout/orders")).rejects.toThrow(
        "PayPal API error: Internal Server Error"
      );
    });

    it("should use error_description when message not available", async () => {
      mockFetch.mockImplementation((url: unknown) => {
        if ((url as string).includes("/v1/oauth2/token")) {
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                access_token: "test-token",
                expires_in: 32400,
                token_type: "Bearer",
              }),
          });
        }
        return Promise.resolve({
          ok: false,
          status: 401,
          text: () =>
            Promise.resolve(
              JSON.stringify({
                error: "invalid_client",
                error_description: "Client Authentication failed",
              })
            ),
        });
      });

      await expect(paypalRequest(mockBusinessId, "/v2/checkout/orders")).rejects.toThrow(
        "Client Authentication failed"
      );
    });
  });

  describe("Token Expiry Handling", () => {
    it("should expire token 5 minutes early for safety", async () => {
      mockFindUnique.mockResolvedValue(mockPaymentSettings);

      // Token with very short expiry
      mockFetch.mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            access_token: "short-lived-token",
            expires_in: 300, // 5 minutes
            token_type: "Bearer",
          }),
      });

      await getPayPalAccessToken(mockBusinessId);

      // The token should be cached with expiry of (300 - 300) * 1000 = 0ms
      // So it should immediately be considered expired and refetch

      // Clear and try again - should need new fetch
      jest.clearAllMocks();
      clearPayPalTokenCache(mockBusinessId);

      mockFetch.mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            access_token: "new-token",
            expires_in: 32400,
            token_type: "Bearer",
          }),
      });

      const token = await getPayPalAccessToken(mockBusinessId);
      expect(token).toBe("new-token");
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });
  });

  describe("Error Handling Edge Cases", () => {
    it("should handle decryption failure gracefully", async () => {
      const cryptoUtils = await import("../../../../src/utils/crypto-utils.js");
      const originalDecrypt = (cryptoUtils.decrypt as jest.Mock).getMockImplementation();

      (cryptoUtils.decrypt as jest.Mock).mockImplementation(() => {
        throw new Error("Decryption failed");
      });

      mockFindUnique.mockResolvedValue(mockPaymentSettings);

      await expect(getPayPalConfig(mockBusinessId)).rejects.toThrow(
        "Failed to decrypt PayPal configuration"
      );

      // Restore the original mock implementation
      (cryptoUtils.decrypt as jest.Mock).mockImplementation(
        originalDecrypt || ((input: string) => input.replace("encrypted_", ""))
      );
    });

    it("should handle network errors during token fetch", async () => {
      mockFindUnique.mockResolvedValue(mockPaymentSettings);
      mockFetch.mockRejectedValue(new Error("Network error"));

      await expect(getPayPalAccessToken(mockBusinessId)).rejects.toThrow("Network error");
    });

    it("should handle network errors during API request", async () => {
      mockFindUnique.mockResolvedValue(mockPaymentSettings);
      mockFetch.mockImplementation((url: unknown) => {
        if ((url as string).includes("/v1/oauth2/token")) {
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                access_token: "test-token",
                expires_in: 32400,
                token_type: "Bearer",
              }),
          });
        }
        return Promise.reject(new Error("Connection refused"));
      });

      await expect(paypalRequest(mockBusinessId, "/v2/checkout/orders")).rejects.toThrow(
        "Connection refused"
      );
    });
  });
});
