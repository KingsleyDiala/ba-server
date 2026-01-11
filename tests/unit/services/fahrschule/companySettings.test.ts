import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// ============= Module Mocks =============

// Mock Prisma client
jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    companySettings: {
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    cancellationPolicyTier: {
      updateMany: jest.fn(),
      createMany: jest.fn(),
    },
  },
}));

// ============= Test Data =============

const DEFAULT_COMPANY_NAME = "Meine Fahrschule";

const mockCompanySettingsId = "cs-test-uuid-12345";

// Standard include clause used by the service
const standardInclude = {
  logo_file: true,
  favicon_file: true,
  cancellation_policy_tiers: {
    where: { deleted_at: null },
    orderBy: { hours_before: "asc" },
  },
};

const createMockCompanySettings = (overrides: Partial<any> = {}) => ({
  id: mockCompanySettingsId,
  company_name: "BA-Bildungsakademie GmbH",
  company_email: "service@ba-bildungsakademie.de",
  company_website: "https://www.ba-bildungsakademie.de",
  company_phone_1: "+49 184923 59328",
  company_phone_2: "+49 15938 482847",
  address: "Mittelhäuser Str. 70",
  city: "Erfurt",
  postcode: "99860",
  country: "Deutschland",
  tax_id: "12/345/67890",
  vat_number: "DE123456789",
  registration_number: "HRB 12345",
  registration_court: "Amtsgericht Erfurt",
  managing_directors: "Max Mustermann, Erika Musterfrau",
  facebook_url: "https://facebook.com/ba-bildungsakademie",
  instagram_url: "https://instagram.com/ba-bildungsakademie",
  twitter_url: null,
  linkedin_url: null,
  youtube_url: null,
  tiktok_url: null,
  logo_file_id: null,
  favicon_file_id: null,
  primary_color: "#003D82",
  secondary_color: "#00A8CC",
  bank_name: "Sparkasse Erfurt",
  bank_iban: "DE89 3704 0044 0532 0130 00",
  bank_bic: "COBADEFFXXX",
  bank_account_holder: "BA-Bildungsakademie GmbH",
  created_at: new Date("2024-01-01T00:00:00Z"),
  updated_at: new Date("2024-06-01T00:00:00Z"),
  logo_file: null,
  favicon_file: null,
  ...overrides,
});

const createMockFile = (overrides: Partial<any> = {}) => ({
  id: "file-uuid-12345",
  bucket: "ba-files",
  file_name: "logo.png",
  original_name: "company-logo.png",
  size: 50000,
  type: "image/png",
  url: "https://s3.amazonaws.com/ba-files/logo.png",
  created_at: new Date(),
  updated_at: null,
  ...overrides,
});

// ============= Test Suite =============

