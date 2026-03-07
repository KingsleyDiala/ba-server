import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// Mock logger
jest.unstable_mockModule("../../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

// Mock NotFoundError
class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotFoundError";
  }
}

jest.unstable_mockModule("../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  NotFoundError,
}));

// Mock crypto-utils
jest.unstable_mockModule("../../../../src/utils/crypto-utils.js", () => ({
  __esModule: true,
  encrypt: jest.fn((value: string) => `encrypted_${value}`),
}));

// Mock email-utils
jest.unstable_mockModule("../../../../src/utils/email-utils.js", () => ({
  __esModule: true,
  clearEmailOverrideCache: jest.fn(),
  getRecipientEmail: jest.fn((email: string) => email),
  getAdminEmailOverride: jest.fn().mockResolvedValue(null),
}));

// Mock prisma
const mockPrisma = {
  businessBranding: {
    findUnique: jest.fn(),
    upsert: jest.fn(),
    update: jest.fn(),
  },
  business: {
    findUnique: jest.fn(),
  },
  file: {
    findUnique: jest.fn(),
  },
  businessPaymentSettings: {
    findUnique: jest.fn(),
    upsert: jest.fn(),
  },
};

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

describe("Branding Service", () => {
  let getBrandingService: typeof import("../../../../src/services/db/standalone/brandingService.js").getBrandingService;
  let upsertBrandingService: typeof import("../../../../src/services/db/standalone/brandingService.js").upsertBrandingService;
  let updateLogoService: typeof import("../../../../src/services/db/standalone/brandingService.js").updateLogoService;
  let removeLogoService: typeof import("../../../../src/services/db/standalone/brandingService.js").removeLogoService;
  let getPaymentSettingsService: typeof import("../../../../src/services/db/standalone/brandingService.js").getPaymentSettingsService;
  let updatePaymentSettingsService: typeof import("../../../../src/services/db/standalone/brandingService.js").updatePaymentSettingsService;

  const mockBranding = {
    id: "branding-123",
    business_id: "business-123",
    primary_color: "#1a56db",
    secondary_color: "#6b7280",
    accent_color: "#059669",
    invoice_header_text: "Thank you for your business",
    invoice_footer_text: "Terms and conditions apply",
    invoice_terms_text: "Payment due within 30 days",
    invoice_payment_instructions: "Please transfer to IBAN...",
    email_signature: "Best regards, The Team",
    email_override_enabled: false,
    email_override_address: null,
    logo_file_id: "file-123",
    logo_file: {
      id: "file-123",
      file_name: "logo.png",
      bucket: "branding-logos",
      type: "image/png",
      size: 50000,
    },
    created_at: new Date(),
    updated_at: new Date(),
  };

  const mockBusiness = {
    id: "business-123",
    name: "Test Business",
    deleted_at: null,
  };

  const mockFile = {
    id: "file-123",
    file_name: "logo.png",
    bucket: "branding-logos",
    type: "image/png",
  };

  beforeAll(async () => {
    const module = await import("../../../../src/services/db/standalone/brandingService.js");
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
    it("should return branding with logo file", async () => {
      mockPrisma.businessBranding.findUnique.mockResolvedValue(mockBranding);

      const result = await getBrandingService("business-123");

      expect(result).toEqual(mockBranding);
      expect(mockPrisma.businessBranding.findUnique).toHaveBeenCalledWith({
        where: { business_id: "business-123" },
        include: {
          logo_file: {
            select: expect.any(Object),
          },
        },
      });
    });

    it("should return null when branding does not exist", async () => {
      mockPrisma.businessBranding.findUnique.mockResolvedValue(null);

      const result = await getBrandingService("new-business");

      expect(result).toBeNull();
    });

    it("should return branding without logo file", async () => {
      mockPrisma.businessBranding.findUnique.mockResolvedValue({
        ...mockBranding,
        logo_file_id: null,
        logo_file: null,
      });

      const result = await getBrandingService("business-456");

      expect(result?.logo_file).toBeNull();
    });
  });

  describe("upsertBrandingService", () => {
    const brandingInput = {
      primary_color: "#ff0000",
      secondary_color: "#00ff00",
      accent_color: "#0000ff",
      invoice_header_text: "Custom Header",
      invoice_footer_text: "Custom Footer",
    };

    it("should create branding for new business", async () => {
      mockPrisma.business.findUnique.mockResolvedValue(mockBusiness);
      mockPrisma.businessBranding.upsert.mockResolvedValue({
        id: "new-branding-123",
        business_id: "business-123",
        ...brandingInput,
      });

      const result = await upsertBrandingService("business-123", brandingInput);

      expect(result.primary_color).toBe("#ff0000");
      expect(mockPrisma.businessBranding.upsert).toHaveBeenCalledWith({
        where: { business_id: "business-123" },
        create: expect.objectContaining({
          business_id: "business-123",
          primary_color: "#ff0000",
        }),
        update: expect.objectContaining({
          primary_color: "#ff0000",
        }),
        include: expect.any(Object),
      });
    });

    it("should throw NotFoundError when business does not exist", async () => {
      mockPrisma.business.findUnique.mockResolvedValue(null);

      await expect(
        upsertBrandingService("non-existent", brandingInput)
      ).rejects.toThrow(NotFoundError);
    });

    it("should use default colors when not provided", async () => {
      mockPrisma.business.findUnique.mockResolvedValue(mockBusiness);
      mockPrisma.businessBranding.upsert.mockResolvedValue({
        id: "branding-defaults",
        business_id: "business-123",
        primary_color: "#1a56db",
        secondary_color: "#6b7280",
        accent_color: "#059669",
      });

      await upsertBrandingService("business-123", {});

      expect(mockPrisma.businessBranding.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: expect.objectContaining({
            primary_color: "#1a56db",
            secondary_color: "#6b7280",
            accent_color: "#059669",
          }),
        })
      );
    });

    it("should update existing branding", async () => {
      mockPrisma.business.findUnique.mockResolvedValue(mockBusiness);
      mockPrisma.businessBranding.upsert.mockResolvedValue({
        ...mockBranding,
        invoice_header_text: "Updated Header",
      });

      const result = await upsertBrandingService("business-123", {
        invoice_header_text: "Updated Header",
      });

      expect(result.invoice_header_text).toBe("Updated Header");
    });

    it("should allow null values for optional text fields", async () => {
      mockPrisma.business.findUnique.mockResolvedValue(mockBusiness);
      mockPrisma.businessBranding.upsert.mockResolvedValue({
        ...mockBranding,
        invoice_header_text: null,
      });

      await upsertBrandingService("business-123", {
        invoice_header_text: null,
      });

      expect(mockPrisma.businessBranding.upsert).toHaveBeenCalled();
    });
  });

  describe("updateLogoService", () => {
    it("should update logo for a business", async () => {
      mockPrisma.business.findUnique.mockResolvedValue(mockBusiness);
      mockPrisma.file.findUnique.mockResolvedValue(mockFile);
      mockPrisma.businessBranding.upsert.mockResolvedValue({
        ...mockBranding,
        logo_file_id: "file-456",
      });

      const result = await updateLogoService("business-123", "file-456");

      expect(result.logo_file_id).toBe("file-456");
      expect(mockPrisma.businessBranding.upsert).toHaveBeenCalledWith({
        where: { business_id: "business-123" },
        create: expect.objectContaining({
          business_id: "business-123",
          logo_file_id: "file-456",
        }),
        update: expect.objectContaining({
          logo_file_id: "file-456",
        }),
        include: expect.any(Object),
      });
    });

    it("should throw NotFoundError when business does not exist", async () => {
      mockPrisma.business.findUnique.mockResolvedValue(null);

      await expect(
        updateLogoService("non-existent", "file-123")
      ).rejects.toThrow(NotFoundError);
    });

    it("should throw NotFoundError when file does not exist", async () => {
      mockPrisma.business.findUnique.mockResolvedValue(mockBusiness);
      mockPrisma.file.findUnique.mockResolvedValue(null);

      await expect(
        updateLogoService("business-123", "non-existent-file")
      ).rejects.toThrow(NotFoundError);
    });
  });

  describe("removeLogoService", () => {
    it("should remove logo from branding", async () => {
      mockPrisma.businessBranding.findUnique.mockResolvedValue(mockBranding);
      mockPrisma.businessBranding.update.mockResolvedValue({
        ...mockBranding,
        logo_file_id: null,
        logo_file: null,
      });

      const result = await removeLogoService("business-123");

      expect(result.logo_file_id).toBeNull();
      expect(mockPrisma.businessBranding.update).toHaveBeenCalledWith({
        where: { business_id: "business-123" },
        data: { logo_file_id: null },
        include: { logo_file: true },
      });
    });

    it("should return null when no branding exists", async () => {
      mockPrisma.businessBranding.findUnique.mockResolvedValue(null);

      const result = await removeLogoService("business-456");

      expect(result).toBeNull();
      expect(mockPrisma.businessBranding.update).not.toHaveBeenCalled();
    });
  });

  describe("getPaymentSettingsService", () => {
    const mockPaymentSettings = {
      id: "payment-settings-123",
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

    it("should return payment settings without exposing secrets", async () => {
      mockPrisma.businessPaymentSettings.findUnique.mockResolvedValue(mockPaymentSettings);

      const result = await getPaymentSettingsService("business-123");

      expect(result).toEqual({
        id: "payment-settings-123",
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

    it("should return null when settings do not exist", async () => {
      mockPrisma.businessPaymentSettings.findUnique.mockResolvedValue(null);

      const result = await getPaymentSettingsService("new-business");

      expect(result).toBeNull();
    });
  });

  describe("updatePaymentSettingsService", () => {
    it("should update payment settings", async () => {
      mockPrisma.business.findUnique.mockResolvedValue(mockBusiness);
      mockPrisma.businessPaymentSettings.upsert.mockResolvedValue({
        id: "payment-settings-123",
        stripe_enabled: true,
        paypal_enabled: true,
      });

      const result = await updatePaymentSettingsService("business-123", {
        stripe_enabled: true,
        paypal_enabled: true,
      });

      expect(result.stripe_enabled).toBe(true);
    });

    it("should throw NotFoundError when business does not exist", async () => {
      mockPrisma.business.findUnique.mockResolvedValue(null);

      await expect(
        updatePaymentSettingsService("non-existent", { stripe_enabled: true })
      ).rejects.toThrow(NotFoundError);
    });

    it("should encrypt secret keys before storing", async () => {
      mockPrisma.business.findUnique.mockResolvedValue(mockBusiness);
      mockPrisma.businessPaymentSettings.upsert.mockResolvedValue({
        id: "payment-settings-123",
      });

      await updatePaymentSettingsService("business-123", {
        stripe_secret_key: "sk_test_secret",
        paypal_secret: "paypal_secret",
      });

      expect(mockPrisma.businessPaymentSettings.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: expect.objectContaining({
            stripe_secret_key_encrypted: "encrypted_sk_test_secret",
            paypal_secret_encrypted: "encrypted_paypal_secret",
          }),
        })
      );
    });

    it("should use default values for new settings", async () => {
      mockPrisma.business.findUnique.mockResolvedValue(mockBusiness);
      mockPrisma.businessPaymentSettings.upsert.mockResolvedValue({
        id: "payment-settings-new",
        stripe_enabled: false,
        paypal_enabled: false,
        bank_transfer_enabled: true,
        payment_link_expiry_hours: 72,
      });

      await updatePaymentSettingsService("business-123", {});

      expect(mockPrisma.businessPaymentSettings.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: expect.objectContaining({
            stripe_enabled: false,
            paypal_enabled: false,
            bank_transfer_enabled: true,
            payment_link_expiry_hours: 72,
          }),
        })
      );
    });
  });
});
