import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import { appErrorMock } from "../../../helpers/app-error.mock.js";

// Mock app errors
jest.unstable_mockModule("@/middleware/appError.js", () => appErrorMock);

// Mock service translation helper
jest.unstable_mockModule("@/utils/service-translation-helper.js", () => ({
  __esModule: true,
  serviceMessages: {
    validation: {
      idRequired: (entity: string) => `${entity} ID is required`,
      recordNotFound: (entity: string) => `${entity} not found`,
      alreadyExists: (entity: string) => `${entity} already exists`,
    },
  },
  createServiceMessages: jest.fn(() => ({
    validation: {
      idRequired: (entity: string) => `${entity} ID is required`,
      recordNotFound: (entity: string) => `${entity} not found`,
      alreadyExists: (entity: string) => `${entity} already exists`,
    },
  })),
}));

// Mock prisma
const mockPrisma = {
  bankAccountPreset: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
  },
  business: {
    findFirst: jest.fn(),
  },
  $transaction: jest.fn(),
};

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

describe("Bank Account Preset Service", () => {
  let getBankAccountPresetsService: typeof import("../../../../src/services/db/standalone/bank-account-preset-service.js").getBankAccountPresetsService;
  let getBankAccountPresetService: typeof import("../../../../src/services/db/standalone/bank-account-preset-service.js").getBankAccountPresetService;
  let createBankAccountPresetService: typeof import("../../../../src/services/db/standalone/bank-account-preset-service.js").createBankAccountPresetService;
  let updateBankAccountPresetService: typeof import("../../../../src/services/db/standalone/bank-account-preset-service.js").updateBankAccountPresetService;
  let deleteBankAccountPresetService: typeof import("../../../../src/services/db/standalone/bank-account-preset-service.js").deleteBankAccountPresetService;
  let setDefaultBankAccountPresetService: typeof import("../../../../src/services/db/standalone/bank-account-preset-service.js").setDefaultBankAccountPresetService;
  let getAllBankAccountOptionsService: typeof import("../../../../src/services/db/standalone/bank-account-preset-service.js").getAllBankAccountOptionsService;

  const mockPreset = {
    id: "preset-123",
    business_id: "business-123",
    name: "Primary Bank Account",
    bank_name: "Deutsche Bank",
    iban: "DE89370400440532013000",
    bic: "COBADEFFXXX",
    account_holder: "Test Company GmbH",
    is_default: true,
    deleted_at: null,
    created_at: new Date(),
    updated_at: new Date(),
    business: { id: "business-123", name: "Test Business" },
  };

  const mockBusiness = {
    id: "business-123",
    name: "Test Business",
    bank_name: "Company Bank",
    bank_iban: "DE89370400440532013001",
    bank_bic: "COBADEFFYYY",
    bank_account_holder: "Test Business GmbH",
    deleted_at: null,
  };

  beforeAll(async () => {
    const module = await import(
      "../../../../src/services/db/standalone/bank-account-preset-service.js"
    );
    getBankAccountPresetsService = module.getBankAccountPresetsService;
    getBankAccountPresetService = module.getBankAccountPresetService;
    createBankAccountPresetService = module.createBankAccountPresetService;
    updateBankAccountPresetService = module.updateBankAccountPresetService;
    deleteBankAccountPresetService = module.deleteBankAccountPresetService;
    setDefaultBankAccountPresetService = module.setDefaultBankAccountPresetService;
    getAllBankAccountOptionsService = module.getAllBankAccountOptionsService;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("getBankAccountPresetsService", () => {
    it("should return all non-deleted presets for a business", async () => {
      const presets = [mockPreset, { ...mockPreset, id: "preset-456", name: "Secondary" }];
      mockPrisma.bankAccountPreset.findMany.mockResolvedValue(presets);

      const result = await getBankAccountPresetsService({ business_id: "business-123" });

      expect(result).toEqual(presets);
      expect(mockPrisma.bankAccountPreset.findMany).toHaveBeenCalledWith({
        where: { business_id: "business-123", deleted_at: null },
        orderBy: [{ is_default: "desc" }, { name: "asc" }],
      });
    });

    it("should include deleted presets when include_deleted is true", async () => {
      mockPrisma.bankAccountPreset.findMany.mockResolvedValue([mockPreset]);

      await getBankAccountPresetsService({
        business_id: "business-123",
        include_deleted: true,
      });

      expect(mockPrisma.bankAccountPreset.findMany).toHaveBeenCalledWith({
        where: { business_id: "business-123" },
        orderBy: [{ is_default: "desc" }, { name: "asc" }],
      });
    });

    it("should return empty array when no presets exist", async () => {
      mockPrisma.bankAccountPreset.findMany.mockResolvedValue([]);

      const result = await getBankAccountPresetsService({ business_id: "new-business" });

      expect(result).toEqual([]);
    });
  });

  describe("getBankAccountPresetService", () => {
    it("should return a preset by ID", async () => {
      mockPrisma.bankAccountPreset.findFirst.mockResolvedValue(mockPreset);

      const result = await getBankAccountPresetService("preset-123", "business-123");

      expect(result).toEqual(mockPreset);
      expect(mockPrisma.bankAccountPreset.findFirst).toHaveBeenCalledWith({
        where: { id: "preset-123", business_id: "business-123", deleted_at: null },
        include: expect.any(Object),
      });
    });

    it("should throw BadRequestError when ID is empty", async () => {
      await expect(
        getBankAccountPresetService("", "business-123")
      ).rejects.toThrow(appErrorMock.BadRequestError);
    });

    it("should throw NotFoundError when preset does not exist", async () => {
      mockPrisma.bankAccountPreset.findFirst.mockResolvedValue(null);

      await expect(
        getBankAccountPresetService("non-existent", "business-123")
      ).rejects.toThrow(appErrorMock.NotFoundError);
    });
  });

  describe("createBankAccountPresetService", () => {
    const createData = {
      business_id: "business-123",
      name: "New Account",
      bank_name: "Sparkasse",
      iban: "DE89370400440532013002",
      bic: "SPKXXXXXX",
      account_holder: "New Account Holder",
      is_default: false,
    };

    it("should create a new preset", async () => {
      mockPrisma.business.findFirst.mockResolvedValue(mockBusiness);
      mockPrisma.bankAccountPreset.findFirst.mockResolvedValue(null); // Name doesn't exist
      mockPrisma.bankAccountPreset.create.mockResolvedValue({
        id: "new-preset-123",
        ...createData,
      });

      const result = await createBankAccountPresetService(createData);

      expect(result.id).toBe("new-preset-123");
      expect(mockPrisma.bankAccountPreset.create).toHaveBeenCalled();
    });

    it("should throw NotFoundError when business does not exist", async () => {
      mockPrisma.business.findFirst.mockResolvedValue(null);

      await expect(createBankAccountPresetService(createData)).rejects.toThrow(
        appErrorMock.NotFoundError
      );
    });

    it("should throw ConflictError when name already exists", async () => {
      mockPrisma.business.findFirst.mockResolvedValue(mockBusiness);
      mockPrisma.bankAccountPreset.findFirst.mockResolvedValue(mockPreset);

      await expect(createBankAccountPresetService(createData)).rejects.toThrow(
        appErrorMock.ConflictError
      );
    });

    it("should unset existing default when creating new default", async () => {
      mockPrisma.business.findFirst.mockResolvedValue(mockBusiness);
      mockPrisma.bankAccountPreset.findFirst.mockResolvedValue(null);
      mockPrisma.bankAccountPreset.updateMany.mockResolvedValue({ count: 1 });
      mockPrisma.bankAccountPreset.create.mockResolvedValue({
        id: "new-preset-123",
        ...createData,
        is_default: true,
      });

      await createBankAccountPresetService({ ...createData, is_default: true });

      expect(mockPrisma.bankAccountPreset.updateMany).toHaveBeenCalledWith({
        where: {
          business_id: "business-123",
          is_default: true,
          deleted_at: null,
        },
        data: { is_default: false },
      });
    });

    it("should create preset with optional BIC as null", async () => {
      mockPrisma.business.findFirst.mockResolvedValue(mockBusiness);
      mockPrisma.bankAccountPreset.findFirst.mockResolvedValue(null);
      mockPrisma.bankAccountPreset.create.mockResolvedValue({
        id: "new-preset-456",
        ...createData,
        bic: null,
      });

      const result = await createBankAccountPresetService({
        ...createData,
        bic: null,
      });

      expect(result.bic).toBeNull();
    });
  });

  describe("updateBankAccountPresetService", () => {
    it("should update an existing preset", async () => {
      mockPrisma.bankAccountPreset.findFirst
        .mockResolvedValueOnce(mockPreset) // Preset exists
        .mockResolvedValueOnce(null); // Name is unique
      mockPrisma.bankAccountPreset.update.mockResolvedValue({
        ...mockPreset,
        name: "Updated Name",
      });

      const result = await updateBankAccountPresetService("preset-123", "business-123", {
        name: "Updated Name",
      });

      expect(result.name).toBe("Updated Name");
    });

    it("should throw NotFoundError when preset does not exist", async () => {
      mockPrisma.bankAccountPreset.findFirst.mockResolvedValue(null);

      await expect(
        updateBankAccountPresetService("non-existent", "business-123", {
          name: "Test",
        })
      ).rejects.toThrow(appErrorMock.NotFoundError);
    });

    it("should throw ConflictError when new name already exists", async () => {
      mockPrisma.bankAccountPreset.findFirst
        .mockResolvedValueOnce(mockPreset) // Preset exists
        .mockResolvedValueOnce({ id: "other-preset", name: "Existing Name" }); // Name conflict

      await expect(
        updateBankAccountPresetService("preset-123", "business-123", {
          name: "Existing Name",
        })
      ).rejects.toThrow(appErrorMock.ConflictError);
    });

    it("should unset existing default when updating to default", async () => {
      mockPrisma.bankAccountPreset.findFirst.mockResolvedValue({
        ...mockPreset,
        is_default: false,
      });
      mockPrisma.bankAccountPreset.updateMany.mockResolvedValue({ count: 1 });
      mockPrisma.bankAccountPreset.update.mockResolvedValue({
        ...mockPreset,
        is_default: true,
      });

      await updateBankAccountPresetService("preset-123", "business-123", {
        is_default: true,
      });

      expect(mockPrisma.bankAccountPreset.updateMany).toHaveBeenCalled();
    });
  });

  describe("deleteBankAccountPresetService", () => {
    it("should soft delete a preset", async () => {
      mockPrisma.bankAccountPreset.findFirst.mockResolvedValue(mockPreset);
      mockPrisma.bankAccountPreset.update.mockResolvedValue({
        ...mockPreset,
        deleted_at: new Date(),
      });

      await deleteBankAccountPresetService("preset-123", "business-123");

      expect(mockPrisma.bankAccountPreset.update).toHaveBeenCalledWith({
        where: { id: "preset-123" },
        data: { deleted_at: expect.any(Date) },
      });
    });

    it("should throw NotFoundError when preset does not exist", async () => {
      mockPrisma.bankAccountPreset.findFirst.mockResolvedValue(null);

      await expect(
        deleteBankAccountPresetService("non-existent", "business-123")
      ).rejects.toThrow(appErrorMock.NotFoundError);
    });
  });

  describe("setDefaultBankAccountPresetService", () => {
    it("should set a preset as default", async () => {
      mockPrisma.bankAccountPreset.findFirst.mockResolvedValue({
        ...mockPreset,
        is_default: false,
      });
      mockPrisma.$transaction.mockResolvedValue([{ count: 1 }, mockPreset]);
      mockPrisma.bankAccountPreset.findUnique.mockResolvedValue({
        ...mockPreset,
        is_default: true,
      });

      const result = await setDefaultBankAccountPresetService("preset-123", "business-123");

      expect(result.is_default).toBe(true);
    });

    it("should throw NotFoundError when preset does not exist", async () => {
      mockPrisma.bankAccountPreset.findFirst.mockResolvedValue(null);

      await expect(
        setDefaultBankAccountPresetService("non-existent", "business-123")
      ).rejects.toThrow(appErrorMock.NotFoundError);
    });
  });

  describe("getAllBankAccountOptionsService", () => {
    it("should return combined company and preset options", async () => {
      mockPrisma.business.findFirst.mockResolvedValue(mockBusiness);
      mockPrisma.bankAccountPreset.findMany.mockResolvedValue([
        { ...mockPreset, is_default: false },
      ]);

      const result = await getAllBankAccountOptionsService("business-123");

      expect(result.length).toBe(2);
      expect(result[0].type).toBe("company");
      expect(result[0].is_default).toBe(true); // Company is default when no preset is default
      expect(result[1].type).toBe("preset");
    });

    it("should mark preset as default when it has is_default flag", async () => {
      mockPrisma.business.findFirst.mockResolvedValue(mockBusiness);
      mockPrisma.bankAccountPreset.findMany.mockResolvedValue([
        { ...mockPreset, is_default: true },
      ]);

      const result = await getAllBankAccountOptionsService("business-123");

      const companyOption = result.find((o) => o.type === "company");
      const presetOption = result.find((o) => o.type === "preset");

      expect(companyOption?.is_default).toBe(false);
      expect(presetOption?.is_default).toBe(true);
    });

    it("should not include company option if bank info is not configured", async () => {
      mockPrisma.business.findFirst.mockResolvedValue({
        ...mockBusiness,
        bank_name: null,
        bank_iban: null,
      });
      mockPrisma.bankAccountPreset.findMany.mockResolvedValue([mockPreset]);

      const result = await getAllBankAccountOptionsService("business-123");

      expect(result.length).toBe(1);
      expect(result[0].type).toBe("preset");
    });

    it("should return empty array when no options exist", async () => {
      mockPrisma.business.findFirst.mockResolvedValue({
        ...mockBusiness,
        bank_name: null,
        bank_iban: null,
      });
      mockPrisma.bankAccountPreset.findMany.mockResolvedValue([]);

      const result = await getAllBankAccountOptionsService("business-123");

      expect(result).toEqual([]);
    });
  });
});
