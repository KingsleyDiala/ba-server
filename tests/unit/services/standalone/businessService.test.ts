import { jest, describe, it, expect, beforeEach } from "@jest/globals";

// Mock Prisma client
const mockPrismaBusiness = {
  findMany: jest.fn(),
  findFirst: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  updateMany: jest.fn(),
  count: jest.fn(),
};

const mockPrismaBusinessBranding = {
  create: jest.fn(),
};

const mockPrismaBusinessPaymentSettings = {
  create: jest.fn(),
};

const mockPrismaCustomer = {
  count: jest.fn(),
};

const mockPrismaProduct = {
  count: jest.fn(),
};

const mockPrismaStandaloneInvoice = {
  aggregate: jest.fn(),
};

const mockTransaction = jest.fn((callback: any) => callback({
  business: mockPrismaBusiness,
  businessBranding: mockPrismaBusinessBranding,
  businessPaymentSettings: mockPrismaBusinessPaymentSettings,
}));

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  default: {
    business: mockPrismaBusiness,
    businessBranding: mockPrismaBusinessBranding,
    businessPaymentSettings: mockPrismaBusinessPaymentSettings,
    customer: mockPrismaCustomer,
    product: mockPrismaProduct,
    standaloneInvoice: mockPrismaStandaloneInvoice,
    $transaction: mockTransaction,
  },
}));

