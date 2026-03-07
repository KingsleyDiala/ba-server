/**
 * Branding Service Unit Tests
 *
 * Tests for business branding operations:
 * - Get branding configuration
 * - Create/update branding
 * - Update logo
 * - Remove logo
 * - Payment settings
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import { appErrorMock } from "../../../../helpers/app-error.mock.js";

// Mock app errors
jest.unstable_mockModule("@/middleware/appError.js", () => appErrorMock);

// Mock logger
jest.unstable_mockModule("@/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
    debug: jest.fn(),
  },
}));

// Mock crypto utils for payment settings encryption
jest.unstable_mockModule("@/utils/crypto-utils.js", () => ({
  __esModule: true,
  encrypt: jest.fn((value: string) => `encrypted_${value}`),
  decrypt: jest.fn((value: string) => value.replace("encrypted_", "")),
}));

// Mock email-utils
jest.unstable_mockModule("@/utils/email-utils.js", () => ({
  __esModule: true,
  clearEmailOverrideCache: jest.fn(),
  getRecipientEmail: jest.fn((email: string) => email),
  getAdminEmailOverride: jest.fn().mockResolvedValue(null),
}));

// Mock Prisma client
const mockBrandingFindUnique = jest.fn();
const mockBrandingUpsert = jest.fn();
const mockBrandingUpdate = jest.fn();
const mockBusinessFindUnique = jest.fn();
const mockFileFindUnique = jest.fn();
const mockPaymentSettingsFindUnique = jest.fn();
const mockPaymentSettingsUpsert = jest.fn();

jest.unstable_mockModule("@/prismaClient.js", () => ({
  __esModule: true,
  default: {
    businessBranding: {
      findUnique: mockBrandingFindUnique,
      upsert: mockBrandingUpsert,
      update: mockBrandingUpdate,
    },
    business: {
      findUnique: mockBusinessFindUnique,
    },
    file: {
      findUnique: mockFileFindUnique,
    },
    businessPaymentSettings: {
      findUnique: mockPaymentSettingsFindUnique,
      upsert: mockPaymentSettingsUpsert,
    },
  },
}));

describe("Branding Service Tests", () => {
  let getBrandingService: typeof import("../../../../../src/services/db/standalone/brandingService.js").getBrandingService;
  let upsertBrandingService: typeof import("../../../../../src/services/db/standalone/brandingService.js").upsertBrandingService;
  let updateLogoService: typeof import("../../../../../src/services/db/standalone/brandingService.js").updateLogoService;
  let removeLogoService: typeof import("../../../../../src/services/db/standalone/brandingService.js").removeLogoService;
  let getPaymentSettingsService: typeof import("../../../../../src/services/db/standalone/brandingService.js").getPaymentSettingsService;
  let updatePaymentSettingsService: typeof import("../../../../../src/services/db/standalone/brandingService.js").updatePaymentSettingsService;

  const mockBranding = {
    id: "branding-123",
    business_id: "business-123",
    primary_color: "#1a56db",
    secondary_color: "#6b7280",
    accent_color: "#059669",
    invoice_header_text: "Thank you for your business",
    invoice_footer_text: "Payment due within 30 days",
    invoice_terms_text: "Standard terms apply",
    invoice_payment_instructions: "Please transfer to...",
    email_signature: "Best regards",
    email_override_enabled: false,
    email_override_address: null,
    logo_file_id: null,
    logo_file: null,
  };

  const mockBusiness = {
    id: "business-123",
    name: "Test Business",
    deleted_at: null,
  };

  beforeAll(async () => {
    const module = await import("../../../../../src/services/db/standalone/brandingService.js");
    getBrandingService = module.getBrandingService;
    upsertBrandingService = module.upsertBrandingService;
    updateLogoService = module.updateLogoService;
    removeLogoService = module.removeLogoService;
    getPaymentSettingsService = module.getPaymentSettingsService;
    updatePaymentSettingsService = module.updatePaymentSettingsService;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("getBrandingService", () => {
    it("should return branding for a business", async () => {
      mockBrandingFindUnique.mockResolvedValue(mockBranding);

      const result = await getBrandingService("business-123");

      expect(mockBrandingFindUnique).toHaveBeenCalledWith({
        where: { business_id: "business-123" },
        include: {
          logo_file: {
            select: {
              id: true,
              file_name: true,
              bucket: true,
              type: true,
              size: true,
            },
          },
        },
      });
      expect(result).toEqual(mockBranding);
    });

    it("should return null when no branding exists", async () => {
      mockBrandingFindUnique.mockResolvedValue(null);

      const result = await getBrandingService("business-123");

      expect(result).toBeNull();
    });

    it("should include logo_file when it exists", async () => {
      const brandingWithLogo = {
        ...mockBranding,
        logo_file_id: "file-123",
        logo_file: {
          id: "file-123",
          file_name: "logo.png",
          bucket: "bucket-name",
          type: "image/png",
          size: 1024,
        },
      };
      mockBrandingFindUnique.mockResolvedValue(brandingWithLogo);

      const result = await getBrandingService("business-123");

      expect(result?.logo_file).toBeDefined();
      expect(result?.logo_file?.file_name).toBe("logo.png");
    });
  });

  describe("upsertBrandingService", () => {
    const brandingInput = {
      primary_color: "#ff0000",
      secondary_color: "#00ff00",
      invoice_header_text: "New header",
    };

    it("should create branding if it does not exist", async () => {
      mockBusinessFindUnique.mockResolvedValue(mockBusiness);
      mockBrandingUpsert.mockResolvedValue({
        ...mockBranding,
        ...brandingInput,
      });

      const result = await upsertBrandingService("business-123", brandingInput);

      expect(mockBusinessFindUnique).toHaveBeenCalledWith({
        where: { id: "business-123", deleted_at: null },
      });
      expect(mockBrandingUpsert).toHaveBeenCalledWith({
        where: { business_id: "business-123" },
        create: expect.objectContaining({
          business_id: "business-123",
          primary_color: "#ff0000",
          secondary_color: "#00ff00",
        }),
        update: expect.objectContaining({
          primary_color: "#ff0000",
          secondary_color: "#00ff00",
        }),
        include: expect.any(Object),
      });
      expect(result.primary_color).toBe("#ff0000");
    });

    it("should throw NotFoundError when business not found", async () => {
      mockBusinessFindUnique.mockResolvedValue(null);

      await expect(
        upsertBrandingService("non-existent", brandingInput)
      ).rejects.toThrow("Business not found");
    });

    it("should use default colors when not provided", async () => {
      mockBusinessFindUnique.mockResolvedValue(mockBusiness);
      mockBrandingUpsert.mockResolvedValue(mockBranding);

      await upsertBrandingService("business-123", {});

      expect(mockBrandingUpsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: expect.objectContaining({
            primary_color: "#1a56db",
            secondary_color: "#6b7280",
            accent_color: "#059669",
          }),
        })
      );
    });
  });

  describe("updateLogoService", () => {
    const mockFile = {
      id: "file-123",
      file_name: "new-logo.png",
      bucket: "test-bucket",
    };

    it("should update the logo for a business", async () => {
      mockBusinessFindUnique.mockResolvedValue(mockBusiness);
      mockFileFindUnique.mockResolvedValue(mockFile);
      mockBrandingUpsert.mockResolvedValue({
        ...mockBranding,
        logo_file_id: "file-123",
        logo_file: mockFile,
      });

      const result = await updateLogoService("business-123", "file-123");

      expect(mockFileFindUnique).toHaveBeenCalledWith({
        where: { id: "file-123" },
      });
      expect(mockBrandingUpsert).toHaveBeenCalledWith({
        where: { business_id: "business-123" },
        create: { business_id: "business-123", logo_file_id: "file-123" },
        update: { logo_file_id: "file-123" },
        include: expect.any(Object),
      });
      expect(result.logo_file_id).toBe("file-123");
    });

    it("should throw NotFoundError when business not found", async () => {
      mockBusinessFindUnique.mockResolvedValue(null);

      await expect(
        updateLogoService("non-existent", "file-123")
      ).rejects.toThrow("Business not found");
    });

    it("should throw NotFoundError when file not found", async () => {
      mockBusinessFindUnique.mockResolvedValue(mockBusiness);
      mockFileFindUnique.mockResolvedValue(null);

      await expect(
        updateLogoService("business-123", "non-existent")
      ).rejects.toThrow("File not found");
    });
  });

  describe("removeLogoService", () => {
    it("should remove the logo from branding", async () => {
      mockBrandingFindUnique.mockResolvedValue(mockBranding);
      mockBrandingUpdate.mockResolvedValue({
        ...mockBranding,
        logo_file_id: null,
        logo_file: null,
      });

      const result = await removeLogoService("business-123");

      expect(mockBrandingUpdate).toHaveBeenCalledWith({
        where: { business_id: "business-123" },
        data: { logo_file_id: null },
        include: { logo_file: true },
      });
      expect(result?.logo_file_id).toBeNull();
    });

    it("should return null when no branding exists", async () => {
      mockBrandingFindUnique.mockResolvedValue(null);

      const result = await removeLogoService("business-123");

      expect(result).toBeNull();
      expect(mockBrandingUpdate).not.toHaveBeenCalled();
    });
  });

  describe("getPaymentSettingsService", () => {
    const mockPaymentSettings = {
      id: "settings-123",
      business_id: "business-123",
      stripe_enabled: true,
      stripe_publishable_key: "pk_test_xxx",
      stripe_secret_key_encrypted: "encrypted_sk_test_xxx",
      stripe_webhook_secret_encrypted: null,
      paypal_enabled: false,
      paypal_client_id: null,
      paypal_secret_encrypted: null,
      paypal_mode: "sandbox",
      bank_transfer_enabled: true,
      payment_link_expiry_hours: 72,
    };

    it("should return payment settings with sensitive data masked", async () => {
      mockPaymentSettingsFindUnique.mockResolvedValue(mockPaymentSettings);

      const result = await getPaymentSettingsService("business-123");

      expect(mockPaymentSettingsFindUnique).toHaveBeenCalledWith({
        where: { business_id: "business-123" },
      });
      expect(result).toEqual({
        id: "settings-123",
        stripe_enabled: true,
        stripe_publishable_key: "pk_test_xxx",
        has_stripe_secret: true,
        has_stripe_webhook_secret: false,
        paypal_enabled: false,
        paypal_client_id: null,
        has_paypal_secret: false,
        paypal_mode: "sandbox",
        bank_transfer_enabled: true,
        payment_link_expiry_hours: 72,
      });
    });

    it("should return null when no settings exist", async () => {
      mockPaymentSettingsFindUnique.mockResolvedValue(null);

      const result = await getPaymentSettingsService("business-123");

      expect(result).toBeNull();
    });
  });

  describe("updatePaymentSettingsService", () => {
    const settingsInput = {
      stripe_enabled: true,
      stripe_publishable_key: "pk_test_new",
      stripe_secret_key: "sk_test_new",
      paypal_enabled: true,
      paypal_client_id: "client_id",
      paypal_secret: "secret",
      paypal_mode: "live" as const,
      bank_transfer_enabled: false,
      payment_link_expiry_hours: 48,
    };

    it("should update payment settings with encryption", async () => {
      mockBusinessFindUnique.mockResolvedValue(mockBusiness);
      mockPaymentSettingsUpsert.mockResolvedValue({
        id: "settings-123",
        business_id: "business-123",
        ...settingsInput,
      });

      const result = await updatePaymentSettingsService("business-123", settingsInput);

      expect(mockPaymentSettingsUpsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { business_id: "business-123" },
          create: expect.objectContaining({
            stripe_secret_key_encrypted: "encrypted_sk_test_new",
            paypal_secret_encrypted: "encrypted_secret",
          }),
          update: expect.objectContaining({
            stripe_enabled: true,
            stripe_secret_key_encrypted: "encrypted_sk_test_new",
          }),
        })
      );
      expect(result.stripe_enabled).toBe(true);
    });

    it("should throw NotFoundError when business not found", async () => {
      mockBusinessFindUnique.mockResolvedValue(null);

      await expect(
        updatePaymentSettingsService("non-existent", settingsInput)
      ).rejects.toThrow("Business not found");
    });

    it("should only update provided fields", async () => {
      mockBusinessFindUnique.mockResolvedValue(mockBusiness);
      mockPaymentSettingsUpsert.mockResolvedValue({
        id: "settings-123",
        stripe_enabled: false,
      });

      await updatePaymentSettingsService("business-123", {
        stripe_enabled: false,
      });

      expect(mockPaymentSettingsUpsert).toHaveBeenCalledWith(
        expect.objectContaining({
          update: expect.objectContaining({
            stripe_enabled: false,
          }),
        })
      );
    });
  });
});
