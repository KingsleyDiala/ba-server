import { jest } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock Prisma client
const mockPrisma = {
  companySettings: {
    findFirst: jest.fn() as jest.Mock<any>,
    create: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
  },
  cancellationPolicyTier: {
    deleteMany: jest.fn() as jest.Mock<any>,
    createMany: jest.fn() as jest.Mock<any>,
  },
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock appError
jest.unstable_mockModule("../../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  BadRequestError: class BadRequestError extends Error {
    statusCode = 400;
    constructor(message: string) {
      super(message);
      this.name = "BadRequestError";
    }
  },
}));

// Import error classes and service functions
const { BadRequestError } = await import("../../../../../src/middleware/appError.js");

const {
  getCompanySettings,
  updateCompanySettings,
  updateLogoFile,
  updateFaviconFile,
  getBillingTiming,
  getCostEstimateRetentionDays,
  getCancellationPolicy,
  getCancellationPolicySettings,
  updateCancellationPolicySettings,
} = await import("../../../../../src/services/db/fahrschule/companySettings.js");

describe("Company Settings Service Tests", () => {
  const mockSettings = {
    id: "settings-1",
    company_name: "Test Fahrschule",
    company_email: "info@test.de",
    company_website: "https://test.de",
    company_phone_1: "+49123456789",
    company_phone_2: null,
    address: "Teststraße 1",
    city: "Berlin",
    postcode: "10115",
    country: "Deutschland",
    tax_id: "DE123456789",
    vat_number: null,
    logo_file: null,
    favicon_file: null,
    billing_timing: "IMMEDIATE",
    cost_estimate_retention_days: 90,
    cancellation_policy_enabled: true,
    default_cancellation_window_hours: 24,
    default_late_cancellation_fee_percent: 100,
    cancellation_policy_tiers: [
      { id: "tier-1", hours_before: 2, fee_percent: 100 },
      { id: "tier-2", hours_before: 12, fee_percent: 50 },
      { id: "tier-3", hours_before: 24, fee_percent: 25 },
      { id: "tier-4", hours_before: 48, fee_percent: 0 },
    ],
    created_at: new Date(),
    updated_at: new Date(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("getCompanySettings", () => {
    it("should return existing company settings", async () => {
      mockPrisma.companySettings.findFirst.mockResolvedValue(mockSettings);

      const result = await getCompanySettings();

      expect(mockPrisma.companySettings.findFirst).toHaveBeenCalledWith({
        include: expect.any(Object),
      });
      expect(result).toEqual(mockSettings);
    });

    it("should create default settings if none exist", async () => {
      mockPrisma.companySettings.findFirst.mockResolvedValue(null);
      const createdSettings = {
        ...mockSettings,
        company_name: "Meine Fahrschule",
      };
      mockPrisma.companySettings.create.mockResolvedValue(createdSettings);

      const result = await getCompanySettings();

      expect(mockPrisma.companySettings.create).toHaveBeenCalledWith({
        data: {
          company_name: "Meine Fahrschule",
        },
        include: expect.any(Object),
      });
      expect(result.company_name).toBe("Meine Fahrschule");
    });

    it("should use transaction client when provided", async () => {
      const txClient = {
        companySettings: {
          findFirst: jest.fn().mockResolvedValue(mockSettings),
          create: jest.fn(),
        },
      };

      await getCompanySettings(txClient as any);

      expect(txClient.companySettings.findFirst).toHaveBeenCalled();
      expect(mockPrisma.companySettings.findFirst).not.toHaveBeenCalled();
    });
  });

  describe("updateCompanySettings", () => {
    it("should update company settings", async () => {
      mockPrisma.companySettings.findFirst.mockResolvedValue(mockSettings);
      mockPrisma.companySettings.update.mockResolvedValue({
        ...mockSettings,
        company_name: "Updated Fahrschule",
      });

      const result = await updateCompanySettings({ company_name: "Updated Fahrschule" });

      expect(mockPrisma.companySettings.update).toHaveBeenCalledWith({
        where: { id: mockSettings.id },
        data: { company_name: "Updated Fahrschule" },
        include: expect.any(Object),
      });
      expect(result.company_name).toBe("Updated Fahrschule");
    });

    it("should update multiple fields at once", async () => {
      mockPrisma.companySettings.findFirst.mockResolvedValue(mockSettings);
      mockPrisma.companySettings.update.mockResolvedValue({
        ...mockSettings,
        company_email: "new@email.de",
        company_phone_1: "+49999999999",
      });

      const result = await updateCompanySettings({
        company_email: "new@email.de",
        company_phone_1: "+49999999999",
      });

      expect(mockPrisma.companySettings.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: {
            company_email: "new@email.de",
            company_phone_1: "+49999999999",
          },
        })
      );
    });

    it("should use transaction client when provided", async () => {
      const txClient = {
        companySettings: {
          findFirst: jest.fn().mockResolvedValue(mockSettings),
          update: jest.fn().mockResolvedValue(mockSettings),
          create: jest.fn(),
        },
      };

      await updateCompanySettings({ company_name: "Test" }, txClient as any);

      expect(txClient.companySettings.update).toHaveBeenCalled();
      expect(mockPrisma.companySettings.update).not.toHaveBeenCalled();
    });
  });

  describe("updateLogoFile", () => {
    it("should update logo file reference", async () => {
      mockPrisma.companySettings.findFirst.mockResolvedValue(mockSettings);
      mockPrisma.companySettings.update.mockResolvedValue({
        ...mockSettings,
        logo_file_id: "file-123",
      });

      await updateLogoFile("file-123");

      expect(mockPrisma.companySettings.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { logo_file_id: "file-123" },
        })
      );
    });

    it("should clear logo file reference when null", async () => {
      mockPrisma.companySettings.findFirst.mockResolvedValue(mockSettings);
      mockPrisma.companySettings.update.mockResolvedValue({
        ...mockSettings,
        logo_file_id: null,
      });

      await updateLogoFile(null);

      expect(mockPrisma.companySettings.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { logo_file_id: null },
        })
      );
    });
  });

  describe("updateFaviconFile", () => {
    it("should update favicon file reference", async () => {
      mockPrisma.companySettings.findFirst.mockResolvedValue(mockSettings);
      mockPrisma.companySettings.update.mockResolvedValue({
        ...mockSettings,
        favicon_file_id: "file-456",
      });

      await updateFaviconFile("file-456");

      expect(mockPrisma.companySettings.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { favicon_file_id: "file-456" },
        })
      );
    });
  });

  describe("getBillingTiming", () => {
    it("should return IMMEDIATE billing timing", async () => {
      mockPrisma.companySettings.findFirst.mockResolvedValue(mockSettings);

      const result = await getBillingTiming();

      expect(result).toBe("IMMEDIATE");
    });

    it("should return ON_COMPLETION billing timing", async () => {
      mockPrisma.companySettings.findFirst.mockResolvedValue({
        ...mockSettings,
        billing_timing: "ON_COMPLETION",
      });

      const result = await getBillingTiming();

      expect(result).toBe("ON_COMPLETION");
    });

    it("should default to IMMEDIATE when billing_timing is null", async () => {
      mockPrisma.companySettings.findFirst.mockResolvedValue({
        ...mockSettings,
        billing_timing: null,
      });

      const result = await getBillingTiming();

      expect(result).toBe("IMMEDIATE");
    });
  });

  describe("getCostEstimateRetentionDays", () => {
    it("should return configured retention days", async () => {
      mockPrisma.companySettings.findFirst.mockResolvedValue(mockSettings);

      const result = await getCostEstimateRetentionDays();

      expect(result).toBe(90);
    });

    it("should default to 30 days when not configured", async () => {
      mockPrisma.companySettings.findFirst.mockResolvedValue({
        ...mockSettings,
        cost_estimate_retention_days: null,
      });

      const result = await getCostEstimateRetentionDays();

      expect(result).toBe(30);
    });
  });

  describe("getCancellationPolicy", () => {
    it("should return 100% fee for cancellation less than 2 hours before", async () => {
      const txClient = {
        companySettings: {
          findFirst: jest.fn().mockResolvedValue(mockSettings),
        },
      };

      const result = await getCancellationPolicy(txClient as any, 1);

      expect(result.feePercent).toBe(100);
      expect(result.isLateCancellation).toBe(true);
      expect(result.matchedTier?.hours_before).toBe(2);
    });

    it("should return 50% fee for cancellation 6 hours before", async () => {
      const txClient = {
        companySettings: {
          findFirst: jest.fn().mockResolvedValue(mockSettings),
        },
      };

      const result = await getCancellationPolicy(txClient as any, 6);

      expect(result.feePercent).toBe(50);
      expect(result.isLateCancellation).toBe(true);
      expect(result.matchedTier?.hours_before).toBe(12);
    });

    it("should return 25% fee for cancellation 18 hours before", async () => {
      const txClient = {
        companySettings: {
          findFirst: jest.fn().mockResolvedValue(mockSettings),
        },
      };

      const result = await getCancellationPolicy(txClient as any, 18);

      expect(result.feePercent).toBe(25);
      expect(result.isLateCancellation).toBe(true);
      expect(result.matchedTier?.hours_before).toBe(24);
    });

    it("should return 0% fee for cancellation 30 hours before", async () => {
      const txClient = {
        companySettings: {
          findFirst: jest.fn().mockResolvedValue(mockSettings),
        },
      };

      const result = await getCancellationPolicy(txClient as any, 30);

      expect(result.feePercent).toBe(0);
      expect(result.isLateCancellation).toBe(false);
      expect(result.matchedTier?.hours_before).toBe(48);
    });

    it("should return 0% fee for very early cancellation (beyond all tiers)", async () => {
      const txClient = {
        companySettings: {
          findFirst: jest.fn().mockResolvedValue(mockSettings),
        },
      };

      const result = await getCancellationPolicy(txClient as any, 72);

      expect(result.feePercent).toBe(0);
      expect(result.isLateCancellation).toBe(false);
    });

    it("should use branch fallback when policy is disabled", async () => {
      const txClient = {
        companySettings: {
          findFirst: jest.fn().mockResolvedValue({
            ...mockSettings,
            cancellation_policy_enabled: false,
          }),
        },
      };

      const branchFallback = {
        cancellation_window_hours: 12,
        late_cancellation_fee_percent: 50,
      };

      const result = await getCancellationPolicy(txClient as any, 6, branchFallback);

      expect(result.feePercent).toBe(50);
      expect(result.isLateCancellation).toBe(true);
    });

    it("should return 0% when cancelling before branch window", async () => {
      const txClient = {
        companySettings: {
          findFirst: jest.fn().mockResolvedValue({
            ...mockSettings,
            cancellation_policy_enabled: false,
          }),
        },
      };

      const branchFallback = {
        cancellation_window_hours: 12,
        late_cancellation_fee_percent: 50,
      };

      const result = await getCancellationPolicy(txClient as any, 24, branchFallback);

      expect(result.feePercent).toBe(0);
      expect(result.isLateCancellation).toBe(false);
    });

    it("should use default window when policy is disabled and no fallback", async () => {
      const txClient = {
        companySettings: {
          findFirst: jest.fn().mockResolvedValue({
            ...mockSettings,
            cancellation_policy_enabled: false,
            cancellation_policy_tiers: [],
          }),
        },
      };

      const result = await getCancellationPolicy(txClient as any, 12);

      expect(result.feePercent).toBe(100);
      expect(result.isLateCancellation).toBe(true);
    });
  });

  describe("getCancellationPolicySettings", () => {
    it("should return cancellation policy settings", async () => {
      mockPrisma.companySettings.findFirst.mockResolvedValue(mockSettings);

      const result = await getCancellationPolicySettings();

      expect(result.enabled).toBe(true);
      expect(result.default_cancellation_window_hours).toBe(24);
      expect(result.default_late_cancellation_fee_percent).toBe(100);
      expect(result.tiers).toHaveLength(4);
    });

    it("should return defaults when no settings exist", async () => {
      mockPrisma.companySettings.findFirst.mockResolvedValue(null);

      const result = await getCancellationPolicySettings();

      expect(result.enabled).toBe(false);
      expect(result.default_cancellation_window_hours).toBe(24);
      expect(result.default_late_cancellation_fee_percent).toBe(100);
      expect(result.tiers).toEqual([]);
    });
  });

  describe("updateCancellationPolicySettings", () => {
    beforeEach(() => {
      mockPrisma.companySettings.findFirst.mockResolvedValue(mockSettings);
      mockPrisma.companySettings.update.mockResolvedValue(mockSettings);
      mockPrisma.cancellationPolicyTier.deleteMany.mockResolvedValue({ count: 4 });
      mockPrisma.cancellationPolicyTier.createMany.mockResolvedValue({ count: 3 });
    });

    it("should update cancellation policy settings and tiers", async () => {
      const newTiers = [
        { hours_before: 6, fee_percent: 75 },
        { hours_before: 12, fee_percent: 50 },
        { hours_before: 24, fee_percent: 0 },
      ];

      await updateCancellationPolicySettings({
        enabled: true,
        default_cancellation_window_hours: 48,
        default_late_cancellation_fee_percent: 100,
        tiers: newTiers,
      });

      expect(mockPrisma.companySettings.update).toHaveBeenCalledWith({
        where: { id: mockSettings.id },
        data: {
          cancellation_policy_enabled: true,
          default_cancellation_window_hours: 48,
          default_late_cancellation_fee_percent: 100,
        },
      });

      expect(mockPrisma.cancellationPolicyTier.deleteMany).toHaveBeenCalledWith({
        where: { company_settings_id: mockSettings.id },
      });

      expect(mockPrisma.cancellationPolicyTier.createMany).toHaveBeenCalledWith({
        data: newTiers.map(tier => ({
          company_settings_id: mockSettings.id,
          hours_before: tier.hours_before,
          fee_percent: tier.fee_percent,
        })),
      });
    });

    it("should throw BadRequestError for invalid hours_before (too low)", async () => {
      await expect(
        updateCancellationPolicySettings({
          enabled: true,
          tiers: [{ hours_before: 0, fee_percent: 50 }],
        })
      ).rejects.toThrow(BadRequestError);
    });

    it("should throw BadRequestError for invalid hours_before (too high)", async () => {
      await expect(
        updateCancellationPolicySettings({
          enabled: true,
          tiers: [{ hours_before: 10000, fee_percent: 50 }],
        })
      ).rejects.toThrow(BadRequestError);
    });

    it("should throw BadRequestError for invalid fee_percent (negative)", async () => {
      await expect(
        updateCancellationPolicySettings({
          enabled: true,
          tiers: [{ hours_before: 24, fee_percent: -10 }],
        })
      ).rejects.toThrow(BadRequestError);
    });

    it("should throw BadRequestError for invalid fee_percent (over 100)", async () => {
      await expect(
        updateCancellationPolicySettings({
          enabled: true,
          tiers: [{ hours_before: 24, fee_percent: 150 }],
        })
      ).rejects.toThrow(BadRequestError);
    });

    it("should throw BadRequestError for duplicate hours_before values", async () => {
      await expect(
        updateCancellationPolicySettings({
          enabled: true,
          tiers: [
            { hours_before: 24, fee_percent: 50 },
            { hours_before: 24, fee_percent: 25 }, // Duplicate
          ],
        })
      ).rejects.toThrow(BadRequestError);
    });

    it("should handle empty tiers array", async () => {
      await updateCancellationPolicySettings({
        enabled: false,
        tiers: [],
      });

      expect(mockPrisma.cancellationPolicyTier.deleteMany).toHaveBeenCalled();
      expect(mockPrisma.cancellationPolicyTier.createMany).not.toHaveBeenCalled();
    });

    it("should use default values for optional fields", async () => {
      await updateCancellationPolicySettings({
        enabled: true,
        tiers: [],
      });

      expect(mockPrisma.companySettings.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            default_cancellation_window_hours: 24,
            default_late_cancellation_fee_percent: 100,
          }),
        })
      );
    });
  });
});