describe("Business Service Tests", () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  // ================================================================
  // getAllBusinessesService Tests
  // ================================================================
  describe("getAllBusinessesService", () => {
    it("should return businesses with pagination", async () => {
      const { getAllBusinessesService } = await import(
        "../../../../src/services/db/standalone/businessService.js"
      );

      const mockBusinesses = [
        { id: "biz-1", name: "Business 1", email: "biz1@example.com" },
        { id: "biz-2", name: "Business 2", email: "biz2@example.com" },
      ];

      mockPrismaBusiness.findMany.mockResolvedValueOnce(mockBusinesses);
      mockPrismaBusiness.count.mockResolvedValueOnce(2);

      const result = await getAllBusinessesService({
        limit: 10,
        offset: 0,
      });

      expect(result.data).toEqual(mockBusinesses);
      expect(result.total).toBe(2);
    });

    it("should filter businesses by search term", async () => {
      const { getAllBusinessesService } = await import(
        "../../../../src/services/db/standalone/businessService.js"
      );

      mockPrismaBusiness.findMany.mockResolvedValueOnce([]);
      mockPrismaBusiness.count.mockResolvedValueOnce(0);

      await getAllBusinessesService({ search: "acme" });

      expect(mockPrismaBusiness.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: expect.arrayContaining([
              expect.objectContaining({ name: expect.objectContaining({ contains: "acme" }) }),
            ]),
          }),
        })
      );
    });

    it("should filter businesses by status", async () => {
      const { getAllBusinessesService } = await import(
        "../../../../src/services/db/standalone/businessService.js"
      );

      mockPrismaBusiness.findMany.mockResolvedValueOnce([]);
      mockPrismaBusiness.count.mockResolvedValueOnce(0);

      await getAllBusinessesService({ status: "ACTIVE" });

      expect(mockPrismaBusiness.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: "ACTIVE",
          }),
        })
      );
    });
  });

  // ================================================================
  // getBusinessService Tests
  // ================================================================
  describe("getBusinessService", () => {
    it("should return a business by ID", async () => {
      const { getBusinessService } = await import(
        "../../../../src/services/db/standalone/businessService.js"
      );

      const mockBusiness = {
        id: "biz-1",
        name: "Test Business",
        email: "test@example.com",
      };

      mockPrismaBusiness.findFirst.mockResolvedValueOnce(mockBusiness);

      const result = await getBusinessService("biz-1");

      expect(result).toEqual(mockBusiness);
      expect(mockPrismaBusiness.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "biz-1", deleted_at: null },
        })
      );
    });

    it("should throw BadRequestError if ID is missing", async () => {
      const { getBusinessService } = await import(
        "../../../../src/services/db/standalone/businessService.js"
      );

      await expect(getBusinessService("")).rejects.toThrow(/id.*required/i);
    });

    it("should throw NotFoundError if business does not exist", async () => {
      const { getBusinessService } = await import(
        "../../../../src/services/db/standalone/businessService.js"
      );

      mockPrismaBusiness.findFirst.mockResolvedValueOnce(null);

      await expect(getBusinessService("non-existent")).rejects.toThrow(/not found/i);
    });
  });

  // ================================================================
  // checkBusinessExistsService Tests
  // ================================================================
  describe("checkBusinessExistsService", () => {
    it("should return true if business exists by ID", async () => {
      const { checkBusinessExistsService } = await import(
        "../../../../src/services/db/standalone/businessService.js"
      );

      mockPrismaBusiness.findFirst.mockResolvedValueOnce({ id: "biz-1" });

      const result = await checkBusinessExistsService({ id: "biz-1" });

      expect(result).toBe(true);
    });

    it("should return true if business exists by email", async () => {
      const { checkBusinessExistsService } = await import(
        "../../../../src/services/db/standalone/businessService.js"
      );

      mockPrismaBusiness.findFirst.mockResolvedValueOnce({ id: "biz-1", email: "test@example.com" });

      const result = await checkBusinessExistsService({ email: "test@example.com" });

      expect(result).toBe(true);
    });

    it("should return false if business does not exist", async () => {
      const { checkBusinessExistsService } = await import(
        "../../../../src/services/db/standalone/businessService.js"
      );

      mockPrismaBusiness.findFirst.mockResolvedValueOnce(null);

      const result = await checkBusinessExistsService({ id: "non-existent" });

      expect(result).toBe(false);
    });
  });

  // ================================================================
  // createBusinessService Tests
  // ================================================================
  describe("createBusinessService", () => {
    it("should create a business successfully", async () => {
      const { createBusinessService } = await import(
        "../../../../src/services/db/standalone/businessService.js"
      );

      // No email conflict
      mockPrismaBusiness.findFirst
        .mockResolvedValueOnce(null) // checkBusinessExistsService
        .mockResolvedValueOnce({ id: "biz-new", name: "New Business" }); // getBusinessService

      const mockCreated = { id: "biz-new", name: "New Business", email: "new@example.com" };

      mockTransaction.mockImplementationOnce((callback: any) =>
        callback({
          business: { create: jest.fn().mockResolvedValueOnce(mockCreated) },
          businessBranding: { create: jest.fn().mockResolvedValueOnce({}) },
          businessPaymentSettings: { create: jest.fn().mockResolvedValueOnce({}) },
        })
      );

      const result = await createBusinessService({
        name: "New Business",
        email: "new@example.com",
      });

      expect(result).toEqual({ id: "biz-new", name: "New Business" });
    });

    it("should throw ConflictError if email already exists", async () => {
      const { createBusinessService } = await import(
        "../../../../src/services/db/standalone/businessService.js"
      );

      mockPrismaBusiness.findFirst.mockResolvedValueOnce({ id: "existing", email: "existing@example.com" });

      await expect(
        createBusinessService({
          name: "New Business",
          email: "existing@example.com",
        })
      ).rejects.toThrow();
    });

    it("should create default branding and payment settings", async () => {
      const { createBusinessService } = await import(
        "../../../../src/services/db/standalone/businessService.js"
      );

      mockPrismaBusiness.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: "biz-new" });

      const mockBusinessCreate = jest.fn().mockResolvedValueOnce({ id: "biz-new" });
      const mockBrandingCreate = jest.fn().mockResolvedValueOnce({});
      const mockPaymentSettingsCreate = jest.fn().mockResolvedValueOnce({});

      mockTransaction.mockImplementationOnce((callback: any) =>
        callback({
          business: { create: mockBusinessCreate },
          businessBranding: { create: mockBrandingCreate },
          businessPaymentSettings: { create: mockPaymentSettingsCreate },
        })
      );

      await createBusinessService({
        name: "New Business",
        email: "new@example.com",
      });

      expect(mockBrandingCreate).toHaveBeenCalled();
      expect(mockPaymentSettingsCreate).toHaveBeenCalled();
    });
  });

  // ================================================================
  // updateBusinessService Tests
  // ================================================================
  describe("updateBusinessService", () => {
    it("should update a business successfully", async () => {
      const { updateBusinessService } = await import(
        "../../../../src/services/db/standalone/businessService.js"
      );

      mockPrismaBusiness.findFirst.mockResolvedValueOnce({ id: "biz-1" }); // exists check

      const updatedBusiness = {
        id: "biz-1",
        name: "Updated Business",
        email: "test@example.com",
      };

      mockPrismaBusiness.update.mockResolvedValueOnce(updatedBusiness);

      const result = await updateBusinessService("biz-1", { name: "Updated Business" });

      expect(result.name).toBe("Updated Business");
    });

    it("should throw NotFoundError if business does not exist", async () => {
      const { updateBusinessService } = await import(
        "../../../../src/services/db/standalone/businessService.js"
      );

      mockPrismaBusiness.findFirst.mockResolvedValueOnce(null);

      await expect(
        updateBusinessService("non-existent", { name: "Test" })
      ).rejects.toThrow(/not found/i);
    });

    it("should throw ConflictError if updating to existing email", async () => {
      const { updateBusinessService } = await import(
        "../../../../src/services/db/standalone/businessService.js"
      );

      mockPrismaBusiness.findFirst
        .mockResolvedValueOnce({ id: "biz-1" }) // exists check
        .mockResolvedValueOnce({ id: "biz-2", email: "existing@example.com" }); // email conflict

      await expect(
        updateBusinessService("biz-1", { email: "existing@example.com" })
      ).rejects.toThrow();
    });
  });

  // ================================================================
  // deleteBusinessesService Tests
  // ================================================================
  describe("deleteBusinessesService", () => {
    it("should soft delete businesses successfully", async () => {
      const { deleteBusinessesService } = await import(
        "../../../../src/services/db/standalone/businessService.js"
      );

      mockPrismaBusiness.findMany.mockResolvedValueOnce([
        { id: "biz-1" },
        { id: "biz-2" },
      ]);

      mockPrismaBusiness.updateMany.mockResolvedValueOnce({ count: 2 });

      const result = await deleteBusinessesService(["biz-1", "biz-2"]);

      expect(result.count).toBe(2);
      expect(mockPrismaBusiness.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: { in: ["biz-1", "biz-2"] } },
          data: { deleted_at: expect.any(Date) },
        })
      );
    });

    it("should throw BadRequestError if ids array is empty", async () => {
      const { deleteBusinessesService } = await import(
        "../../../../src/services/db/standalone/businessService.js"
      );

      await expect(deleteBusinessesService([])).rejects.toThrow(/required/i);
    });

    it("should throw NotFoundError if some IDs do not exist", async () => {
      const { deleteBusinessesService } = await import(
        "../../../../src/services/db/standalone/businessService.js"
      );

      mockPrismaBusiness.findMany.mockResolvedValueOnce([{ id: "biz-1" }]);

      await expect(
        deleteBusinessesService(["biz-1", "biz-2"])
      ).rejects.toThrow(/biz-2/i);
    });
  });

  // ================================================================
  // archiveBusinessService Tests
  // ================================================================
  describe("archiveBusinessService", () => {
    it("should archive a business successfully", async () => {
      const { archiveBusinessService } = await import(
        "../../../../src/services/db/standalone/businessService.js"
      );

      mockPrismaBusiness.findFirst.mockResolvedValueOnce({ id: "biz-1" });

      const archivedBusiness = {
        id: "biz-1",
        status: "INACTIVE",
        archived_at: new Date(),
      };

      mockPrismaBusiness.update.mockResolvedValueOnce(archivedBusiness);

      const result = await archiveBusinessService("biz-1");

      expect(result.status).toBe("INACTIVE");
      expect(mockPrismaBusiness.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "biz-1" },
          data: expect.objectContaining({
            status: "INACTIVE",
            archived_at: expect.any(Date),
          }),
        })
      );
    });

    it("should throw NotFoundError if business does not exist", async () => {
      const { archiveBusinessService } = await import(
        "../../../../src/services/db/standalone/businessService.js"
      );

      mockPrismaBusiness.findFirst.mockResolvedValueOnce(null);

      await expect(archiveBusinessService("non-existent")).rejects.toThrow(/not found/i);
    });
  });

  // ================================================================
  // getBusinessStatsService Tests
  // ================================================================
  describe("getBusinessStatsService", () => {
    it("should return business statistics", async () => {
      const { getBusinessStatsService } = await import(
        "../../../../src/services/db/standalone/businessService.js"
      );

      mockPrismaBusiness.findFirst.mockResolvedValueOnce({ id: "biz-1" });

      mockPrismaCustomer.count.mockResolvedValueOnce(50);
      mockPrismaProduct.count.mockResolvedValueOnce(25);
      mockPrismaStandaloneInvoice.aggregate.mockResolvedValueOnce({
        _count: { id: 100 },
        _sum: { total_amount: 50000, balance_due: 5000 },
      });

      const result = await getBusinessStatsService("biz-1");

      expect(result).toEqual({
        totalCustomers: 50,
        totalProducts: 25,
        totalInvoices: 100,
        totalRevenue: 50000,
        outstandingBalance: 5000,
      });
    });

    it("should throw NotFoundError if business does not exist", async () => {
      const { getBusinessStatsService } = await import(
        "../../../../src/services/db/standalone/businessService.js"
      );

      mockPrismaBusiness.findFirst.mockResolvedValueOnce(null);

      await expect(getBusinessStatsService("non-existent")).rejects.toThrow(/not found/i);
    });

    it("should handle null aggregate values", async () => {
      const { getBusinessStatsService } = await import(
        "../../../../src/services/db/standalone/businessService.js"
      );

      mockPrismaBusiness.findFirst.mockResolvedValueOnce({ id: "biz-1" });

      mockPrismaCustomer.count.mockResolvedValueOnce(0);
      mockPrismaProduct.count.mockResolvedValueOnce(0);
      mockPrismaStandaloneInvoice.aggregate.mockResolvedValueOnce({
        _count: { id: 0 },
        _sum: { total_amount: null, balance_due: null },
      });

      const result = await getBusinessStatsService("biz-1");

      expect(result).toEqual({
        totalCustomers: 0,
        totalProducts: 0,
        totalInvoices: 0,
        totalRevenue: 0,
        outstandingBalance: 0,
      });
    });
  });
});
