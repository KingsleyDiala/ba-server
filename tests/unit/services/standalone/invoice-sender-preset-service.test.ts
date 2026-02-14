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
  invoiceSenderPreset: {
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

describe("Invoice Sender Preset Service", () => {
  let getSenderPresetsService: typeof import("../../../../src/services/db/standalone/invoice-sender-preset-service.js").getSenderPresetsService;
  let getSenderPresetService: typeof import("../../../../src/services/db/standalone/invoice-sender-preset-service.js").getSenderPresetService;
  let createSenderPresetService: typeof import("../../../../src/services/db/standalone/invoice-sender-preset-service.js").createSenderPresetService;
  let updateSenderPresetService: typeof import("../../../../src/services/db/standalone/invoice-sender-preset-service.js").updateSenderPresetService;
  let deleteSenderPresetService: typeof import("../../../../src/services/db/standalone/invoice-sender-preset-service.js").deleteSenderPresetService;
  let setDefaultSenderPresetService: typeof import("../../../../src/services/db/standalone/invoice-sender-preset-service.js").setDefaultSenderPresetService;
  let getAllSenderOptionsService: typeof import("../../../../src/services/db/standalone/invoice-sender-preset-service.js").getAllSenderOptionsService;

  const mockPreset = {
    id: "preset-123",
    business_id: "business-123",
    name: "Main Office",
    sender_name: "Test Company GmbH",
    phone: "+49 123 456789",
    address: "Hauptstraße 1, 12345 Berlin",
    is_default: true,
    deleted_at: null,
    created_at: new Date(),
    updated_at: new Date(),
    business: { id: "business-123", name: "Test Business" },
  };

  const mockBusiness = {
    id: "business-123",
    name: "Test Business",
    legal_name: "Test Business GmbH",
    phone: "+49 987 654321",
    address: "Business Street 1",
    city: "Berlin",
    postcode: "10115",
    country: "Germany",
    deleted_at: null,
    branding: {
      logo_file: {
        url: "https://example.com/logo.png",
      },
    },
  };

  beforeAll(async () => {
    const module = await import(
      "../../../../src/services/db/standalone/invoice-sender-preset-service.js"
    );
    getSenderPresetsService = module.getSenderPresetsService;
    getSenderPresetService = module.getSenderPresetService;
    createSenderPresetService = module.createSenderPresetService;
    updateSenderPresetService = module.updateSenderPresetService;
    deleteSenderPresetService = module.deleteSenderPresetService;
    setDefaultSenderPresetService = module.setDefaultSenderPresetService;
    getAllSenderOptionsService = module.getAllSenderOptionsService;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("getSenderPresetsService", () => {
    it("should return all non-deleted presets for a business", async () => {
      const presets = [mockPreset, { ...mockPreset, id: "preset-456", name: "Branch Office" }];
      mockPrisma.invoiceSenderPreset.findMany.mockResolvedValue(presets);

      const result = await getSenderPresetsService({ business_id: "business-123" });

      expect(result).toEqual(presets);
      expect(mockPrisma.invoiceSenderPreset.findMany).toHaveBeenCalledWith({
        where: { business_id: "business-123", deleted_at: null },
        orderBy: [{ is_default: "desc" }, { name: "asc" }],
      });
    });

    it("should include deleted presets when include_deleted is true", async () => {
      mockPrisma.invoiceSenderPreset.findMany.mockResolvedValue([mockPreset]);

      await getSenderPresetsService({
        business_id: "business-123",
        include_deleted: true,
      });

      expect(mockPrisma.invoiceSenderPreset.findMany).toHaveBeenCalledWith({
        where: { business_id: "business-123" },
        orderBy: [{ is_default: "desc" }, { name: "asc" }],
      });
    });

    it("should return empty array when no presets exist", async () => {
      mockPrisma.invoiceSenderPreset.findMany.mockResolvedValue([]);

      const result = await getSenderPresetsService({ business_id: "new-business" });

      expect(result).toEqual([]);
    });
  });

  describe("getSenderPresetService", () => {
    it("should return a preset by ID", async () => {
      mockPrisma.invoiceSenderPreset.findFirst.mockResolvedValue(mockPreset);

      const result = await getSenderPresetService("preset-123", "business-123");

      expect(result).toEqual(mockPreset);
      expect(mockPrisma.invoiceSenderPreset.findFirst).toHaveBeenCalledWith({
        where: { id: "preset-123", business_id: "business-123", deleted_at: null },
        include: expect.any(Object),
      });
    });

    it("should throw BadRequestError when ID is empty", async () => {
      await expect(
        getSenderPresetService("", "business-123")
      ).rejects.toThrow(appErrorMock.BadRequestError);
    });

    it("should throw NotFoundError when preset does not exist", async () => {
      mockPrisma.invoiceSenderPreset.findFirst.mockResolvedValue(null);

      await expect(
        getSenderPresetService("non-existent", "business-123")
      ).rejects.toThrow(appErrorMock.NotFoundError);
    });
  });

  describe("createSenderPresetService", () => {
    const createData = {
      business_id: "business-123",
      name: "New Office",
      sender_name: "New Sender Name",
      phone: "+49 111 222333",
      address: "New Street 123",
      is_default: false,
    };

    it("should create a new preset", async () => {
      mockPrisma.business.findFirst.mockResolvedValue(mockBusiness);
      mockPrisma.invoiceSenderPreset.findFirst.mockResolvedValue(null);
      mockPrisma.invoiceSenderPreset.create.mockResolvedValue({
        id: "new-preset-123",
        ...createData,
      });

      const result = await createSenderPresetService(createData);

      expect(result.id).toBe("new-preset-123");
      expect(mockPrisma.invoiceSenderPreset.create).toHaveBeenCalled();
    });

    it("should throw NotFoundError when business does not exist", async () => {
      mockPrisma.business.findFirst.mockResolvedValue(null);

      await expect(createSenderPresetService(createData)).rejects.toThrow(
        appErrorMock.NotFoundError
      );
    });

    it("should throw ConflictError when name already exists", async () => {
      mockPrisma.business.findFirst.mockResolvedValue(mockBusiness);
      mockPrisma.invoiceSenderPreset.findFirst.mockResolvedValue(mockPreset);

      await expect(createSenderPresetService(createData)).rejects.toThrow(
        appErrorMock.ConflictError
      );
    });

    it("should unset existing default when creating new default", async () => {
      mockPrisma.business.findFirst.mockResolvedValue(mockBusiness);
      mockPrisma.invoiceSenderPreset.findFirst.mockResolvedValue(null);
      mockPrisma.invoiceSenderPreset.updateMany.mockResolvedValue({ count: 1 });
      mockPrisma.invoiceSenderPreset.create.mockResolvedValue({
        id: "new-preset-123",
        ...createData,
        is_default: true,
      });

      await createSenderPresetService({ ...createData, is_default: true });

      expect(mockPrisma.invoiceSenderPreset.updateMany).toHaveBeenCalledWith({
        where: {
          business_id: "business-123",
          is_default: true,
          deleted_at: null,
        },
        data: { is_default: false },
      });
    });

    it("should create preset with optional phone as null", async () => {
      mockPrisma.business.findFirst.mockResolvedValue(mockBusiness);
      mockPrisma.invoiceSenderPreset.findFirst.mockResolvedValue(null);
      mockPrisma.invoiceSenderPreset.create.mockResolvedValue({
        id: "new-preset-456",
        ...createData,
        phone: null,
      });

      const result = await createSenderPresetService({
        ...createData,
        phone: null,
      });

      expect(result.phone).toBeNull();
    });
  });

  describe("updateSenderPresetService", () => {
    it("should update an existing preset", async () => {
      mockPrisma.invoiceSenderPreset.findFirst
        .mockResolvedValueOnce(mockPreset) // Preset exists
        .mockResolvedValueOnce(null); // Name is unique
      mockPrisma.invoiceSenderPreset.update.mockResolvedValue({
        ...mockPreset,
        name: "Updated Name",
      });

      const result = await updateSenderPresetService("preset-123", "business-123", {
        name: "Updated Name",
      });

      expect(result.name).toBe("Updated Name");
    });

    it("should throw NotFoundError when preset does not exist", async () => {
      mockPrisma.invoiceSenderPreset.findFirst.mockResolvedValue(null);

      await expect(
        updateSenderPresetService("non-existent", "business-123", {
          name: "Test",
        })
      ).rejects.toThrow(appErrorMock.NotFoundError);
    });

    it("should throw ConflictError when new name already exists", async () => {
      mockPrisma.invoiceSenderPreset.findFirst
        .mockResolvedValueOnce(mockPreset)
        .mockResolvedValueOnce({ id: "other-preset", name: "Existing Name" });

      await expect(
        updateSenderPresetService("preset-123", "business-123", {
          name: "Existing Name",
        })
      ).rejects.toThrow(appErrorMock.ConflictError);
    });

    it("should unset existing default when updating to default", async () => {
      mockPrisma.invoiceSenderPreset.findFirst.mockResolvedValue({
        ...mockPreset,
        is_default: false,
      });
      mockPrisma.invoiceSenderPreset.updateMany.mockResolvedValue({ count: 1 });
      mockPrisma.invoiceSenderPreset.update.mockResolvedValue({
        ...mockPreset,
        is_default: true,
      });

      await updateSenderPresetService("preset-123", "business-123", {
        is_default: true,
      });

      expect(mockPrisma.invoiceSenderPreset.updateMany).toHaveBeenCalled();
    });
  });

  describe("deleteSenderPresetService", () => {
    it("should soft delete a preset", async () => {
      mockPrisma.invoiceSenderPreset.findFirst.mockResolvedValue(mockPreset);
      mockPrisma.invoiceSenderPreset.update.mockResolvedValue({
        ...mockPreset,
        deleted_at: new Date(),
      });

      await deleteSenderPresetService("preset-123", "business-123");

      expect(mockPrisma.invoiceSenderPreset.update).toHaveBeenCalledWith({
        where: { id: "preset-123" },
        data: { deleted_at: expect.any(Date) },
      });
    });

    it("should throw NotFoundError when preset does not exist", async () => {
      mockPrisma.invoiceSenderPreset.findFirst.mockResolvedValue(null);

      await expect(
        deleteSenderPresetService("non-existent", "business-123")
      ).rejects.toThrow(appErrorMock.NotFoundError);
    });
  });

  describe("setDefaultSenderPresetService", () => {
    it("should set a preset as default", async () => {
      mockPrisma.invoiceSenderPreset.findFirst.mockResolvedValue({
        ...mockPreset,
        is_default: false,
      });
      mockPrisma.$transaction.mockResolvedValue([{ count: 1 }, mockPreset]);
      mockPrisma.invoiceSenderPreset.findUnique.mockResolvedValue({
        ...mockPreset,
        is_default: true,
      });

      const result = await setDefaultSenderPresetService("preset-123", "business-123");

      expect(result.is_default).toBe(true);
    });

    it("should throw NotFoundError when preset does not exist", async () => {
      mockPrisma.invoiceSenderPreset.findFirst.mockResolvedValue(null);

      await expect(
        setDefaultSenderPresetService("non-existent", "business-123")
      ).rejects.toThrow(appErrorMock.NotFoundError);
    });
  });

  describe("getAllSenderOptionsService", () => {
    it("should return combined company and preset options", async () => {
      mockPrisma.business.findFirst.mockResolvedValue(mockBusiness);
      mockPrisma.invoiceSenderPreset.findMany.mockResolvedValue([
        { ...mockPreset, is_default: false },
      ]);

      const result = await getAllSenderOptionsService("business-123");

      expect(result.length).toBe(2);
      expect(result[0].type).toBe("company");
      expect(result[0].is_default).toBe(true);
      expect(result[0].logo_url).toBe("https://example.com/logo.png");
      expect(result[1].type).toBe("preset");
    });

    it("should mark preset as default when it has is_default flag", async () => {
      mockPrisma.business.findFirst.mockResolvedValue(mockBusiness);
      mockPrisma.invoiceSenderPreset.findMany.mockResolvedValue([
        { ...mockPreset, is_default: true },
      ]);

      const result = await getAllSenderOptionsService("business-123");

      const companyOption = result.find((o) => o.type === "company");
      const presetOption = result.find((o) => o.type === "preset");

      expect(companyOption?.is_default).toBe(false);
      expect(presetOption?.is_default).toBe(true);
    });

    it("should use legal_name over name for sender_name", async () => {
      mockPrisma.business.findFirst.mockResolvedValue({
        ...mockBusiness,
        legal_name: "Legal Business Name",
        name: "Display Name",
      });
      mockPrisma.invoiceSenderPreset.findMany.mockResolvedValue([]);

      const result = await getAllSenderOptionsService("business-123");

      expect(result[0].sender_name).toBe("Legal Business Name");
    });

    it("should fall back to name when legal_name is null", async () => {
      mockPrisma.business.findFirst.mockResolvedValue({
        ...mockBusiness,
        legal_name: null,
      });
      mockPrisma.invoiceSenderPreset.findMany.mockResolvedValue([]);

      const result = await getAllSenderOptionsService("business-123");

      expect(result[0].sender_name).toBe("Test Business");
    });

    it("should combine address components correctly", async () => {
      mockPrisma.business.findFirst.mockResolvedValue(mockBusiness);
      mockPrisma.invoiceSenderPreset.findMany.mockResolvedValue([]);

      const result = await getAllSenderOptionsService("business-123");

      expect(result[0].address).toContain("Business Street 1");
      expect(result[0].address).toContain("10115");
      expect(result[0].address).toContain("Berlin");
    });

    it("should handle missing branding/logo gracefully", async () => {
      mockPrisma.business.findFirst.mockResolvedValue({
        ...mockBusiness,
        branding: null,
      });
      mockPrisma.invoiceSenderPreset.findMany.mockResolvedValue([mockPreset]);

      const result = await getAllSenderOptionsService("business-123");

      expect(result[0].logo_url).toBeNull();
      expect(result[1].logo_url).toBeNull();
    });

    it("should share company logo with all presets", async () => {
      mockPrisma.business.findFirst.mockResolvedValue(mockBusiness);
      mockPrisma.invoiceSenderPreset.findMany.mockResolvedValue([
        { ...mockPreset, id: "preset-1", is_default: false },
        { ...mockPreset, id: "preset-2", is_default: false },
      ]);

      const result = await getAllSenderOptionsService("business-123");

      const presets = result.filter((o) => o.type === "preset");
      expect(presets[0].logo_url).toBe("https://example.com/logo.png");
      expect(presets[1].logo_url).toBe("https://example.com/logo.png");
    });
  });
});