describe("CompanySettings Service", () => {
  let companySettingsService: typeof import("../../../../src/services/db/fahrschule/companySettings.js");
  let prisma: any;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    companySettingsService = await import(
      "../../../../src/services/db/fahrschule/companySettings.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ============= getCompanySettings Tests =============

  describe("getCompanySettings", () => {
    describe("when no settings exist (empty database)", () => {
      it("should create default settings with placeholder company name", async () => {
        const defaultSettings = createMockCompanySettings({
          company_name: DEFAULT_COMPANY_NAME,
          company_email: null,
          company_website: null,
          company_phone_1: null,
          company_phone_2: null,
          address: null,
          city: null,
          postcode: null,
          country: null,
        });

        prisma.companySettings.findFirst.mockResolvedValue(null);
        prisma.companySettings.create.mockResolvedValue(defaultSettings);

        const result = await companySettingsService.getCompanySettings();

        expect(prisma.companySettings.findFirst).toHaveBeenCalledTimes(1);
        expect(prisma.companySettings.create).toHaveBeenCalledTimes(1);
        expect(prisma.companySettings.create).toHaveBeenCalledWith({
          data: { company_name: DEFAULT_COMPANY_NAME },
          include: standardInclude,
        });
        expect(result.company_name).toBe(DEFAULT_COMPANY_NAME);
      });

      it("should include logo_file and favicon_file relations in the created record", async () => {
        const defaultSettings = createMockCompanySettings({
          company_name: DEFAULT_COMPANY_NAME,
          logo_file: null,
          favicon_file: null,
        });

        prisma.companySettings.findFirst.mockResolvedValue(null);
        prisma.companySettings.create.mockResolvedValue(defaultSettings);

        const result = await companySettingsService.getCompanySettings();

        expect(result).toHaveProperty("logo_file");
        expect(result).toHaveProperty("favicon_file");
      });
    });

    describe("when settings already exist", () => {
      it("should return existing settings without creating new ones", async () => {
        const existingSettings = createMockCompanySettings();

        prisma.companySettings.findFirst.mockResolvedValue(existingSettings);

        const result = await companySettingsService.getCompanySettings();

        expect(prisma.companySettings.findFirst).toHaveBeenCalledTimes(1);
        expect(prisma.companySettings.create).not.toHaveBeenCalled();
        expect(result).toEqual(existingSettings);
      });

      it("should return settings with populated file relations", async () => {
        const logoFile = createMockFile({ id: "logo-file-id" });
        const faviconFile = createMockFile({
          id: "favicon-file-id",
          file_name: "favicon.ico",
        });

        const existingSettings = createMockCompanySettings({
          logo_file_id: "logo-file-id",
          favicon_file_id: "favicon-file-id",
          logo_file: logoFile,
          favicon_file: faviconFile,
        });

        prisma.companySettings.findFirst.mockResolvedValue(existingSettings);

        const result = await companySettingsService.getCompanySettings();

        expect(result.logo_file).toEqual(logoFile);
        expect(result.favicon_file).toEqual(faviconFile);
      });

      it("should return all company fields correctly", async () => {
        const existingSettings = createMockCompanySettings();

        prisma.companySettings.findFirst.mockResolvedValue(existingSettings);

        const result = await companySettingsService.getCompanySettings();

        expect(result.company_name).toBe("BA-Bildungsakademie GmbH");
        expect(result.company_email).toBe("service@ba-bildungsakademie.de");
        expect(result.address).toBe("Mittelhäuser Str. 70");
        expect(result.city).toBe("Erfurt");
        expect(result.tax_id).toBe("12/345/67890");
        expect(result.bank_iban).toBe("DE89 3704 0044 0532 0130 00");
        expect(result.primary_color).toBe("#003D82");
      });
    });

    describe("singleton behavior", () => {
      it("should always query with findFirst to get the single record", async () => {
        const existingSettings = createMockCompanySettings();
        prisma.companySettings.findFirst.mockResolvedValue(existingSettings);

        await companySettingsService.getCompanySettings();

        expect(prisma.companySettings.findFirst).toHaveBeenCalledWith({
          include: standardInclude,
        });
      });
    });
  });

  // ============= updateCompanySettings Tests =============

  describe("updateCompanySettings", () => {
    describe("basic updates", () => {
      it("should update company name", async () => {
        const existingSettings = createMockCompanySettings();
        const updatedSettings = createMockCompanySettings({
          company_name: "Neue Fahrschule GmbH",
        });

        prisma.companySettings.findFirst.mockResolvedValue(existingSettings);
        prisma.companySettings.update.mockResolvedValue(updatedSettings);

        const result = await companySettingsService.updateCompanySettings({
          company_name: "Neue Fahrschule GmbH",
        });

        expect(prisma.companySettings.update).toHaveBeenCalledWith({
          where: { id: existingSettings.id },
          data: { company_name: "Neue Fahrschule GmbH" },
          include: standardInclude,
        });
        expect(result.company_name).toBe("Neue Fahrschule GmbH");
      });

      it("should update multiple fields at once", async () => {
        const existingSettings = createMockCompanySettings();
        const updateData = {
          company_email: "new@email.de",
          company_phone_1: "+49 999 888777",
          address: "Neue Straße 123",
          city: "Berlin",
        };
        const updatedSettings = createMockCompanySettings(updateData);

        prisma.companySettings.findFirst.mockResolvedValue(existingSettings);
        prisma.companySettings.update.mockResolvedValue(updatedSettings);

        const result = await companySettingsService.updateCompanySettings(updateData);

        expect(prisma.companySettings.update).toHaveBeenCalledWith({
          where: { id: existingSettings.id },
          data: updateData,
          include: standardInclude,
        });
        expect(result.company_email).toBe("new@email.de");
        expect(result.address).toBe("Neue Straße 123");
      });
    });

    describe("partial updates", () => {
      it("should only update provided fields", async () => {
        const existingSettings = createMockCompanySettings();
        const updatedSettings = createMockCompanySettings({
          primary_color: "#FF0000",
        });

        prisma.companySettings.findFirst.mockResolvedValue(existingSettings);
        prisma.companySettings.update.mockResolvedValue(updatedSettings);

        await companySettingsService.updateCompanySettings({
          primary_color: "#FF0000",
        });

        // Should only pass the primary_color field
        expect(prisma.companySettings.update).toHaveBeenCalledWith(
          expect.objectContaining({
            data: { primary_color: "#FF0000" },
          })
        );
      });
    });

    describe("null value handling", () => {
      it("should allow setting fields to null", async () => {
        const existingSettings = createMockCompanySettings();
        const updatedSettings = createMockCompanySettings({
          company_phone_2: null,
          twitter_url: null,
        });

        prisma.companySettings.findFirst.mockResolvedValue(existingSettings);
        prisma.companySettings.update.mockResolvedValue(updatedSettings);

        const result = await companySettingsService.updateCompanySettings({
          company_phone_2: null,
          twitter_url: null,
        });

        expect(prisma.companySettings.update).toHaveBeenCalledWith(
          expect.objectContaining({
            data: { company_phone_2: null, twitter_url: null },
          })
        );
        expect(result.company_phone_2).toBeNull();
        expect(result.twitter_url).toBeNull();
      });
    });

    describe("social media URLs", () => {
      it("should update all social media URLs", async () => {
        const existingSettings = createMockCompanySettings();
        const socialMediaUpdate = {
          facebook_url: "https://facebook.com/new",
          instagram_url: "https://instagram.com/new",
          twitter_url: "https://twitter.com/new",
          linkedin_url: "https://linkedin.com/new",
          youtube_url: "https://youtube.com/new",
          tiktok_url: "https://tiktok.com/@new",
        };
        const updatedSettings = createMockCompanySettings(socialMediaUpdate);

        prisma.companySettings.findFirst.mockResolvedValue(existingSettings);
        prisma.companySettings.update.mockResolvedValue(updatedSettings);

        const result = await companySettingsService.updateCompanySettings(socialMediaUpdate);

        expect(result.facebook_url).toBe("https://facebook.com/new");
        expect(result.tiktok_url).toBe("https://tiktok.com/@new");
      });
    });

    describe("banking information", () => {
      it("should update banking details", async () => {
        const existingSettings = createMockCompanySettings();
        const bankingUpdate = {
          bank_name: "Deutsche Bank",
          bank_iban: "DE12 3456 7890 1234 5678 90",
          bank_bic: "DEUTDEFF",
          bank_account_holder: "Test Company GmbH",
        };
        const updatedSettings = createMockCompanySettings(bankingUpdate);

        prisma.companySettings.findFirst.mockResolvedValue(existingSettings);
        prisma.companySettings.update.mockResolvedValue(updatedSettings);

        const result = await companySettingsService.updateCompanySettings(bankingUpdate);

        expect(result.bank_name).toBe("Deutsche Bank");
        expect(result.bank_iban).toBe("DE12 3456 7890 1234 5678 90");
        expect(result.bank_bic).toBe("DEUTDEFF");
      });
    });

    describe("branding colors", () => {
      it("should update hex color values", async () => {
        const existingSettings = createMockCompanySettings();
        const updatedSettings = createMockCompanySettings({
          primary_color: "#1A2B3C",
          secondary_color: "#D4E5F6",
        });

        prisma.companySettings.findFirst.mockResolvedValue(existingSettings);
        prisma.companySettings.update.mockResolvedValue(updatedSettings);

        const result = await companySettingsService.updateCompanySettings({
          primary_color: "#1A2B3C",
          secondary_color: "#D4E5F6",
        });

        expect(result.primary_color).toBe("#1A2B3C");
        expect(result.secondary_color).toBe("#D4E5F6");
      });
    });

    describe("when no settings exist", () => {
      it("should create settings first then update", async () => {
        const defaultSettings = createMockCompanySettings({
          company_name: DEFAULT_COMPANY_NAME,
        });
        const updatedSettings = createMockCompanySettings({
          company_name: "Updated Name",
        });

        // First call returns null (no existing), second returns the created
        prisma.companySettings.findFirst
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(defaultSettings);
        prisma.companySettings.create.mockResolvedValue(defaultSettings);
        prisma.companySettings.update.mockResolvedValue(updatedSettings);

        const result = await companySettingsService.updateCompanySettings({
          company_name: "Updated Name",
        });

        expect(prisma.companySettings.create).toHaveBeenCalled();
        expect(prisma.companySettings.update).toHaveBeenCalled();
        expect(result.company_name).toBe("Updated Name");
      });
    });
  });

  // ============= updateLogoFile Tests =============

  describe("updateLogoFile", () => {
    it("should update logo_file_id to a new file ID", async () => {
      const existingSettings = createMockCompanySettings();
      const newFile = createMockFile({ id: "new-logo-file-id" });
      const updatedSettings = createMockCompanySettings({
        logo_file_id: "new-logo-file-id",
        logo_file: newFile,
      });

      prisma.companySettings.findFirst.mockResolvedValue(existingSettings);
      prisma.companySettings.update.mockResolvedValue(updatedSettings);

      const result = await companySettingsService.updateLogoFile("new-logo-file-id");

      expect(prisma.companySettings.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { logo_file_id: "new-logo-file-id" },
        })
      );
      expect(result.logo_file_id).toBe("new-logo-file-id");
      expect(result.logo_file).toEqual(newFile);
    });

    it("should set logo_file_id to null when removing logo", async () => {
      const existingSettings = createMockCompanySettings({
        logo_file_id: "existing-logo-id",
      });
      const updatedSettings = createMockCompanySettings({
        logo_file_id: null,
        logo_file: null,
      });

      prisma.companySettings.findFirst.mockResolvedValue(existingSettings);
      prisma.companySettings.update.mockResolvedValue(updatedSettings);

      const result = await companySettingsService.updateLogoFile(null);

      expect(prisma.companySettings.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { logo_file_id: null },
        })
      );
      expect(result.logo_file_id).toBeNull();
      expect(result.logo_file).toBeNull();
    });

    it("should replace existing logo with new one", async () => {
      const oldFile = createMockFile({ id: "old-logo-id" });
      const newFile = createMockFile({ id: "new-logo-id", file_name: "new-logo.png" });

      const existingSettings = createMockCompanySettings({
        logo_file_id: "old-logo-id",
        logo_file: oldFile,
      });
      const updatedSettings = createMockCompanySettings({
        logo_file_id: "new-logo-id",
        logo_file: newFile,
      });

      prisma.companySettings.findFirst.mockResolvedValue(existingSettings);
      prisma.companySettings.update.mockResolvedValue(updatedSettings);

      const result = await companySettingsService.updateLogoFile("new-logo-id");

      expect(result.logo_file_id).toBe("new-logo-id");
      expect(result.logo_file?.file_name).toBe("new-logo.png");
    });
  });

  // ============= updateFaviconFile Tests =============

  describe("updateFaviconFile", () => {
    it("should update favicon_file_id to a new file ID", async () => {
      const existingSettings = createMockCompanySettings();
      const newFile = createMockFile({ id: "new-favicon-id", file_name: "favicon.ico" });
      const updatedSettings = createMockCompanySettings({
        favicon_file_id: "new-favicon-id",
        favicon_file: newFile,
      });

      prisma.companySettings.findFirst.mockResolvedValue(existingSettings);
      prisma.companySettings.update.mockResolvedValue(updatedSettings);

      const result = await companySettingsService.updateFaviconFile("new-favicon-id");

      expect(prisma.companySettings.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { favicon_file_id: "new-favicon-id" },
        })
      );
      expect(result.favicon_file_id).toBe("new-favicon-id");
    });

    it("should set favicon_file_id to null when removing favicon", async () => {
      const existingSettings = createMockCompanySettings({
        favicon_file_id: "existing-favicon-id",
      });
      const updatedSettings = createMockCompanySettings({
        favicon_file_id: null,
        favicon_file: null,
      });

      prisma.companySettings.findFirst.mockResolvedValue(existingSettings);
      prisma.companySettings.update.mockResolvedValue(updatedSettings);

      const result = await companySettingsService.updateFaviconFile(null);

      expect(result.favicon_file_id).toBeNull();
      expect(result.favicon_file).toBeNull();
    });
  });

  // ============= Edge Cases =============

  describe("edge cases", () => {
    describe("empty string handling", () => {
      it("should accept empty strings for optional fields", async () => {
        const existingSettings = createMockCompanySettings();
        const updatedSettings = createMockCompanySettings({
          company_email: "",
          company_website: "",
          facebook_url: "",
        });

        prisma.companySettings.findFirst.mockResolvedValue(existingSettings);
        prisma.companySettings.update.mockResolvedValue(updatedSettings);

        const result = await companySettingsService.updateCompanySettings({
          company_email: "",
          company_website: "",
          facebook_url: "",
        });

        expect(result.company_email).toBe("");
        expect(result.company_website).toBe("");
      });
    });

    describe("special characters in fields", () => {
      it("should handle German umlauts and special characters", async () => {
        const existingSettings = createMockCompanySettings();
        const updatedSettings = createMockCompanySettings({
          company_name: "Müller & Söhne Fahrschule GmbH",
          address: "Königstraße 42, Gebäude B",
          managing_directors: "Jürgen Müller, Größe Günther",
        });

        prisma.companySettings.findFirst.mockResolvedValue(existingSettings);
        prisma.companySettings.update.mockResolvedValue(updatedSettings);

        const result = await companySettingsService.updateCompanySettings({
          company_name: "Müller & Söhne Fahrschule GmbH",
          address: "Königstraße 42, Gebäude B",
          managing_directors: "Jürgen Müller, Größe Günther",
        });

        expect(result.company_name).toBe("Müller & Söhne Fahrschule GmbH");
        expect(result.address).toBe("Königstraße 42, Gebäude B");
      });
    });

    describe("long text fields", () => {
      it("should handle maximum length managing_directors field", async () => {
        const existingSettings = createMockCompanySettings();
        const longDirectorsList = Array(10).fill("Director Name").join(", ");
        const updatedSettings = createMockCompanySettings({
          managing_directors: longDirectorsList,
        });

        prisma.companySettings.findFirst.mockResolvedValue(existingSettings);
        prisma.companySettings.update.mockResolvedValue(updatedSettings);

        const result = await companySettingsService.updateCompanySettings({
          managing_directors: longDirectorsList,
        });

        expect(result.managing_directors).toBe(longDirectorsList);
      });
    });

    describe("transaction client support", () => {
      it("should use provided transaction client for getCompanySettings", async () => {
        const txClient = {
          companySettings: {
            findFirst: jest.fn().mockResolvedValue(createMockCompanySettings()),
            create: jest.fn(),
          },
        };

        await companySettingsService.getCompanySettings(txClient as any);

        expect(txClient.companySettings.findFirst).toHaveBeenCalled();
        expect(prisma.companySettings.findFirst).not.toHaveBeenCalled();
      });

      it("should use provided transaction client for updateCompanySettings", async () => {
        const existingSettings = createMockCompanySettings();
        const txClient = {
          companySettings: {
            findFirst: jest.fn().mockResolvedValue(existingSettings),
            create: jest.fn(),
            update: jest.fn().mockResolvedValue(existingSettings),
          },
        };

        await companySettingsService.updateCompanySettings({ company_name: "Test" }, txClient as any);

        expect(txClient.companySettings.findFirst).toHaveBeenCalled();
        expect(txClient.companySettings.update).toHaveBeenCalled();
      });
    });
  });

  // ============= getCancellationPolicy Tests =============

  describe("getCancellationPolicy", () => {
    const createMockTier = (hours_before: number, fee_percent: number) => ({
      id: `tier-${hours_before}`,
      company_settings_id: mockCompanySettingsId,
      hours_before,
      fee_percent,
      created_at: new Date(),
      updated_at: new Date(),
      deleted_at: null,
    });

    describe("when policy is enabled with tiers", () => {
      it("should return 100% fee for cancellation within 24 hours when tier matches", async () => {
        const settingsWithTiers = createMockCompanySettings({
          cancellation_policy_enabled: true,
          cancellation_policy_tiers: [
            createMockTier(24, 100), // < 24h = 100% fee
            createMockTier(48, 50), // 24-48h = 50% fee
            createMockTier(72, 25), // 48-72h = 25% fee
          ],
        });

        const txClient = {
          companySettings: {
            findFirst: jest.fn().mockResolvedValue(settingsWithTiers),
          },
        };

        const result = await companySettingsService.getCancellationPolicy(
          txClient as any,
          12, // 12 hours until start
          null
        );

        expect(result.feePercent).toBe(100);
        expect(result.isLateCancellation).toBe(true);
        expect(result.matchedTier).toEqual({ hours_before: 24, fee_percent: 100 });
      });

      it("should return 50% fee for cancellation between 24-48 hours", async () => {
        const settingsWithTiers = createMockCompanySettings({
          cancellation_policy_enabled: true,
          cancellation_policy_tiers: [
            createMockTier(24, 100),
            createMockTier(48, 50),
            createMockTier(72, 25),
          ],
        });

        const txClient = {
          companySettings: {
            findFirst: jest.fn().mockResolvedValue(settingsWithTiers),
          },
        };

        const result = await companySettingsService.getCancellationPolicy(
          txClient as any,
          36, // 36 hours until start (between 24-48)
          null
        );

        expect(result.feePercent).toBe(50);
        expect(result.isLateCancellation).toBe(true);
        expect(result.matchedTier).toEqual({ hours_before: 48, fee_percent: 50 });
      });

      it("should return 0% fee when cancellation is beyond all tiers", async () => {
        const settingsWithTiers = createMockCompanySettings({
          cancellation_policy_enabled: true,
          cancellation_policy_tiers: [
            createMockTier(24, 100),
            createMockTier(48, 50),
            createMockTier(72, 25),
          ],
        });

        const txClient = {
          companySettings: {
            findFirst: jest.fn().mockResolvedValue(settingsWithTiers),
          },
        };

        const result = await companySettingsService.getCancellationPolicy(
          txClient as any,
          100, // 100 hours until start (beyond 72h tier)
          null
        );

        expect(result.feePercent).toBe(0);
        expect(result.isLateCancellation).toBe(false);
        expect(result.matchedTier).toBeUndefined();
      });

      it("should handle exact tier boundary correctly", async () => {
        const settingsWithTiers = createMockCompanySettings({
          cancellation_policy_enabled: true,
          cancellation_policy_tiers: [
            createMockTier(24, 100),
            createMockTier(48, 50),
          ],
        });

        const txClient = {
          companySettings: {
            findFirst: jest.fn().mockResolvedValue(settingsWithTiers),
          },
        };

        // Exactly 24 hours should NOT trigger the 24h tier (it's < 24h only)
        const result = await companySettingsService.getCancellationPolicy(
          txClient as any,
          24, // Exactly 24 hours
          null
        );

        expect(result.feePercent).toBe(50); // Falls into 48h tier
        expect(result.matchedTier?.hours_before).toBe(48);
      });
    });

    describe("when policy is disabled", () => {
      it("should fall back to branch settings", async () => {
        const settingsDisabled = createMockCompanySettings({
          cancellation_policy_enabled: false,
          default_cancellation_window_hours: 24,
          default_late_cancellation_fee_percent: 100,
        });

        const txClient = {
          companySettings: {
            findFirst: jest.fn().mockResolvedValue(settingsDisabled),
          },
        };

        const branchFallback = {
          cancellation_window_hours: 12,
          late_cancellation_fee_percent: 80,
        };

        const result = await companySettingsService.getCancellationPolicy(
          txClient as any,
          6, // 6 hours until start (within 12h window)
          branchFallback
        );

        expect(result.feePercent).toBe(80);
        expect(result.isLateCancellation).toBe(true);
      });

      it("should fall back to company defaults when no branch settings", async () => {
        const settingsDisabled = createMockCompanySettings({
          cancellation_policy_enabled: false,
          default_cancellation_window_hours: 48,
          default_late_cancellation_fee_percent: 75,
        });

        const txClient = {
          companySettings: {
            findFirst: jest.fn().mockResolvedValue(settingsDisabled),
          },
        };

        const result = await companySettingsService.getCancellationPolicy(
          txClient as any,
          24, // 24 hours until start (within 48h window)
          null
        );

        expect(result.feePercent).toBe(75);
        expect(result.isLateCancellation).toBe(true);
      });

      it("should return 0% fee when outside cancellation window", async () => {
        const settingsDisabled = createMockCompanySettings({
          cancellation_policy_enabled: false,
          default_cancellation_window_hours: 24,
          default_late_cancellation_fee_percent: 100,
        });

        const txClient = {
          companySettings: {
            findFirst: jest.fn().mockResolvedValue(settingsDisabled),
          },
        };

        const result = await companySettingsService.getCancellationPolicy(
          txClient as any,
          48, // 48 hours until start (outside 24h window)
          null
        );

        expect(result.feePercent).toBe(0);
        expect(result.isLateCancellation).toBe(false);
      });
    });

    describe("when no tiers are configured", () => {
      it("should fall back to default settings even if policy is enabled", async () => {
        const settingsNoTiers = createMockCompanySettings({
          cancellation_policy_enabled: true,
          cancellation_policy_tiers: [], // Empty tiers
          default_cancellation_window_hours: 24,
          default_late_cancellation_fee_percent: 100,
        });

        const txClient = {
          companySettings: {
            findFirst: jest.fn().mockResolvedValue(settingsNoTiers),
          },
        };

        const result = await companySettingsService.getCancellationPolicy(
          txClient as any,
          12,
          null
        );

        expect(result.feePercent).toBe(100);
        expect(result.isLateCancellation).toBe(true);
      });
    });

    describe("edge cases", () => {
      it("should handle 0 hours until start", async () => {
        const settingsWithTiers = createMockCompanySettings({
          cancellation_policy_enabled: true,
          cancellation_policy_tiers: [createMockTier(24, 100)],
        });

        const txClient = {
          companySettings: {
            findFirst: jest.fn().mockResolvedValue(settingsWithTiers),
          },
        };

        const result = await companySettingsService.getCancellationPolicy(
          txClient as any,
          0, // Cancelling at start time
          null
        );

        expect(result.feePercent).toBe(100);
        expect(result.isLateCancellation).toBe(true);
      });

      it("should handle single tier correctly", async () => {
        const settingsWithSingleTier = createMockCompanySettings({
          cancellation_policy_enabled: true,
          cancellation_policy_tiers: [createMockTier(24, 50)],
        });

        const txClient = {
          companySettings: {
            findFirst: jest.fn().mockResolvedValue(settingsWithSingleTier),
          },
        };

        // Within the single tier
        const result1 = await companySettingsService.getCancellationPolicy(
          txClient as any,
          12,
          null
        );
        expect(result1.feePercent).toBe(50);

        // Beyond the single tier
        const result2 = await companySettingsService.getCancellationPolicy(
          txClient as any,
          36,
          null
        );
        expect(result2.feePercent).toBe(0);
      });
    });
  });
});
