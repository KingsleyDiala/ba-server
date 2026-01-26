import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// ============================================================================
// Stripe Terminal Service Tests
// Tests for Terminal connection tokens, locations, and payment processing
// ============================================================================

// Mock Prisma client
const mockCompanySettings = {
  findFirst: jest.fn(),
  updateMany: jest.fn(),
};

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    companySettings: mockCompanySettings,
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
}));

describe("Stripe Terminal Service", () => {
  let terminalService: typeof import("../../../../src/services/stripe/stripe-terminal-service.js");
  let mockStripe: {
    terminal: {
      connectionTokens: {
        create: jest.Mock<any>;
      };
      locations: {
        create: jest.Mock<any>;
        list: jest.Mock<any>;
        retrieve: jest.Mock<any>;
        del: jest.Mock<any>;
      };
    };
    paymentIntents: {
      capture: jest.Mock<any>;
      cancel: jest.Mock<any>;
    };
  };

  const mockLocationData = {
    id: "tml_test123",
    display_name: "Fahrschule Berlin",
    address: {
      city: "Berlin",
      country: "DE",
      line1: "Hauptstraße 123",
      line2: null,
      postal_code: "10115",
      state: "Berlin",
    },
  };

  const mockConnectionToken = {
    object: "terminal.connection_token",
    secret: "pst_test_secret_token",
  };

  beforeAll(async () => {
    terminalService = await import("../../../../src/services/stripe/stripe-terminal-service.js");
  });

  beforeEach(() => {
    jest.clearAllMocks();

    // Setup mock Stripe client
    mockStripe = {
      terminal: {
        connectionTokens: {
          create: jest.fn(),
        },
        locations: {
          create: jest.fn(),
          list: jest.fn(),
          retrieve: jest.fn(),
          del: jest.fn(),
        },
      },
      paymentIntents: {
        capture: jest.fn(),
        cancel: jest.fn(),
      },
    };
    mockGetStripeClient.mockResolvedValue(mockStripe);
    mockValidateStripeEnabled.mockResolvedValue(undefined);
  });

  // ==========================================================================
  // createConnectionToken Tests
  // ==========================================================================

  describe("createConnectionToken", () => {
    it("should create connection token with provided location ID", async () => {
      mockStripe.terminal.connectionTokens.create.mockResolvedValueOnce(mockConnectionToken);

      const result = await terminalService.createConnectionToken("tml_test123");

      expect(mockValidateStripeEnabled).toHaveBeenCalled();
      expect(mockStripe.terminal.connectionTokens.create).toHaveBeenCalledWith({
        location: "tml_test123",
      });
      expect(result).toEqual({
        secret: "pst_test_secret_token",
        object: "terminal.connection_token",
      });
    });

    it("should use location from company settings when not provided", async () => {
      mockCompanySettings.findFirst.mockResolvedValueOnce({
        stripe_terminal_location_id: "tml_default123",
      });
      mockStripe.terminal.connectionTokens.create.mockResolvedValueOnce(mockConnectionToken);

      const result = await terminalService.createConnectionToken();

      expect(mockCompanySettings.findFirst).toHaveBeenCalledWith({
        select: { stripe_terminal_location_id: true },
      });
      expect(mockStripe.terminal.connectionTokens.create).toHaveBeenCalledWith({
        location: "tml_default123",
      });
      expect(result.secret).toBe("pst_test_secret_token");
    });

    it("should create token without location when none is configured", async () => {
      mockCompanySettings.findFirst.mockResolvedValueOnce({
        stripe_terminal_location_id: null,
      });
      mockStripe.terminal.connectionTokens.create.mockResolvedValueOnce(mockConnectionToken);

      const result = await terminalService.createConnectionToken();

      expect(mockStripe.terminal.connectionTokens.create).toHaveBeenCalledWith({
        location: undefined,
      });
      expect(result.secret).toBe("pst_test_secret_token");
    });

    it("should throw error when Stripe API fails", async () => {
      mockStripe.terminal.connectionTokens.create.mockRejectedValueOnce({
        message: "Stripe API error",
      });

      await expect(terminalService.createConnectionToken()).rejects.toThrow(
        "Failed to initialize terminal connection"
      );
    });

    it("should validate Stripe is enabled before creating token", async () => {
      mockValidateStripeEnabled.mockRejectedValueOnce(new Error("Stripe not enabled"));

      await expect(terminalService.createConnectionToken()).rejects.toThrow("Stripe not enabled");
      expect(mockStripe.terminal.connectionTokens.create).not.toHaveBeenCalled();
    });
  });

  // ==========================================================================
  // createTerminalLocation Tests
  // ==========================================================================

  describe("createTerminalLocation", () => {
    const locationInput = {
      displayName: "Fahrschule Berlin",
      address: {
        city: "Berlin",
        country: "DE",
        line1: "Hauptstraße 123",
        postalCode: "10115",
        state: "Berlin",
      },
    };

    it("should create terminal location and save to company settings", async () => {
      mockStripe.terminal.locations.create.mockResolvedValueOnce(mockLocationData);
      mockCompanySettings.updateMany.mockResolvedValueOnce({ count: 1 });

      const result = await terminalService.createTerminalLocation(locationInput);

      expect(mockValidateStripeEnabled).toHaveBeenCalled();
      expect(mockStripe.terminal.locations.create).toHaveBeenCalledWith({
        display_name: "Fahrschule Berlin",
        address: {
          city: "Berlin",
          country: "DE",
          line1: "Hauptstraße 123",
          postal_code: "10115",
          state: "Berlin",
        },
      });
      expect(mockCompanySettings.updateMany).toHaveBeenCalledWith({
        data: {
          stripe_terminal_location_id: "tml_test123",
        },
      });
      expect(result).toEqual({
        id: "tml_test123",
        displayName: "Fahrschule Berlin",
        address: {
          city: "Berlin",
          country: "DE",
          line1: "Hauptstraße 123",
          line2: null,
          postalCode: "10115",
          state: "Berlin",
        },
      });
    });

    it("should create location without optional state", async () => {
      const inputWithoutState = {
        displayName: "Fahrschule Hamburg",
        address: {
          city: "Hamburg",
          country: "DE",
          line1: "Marktplatz 1",
          postalCode: "20095",
        },
      };
      mockStripe.terminal.locations.create.mockResolvedValueOnce({
        ...mockLocationData,
        display_name: "Fahrschule Hamburg",
        address: {
          ...mockLocationData.address,
          city: "Hamburg",
          line1: "Marktplatz 1",
          postal_code: "20095",
          state: null,
        },
      });
      mockCompanySettings.updateMany.mockResolvedValueOnce({ count: 1 });

      const result = await terminalService.createTerminalLocation(inputWithoutState);

      expect(mockStripe.terminal.locations.create).toHaveBeenCalledWith({
        display_name: "Fahrschule Hamburg",
        address: {
          city: "Hamburg",
          country: "DE",
          line1: "Marktplatz 1",
          postal_code: "20095",
          state: undefined,
        },
      });
      expect(result.address.state).toBeNull();
    });

    it("should throw error when Stripe API fails", async () => {
      mockStripe.terminal.locations.create.mockRejectedValueOnce({
        message: "Invalid address",
      });

      await expect(terminalService.createTerminalLocation(locationInput)).rejects.toThrow(
        "Failed to create terminal location"
      );
    });

    it("should handle missing address fields from Stripe response", async () => {
      mockStripe.terminal.locations.create.mockResolvedValueOnce({
        id: "tml_test123",
        display_name: "Test Location",
        address: {}, // Empty address object
      });
      mockCompanySettings.updateMany.mockResolvedValueOnce({ count: 1 });

      const result = await terminalService.createTerminalLocation(locationInput);

      expect(result.address).toEqual({
        city: null,
        country: "",
        line1: null,
        line2: null,
        postalCode: null,
        state: null,
      });
    });
  });

  // ==========================================================================
  // listTerminalLocations Tests
  // ==========================================================================

  describe("listTerminalLocations", () => {
    it("should list all terminal locations", async () => {
      mockStripe.terminal.locations.list.mockResolvedValueOnce({
        data: [
          mockLocationData,
          {
            id: "tml_test456",
            display_name: "Fahrschule München",
            address: {
              city: "München",
              country: "DE",
              line1: "Leopoldstraße 78",
              line2: "2. Stock",
              postal_code: "80802",
              state: "Bayern",
            },
          },
        ],
      });

      const result = await terminalService.listTerminalLocations();

      expect(mockValidateStripeEnabled).toHaveBeenCalled();
      expect(mockStripe.terminal.locations.list).toHaveBeenCalledWith({ limit: 100 });
      expect(result).toHaveLength(2);
      expect(result[0]).toEqual({
        id: "tml_test123",
        displayName: "Fahrschule Berlin",
        address: {
          city: "Berlin",
          country: "DE",
          line1: "Hauptstraße 123",
          line2: null,
          postalCode: "10115",
          state: "Berlin",
        },
      });
      expect(result[1].address.line2).toBe("2. Stock");
    });

    it("should return empty array when no locations exist", async () => {
      mockStripe.terminal.locations.list.mockResolvedValueOnce({
        data: [],
      });

      const result = await terminalService.listTerminalLocations();

      expect(result).toEqual([]);
    });

    it("should throw error when Stripe API fails", async () => {
      mockStripe.terminal.locations.list.mockRejectedValueOnce({
        message: "API error",
      });

      await expect(terminalService.listTerminalLocations()).rejects.toThrow(
        "Failed to list terminal locations"
      );
    });
  });

  // ==========================================================================
  // getTerminalLocation Tests
  // ==========================================================================

  describe("getTerminalLocation", () => {
    it("should retrieve terminal location by ID", async () => {
      mockStripe.terminal.locations.retrieve.mockResolvedValueOnce(mockLocationData);

      const result = await terminalService.getTerminalLocation("tml_test123");

      expect(mockValidateStripeEnabled).toHaveBeenCalled();
      expect(mockStripe.terminal.locations.retrieve).toHaveBeenCalledWith("tml_test123");
      expect(result).toEqual({
        id: "tml_test123",
        displayName: "Fahrschule Berlin",
        address: {
          city: "Berlin",
          country: "DE",
          line1: "Hauptstraße 123",
          line2: null,
          postalCode: "10115",
          state: "Berlin",
        },
      });
    });

    it("should throw error when location has been deleted", async () => {
      mockStripe.terminal.locations.retrieve.mockResolvedValueOnce({
        id: "tml_test123",
        deleted: true,
      });

      await expect(terminalService.getTerminalLocation("tml_test123")).rejects.toThrow(
        "Terminal location has been deleted"
      );
    });

    it("should throw not found error when location does not exist", async () => {
      mockStripe.terminal.locations.retrieve.mockRejectedValueOnce({
        message: "No such terminal location",
        code: "resource_missing",
      });

      await expect(terminalService.getTerminalLocation("tml_nonexistent")).rejects.toThrow(
        "Terminal location not found"
      );
    });

    it("should throw not found error for other Stripe errors", async () => {
      mockStripe.terminal.locations.retrieve.mockRejectedValueOnce({
        message: "General API error",
      });

      await expect(terminalService.getTerminalLocation("tml_test123")).rejects.toThrow(
        "Terminal location not found"
      );
    });
  });

  // ==========================================================================
  // deleteTerminalLocation Tests
  // ==========================================================================

  describe("deleteTerminalLocation", () => {
    it("should delete terminal location and clear from settings if default", async () => {
      mockStripe.terminal.locations.del.mockResolvedValueOnce({ deleted: true });
      mockCompanySettings.findFirst.mockResolvedValueOnce({
        stripe_terminal_location_id: "tml_test123",
      });
      mockCompanySettings.updateMany.mockResolvedValueOnce({ count: 1 });

      await terminalService.deleteTerminalLocation("tml_test123");

      expect(mockValidateStripeEnabled).toHaveBeenCalled();
      expect(mockStripe.terminal.locations.del).toHaveBeenCalledWith("tml_test123");
      expect(mockCompanySettings.updateMany).toHaveBeenCalledWith({
        data: {
          stripe_terminal_location_id: null,
        },
      });
    });

    it("should delete location without clearing settings if not default", async () => {
      mockStripe.terminal.locations.del.mockResolvedValueOnce({ deleted: true });
      mockCompanySettings.findFirst.mockResolvedValueOnce({
        stripe_terminal_location_id: "tml_other456",
      });

      await terminalService.deleteTerminalLocation("tml_test123");

      expect(mockStripe.terminal.locations.del).toHaveBeenCalledWith("tml_test123");
      expect(mockCompanySettings.updateMany).not.toHaveBeenCalled();
    });

    it("should succeed silently when location already deleted", async () => {
      mockStripe.terminal.locations.del.mockRejectedValueOnce({
        code: "resource_missing",
        message: "No such terminal location",
      });

      await expect(
        terminalService.deleteTerminalLocation("tml_nonexistent")
      ).resolves.toBeUndefined();
      expect(mockCompanySettings.findFirst).not.toHaveBeenCalled();
    });

    it("should throw error for other Stripe errors", async () => {
      mockStripe.terminal.locations.del.mockRejectedValueOnce({
        code: "api_error",
        message: "Server error",
      });

      await expect(terminalService.deleteTerminalLocation("tml_test123")).rejects.toThrow(
        "Failed to delete terminal location"
      );
    });

    it("should handle null terminal location in settings", async () => {
      mockStripe.terminal.locations.del.mockResolvedValueOnce({ deleted: true });
      mockCompanySettings.findFirst.mockResolvedValueOnce({
        stripe_terminal_location_id: null,
      });

      await terminalService.deleteTerminalLocation("tml_test123");

      expect(mockCompanySettings.updateMany).not.toHaveBeenCalled();
    });
  });

  // ==========================================================================
  // captureTerminalPayment Tests
  // ==========================================================================

  describe("captureTerminalPayment", () => {
    it("should capture terminal payment successfully", async () => {
      mockStripe.paymentIntents.capture.mockResolvedValueOnce({
        id: "pi_test123",
        status: "succeeded",
        amount_received: 5000, // 50.00 EUR in cents
      });

      const result = await terminalService.captureTerminalPayment("pi_test123");

      expect(mockValidateStripeEnabled).toHaveBeenCalled();
      expect(mockStripe.paymentIntents.capture).toHaveBeenCalledWith("pi_test123");
      expect(result).toEqual({
        status: "succeeded",
        amountCaptured: 50, // Converted from cents to euros
      });
    });

    it("should convert amount from cents to euros correctly", async () => {
      mockStripe.paymentIntents.capture.mockResolvedValueOnce({
        id: "pi_test123",
        status: "succeeded",
        amount_received: 9999, // 99.99 EUR
      });

      const result = await terminalService.captureTerminalPayment("pi_test123");

      expect(result.amountCaptured).toBe(99.99);
    });

    it("should throw error when payment already processed", async () => {
      mockStripe.paymentIntents.capture.mockRejectedValueOnce({
        code: "payment_intent_unexpected_state",
        message: "Payment intent is already captured",
      });

      await expect(terminalService.captureTerminalPayment("pi_captured")).rejects.toThrow(
        "Payment has already been processed"
      );
    });

    it("should throw error for other Stripe errors", async () => {
      mockStripe.paymentIntents.capture.mockRejectedValueOnce({
        code: "card_declined",
        message: "Card was declined",
      });

      await expect(terminalService.captureTerminalPayment("pi_test123")).rejects.toThrow(
        "Failed to capture payment"
      );
    });

    it("should handle zero amount payment", async () => {
      mockStripe.paymentIntents.capture.mockResolvedValueOnce({
        id: "pi_test123",
        status: "succeeded",
        amount_received: 0,
      });

      const result = await terminalService.captureTerminalPayment("pi_test123");

      expect(result.amountCaptured).toBe(0);
    });
  });

  // ==========================================================================
  // cancelTerminalPayment Tests
  // ==========================================================================

  describe("cancelTerminalPayment", () => {
    it("should cancel terminal payment successfully", async () => {
      mockStripe.paymentIntents.cancel.mockResolvedValueOnce({
        id: "pi_test123",
        status: "canceled",
      });

      await expect(
        terminalService.cancelTerminalPayment("pi_test123")
      ).resolves.toBeUndefined();

      expect(mockValidateStripeEnabled).toHaveBeenCalled();
      expect(mockStripe.paymentIntents.cancel).toHaveBeenCalledWith("pi_test123");
    });

    it("should succeed silently when payment already in terminal state", async () => {
      mockStripe.paymentIntents.cancel.mockRejectedValueOnce({
        code: "payment_intent_unexpected_state",
        message: "Payment intent is already canceled",
      });

      await expect(
        terminalService.cancelTerminalPayment("pi_already_canceled")
      ).resolves.toBeUndefined();
    });

    it("should throw error for other Stripe errors", async () => {
      mockStripe.paymentIntents.cancel.mockRejectedValueOnce({
        code: "api_error",
        message: "Server error",
      });

      await expect(terminalService.cancelTerminalPayment("pi_test123")).rejects.toThrow(
        "Failed to cancel payment"
      );
    });
  });

  // ==========================================================================
  // getTerminalConfig Tests
  // ==========================================================================

  describe("getTerminalConfig", () => {
    it("should return null when no terminal location configured", async () => {
      mockCompanySettings.findFirst.mockResolvedValueOnce({
        stripe_terminal_location_id: null,
      });

      const result = await terminalService.getTerminalConfig();

      expect(result).toEqual({
        locationId: null,
        locationName: null,
      });
    });

    it("should return location details when configured", async () => {
      mockCompanySettings.findFirst.mockResolvedValueOnce({
        stripe_terminal_location_id: "tml_test123",
      });
      mockStripe.terminal.locations.retrieve.mockResolvedValueOnce(mockLocationData);

      const result = await terminalService.getTerminalConfig();

      expect(result).toEqual({
        locationId: "tml_test123",
        locationName: "Fahrschule Berlin",
      });
    });

    it("should return location ID with null name when location fetch fails", async () => {
      mockCompanySettings.findFirst.mockResolvedValueOnce({
        stripe_terminal_location_id: "tml_deleted123",
      });
      mockStripe.terminal.locations.retrieve.mockRejectedValueOnce({
        code: "resource_missing",
        message: "Location not found",
      });

      const result = await terminalService.getTerminalConfig();

      expect(result).toEqual({
        locationId: "tml_deleted123",
        locationName: null,
      });
    });

    it("should handle empty string as no location", async () => {
      mockCompanySettings.findFirst.mockResolvedValueOnce({
        stripe_terminal_location_id: "",
      });

      const result = await terminalService.getTerminalConfig();

      // Empty string is falsy, so should return null
      expect(result).toEqual({
        locationId: null,
        locationName: null,
      });
    });
  });

  // ==========================================================================
  // Default Export Tests
  // ==========================================================================

  describe("default export", () => {
    it("should export all functions via default export", () => {
      const defaultExport = terminalService.default;

      expect(defaultExport).toBeDefined();
      expect(typeof defaultExport.createConnectionToken).toBe("function");
      expect(typeof defaultExport.createTerminalLocation).toBe("function");
      expect(typeof defaultExport.listTerminalLocations).toBe("function");
      expect(typeof defaultExport.getTerminalLocation).toBe("function");
      expect(typeof defaultExport.deleteTerminalLocation).toBe("function");
      expect(typeof defaultExport.captureTerminalPayment).toBe("function");
      expect(typeof defaultExport.cancelTerminalPayment).toBe("function");
      expect(typeof defaultExport.getTerminalConfig).toBe("function");
    });
  });

  // ==========================================================================
  // Edge Cases and Error Handling
  // ==========================================================================

  describe("edge cases", () => {
    it("should validate Stripe enabled for all API operations", async () => {
      const validateError = new Error("Stripe not enabled");
      mockValidateStripeEnabled.mockRejectedValue(validateError);

      await expect(terminalService.createConnectionToken()).rejects.toThrow("Stripe not enabled");
      await expect(
        terminalService.createTerminalLocation({
          displayName: "Test",
          address: { city: "Berlin", country: "DE", line1: "Test", postalCode: "10115" },
        })
      ).rejects.toThrow("Stripe not enabled");
      await expect(terminalService.listTerminalLocations()).rejects.toThrow("Stripe not enabled");
      await expect(terminalService.getTerminalLocation("tml_123")).rejects.toThrow(
        "Stripe not enabled"
      );
      await expect(terminalService.deleteTerminalLocation("tml_123")).rejects.toThrow(
        "Stripe not enabled"
      );
      await expect(terminalService.captureTerminalPayment("pi_123")).rejects.toThrow(
        "Stripe not enabled"
      );
      await expect(terminalService.cancelTerminalPayment("pi_123")).rejects.toThrow(
        "Stripe not enabled"
      );
    });

    it("should handle location with partial address data", async () => {
      mockStripe.terminal.locations.retrieve.mockResolvedValueOnce({
        id: "tml_partial",
        display_name: "Partial Location",
        address: {
          country: "DE",
          // All other fields missing
        },
      });

      const result = await terminalService.getTerminalLocation("tml_partial");

      expect(result.address).toEqual({
        city: null,
        country: "DE",
        line1: null,
        line2: null,
        postalCode: null,
        state: null,
      });
    });

    it("should handle location with null address", async () => {
      mockStripe.terminal.locations.retrieve.mockResolvedValueOnce({
        id: "tml_null_address",
        display_name: "No Address Location",
        address: null,
      });

      const result = await terminalService.getTerminalLocation("tml_null_address");

      expect(result.address).toEqual({
        city: null,
        country: "",
        line1: null,
        line2: null,
        postalCode: null,
        state: null,
      });
    });
  });
});
