/**
 * Price Lists Service Unit Tests
 *
 * Tests price list management:
 * - PriceListService: CRUD operations for price lists
 * - PriceListItemService: CRUD operations for price list items
 * - PriceListEntryTypeService: CRUD operations for entry types
 */

import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";

// Mock Prisma client
const mockPrisma = {
  priceList: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
  },
  priceListItem: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    deleteMany: jest.fn(),
  },
  priceListEntryType: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  class: {
    findUnique: jest.fn(),
  },
  $transaction: jest.fn(),
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock service translation helper
jest.unstable_mockModule("../../../../../src/utils/service-translation-helper.js", () => ({
  serviceMessages: {
    validation: {
      recordNotFound: (entity: string) => `${entity} not found`,
      idRequired: (entity: string) => `ID is required for ${entity}`,
    },
  },
}));

// Mock AppError
jest.unstable_mockModule("../../../../../src/middleware/appError.js", () => ({
  NotFoundError: class NotFoundError extends Error {
    constructor(message: string) {
      super(message);
      this.name = "NotFoundError";
    }
  },
  BadRequestError: class BadRequestError extends Error {
    constructor(message: string) {
      super(message);
      this.name = "BadRequestError";
    }
  },
  ConflictError: class ConflictError extends Error {
    constructor(message: string) {
      super(message);
      this.name = "ConflictError";
    }
  },
}));

describe("PriceListsService", () => {
  let priceListService: any;
  let PriceListItemService: any;
  let priceListEntryTypeService: any;

  const mockPriceList = {
    id: "pricelist-1",
    name: "Standard Preisliste",
    is_standard: true,
    created_at: new Date(),
    deleted_at: null,
    items: [],
    _count: { students: 5, items: 10 },
  };

  const mockPriceListItem = {
    id: "item-1",
    class_id: "class-1",
    entry_type_id: "entry-1",
    description: "Normale Fahrstunde",
    main_class_price: 50,
    additional_class_price: 45,
    upgrade_price: 40,
    status: "ACTIVE",
    price_list_id: "pricelist-1",
    tax_rate_id: "tax-1",
    print_contract: true,
    deleted_at: null,
    class: { id: "class-1", name: "B" },
    tax_rate: { rate: 0.19, description: "MwSt 19%" },
    entry_type: { id: "entry-1", name: "Fahrstunde", category: "PRACTICE" },
    price_list: { id: "pricelist-1", name: "Standard Preisliste" },
  };

  const mockEntryType = {
    id: "entry-1",
    name: "Fahrstunde",
    description: "Standard driving lesson",
    category: "PRACTICE",
    created_at: new Date(),
    deleted_at: null,
    price_list_items: [],
  };

  beforeAll(async () => {
    const module = await import("../../../../../src/services/db/fahrschule/priceLists.js");
    priceListService = module.default;
    PriceListItemService = module.PriceListItemService;
    priceListEntryTypeService = module.priceListEntryTypeService;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    // Reset $transaction to pass through functions
    mockPrisma.$transaction.mockImplementation(async (fn: any) => {
      if (typeof fn === "function") {
        return fn(mockPrisma);
      }
      return fn;
    });
  });

  describe("PriceListService", () => {
    describe("getAll", () => {
      it("should return all price lists with counts", async () => {
        mockPrisma.priceList.findMany.mockResolvedValue([mockPriceList]);

        const result = await priceListService.getAll();

        expect(result).toHaveLength(1);
        expect(result[0].id).toBe("pricelist-1");
        expect(mockPrisma.priceList.findMany).toHaveBeenCalledWith({
          where: { deleted_at: null },
          include: {
            items: true,
            _count: { select: { students: true, items: true } },
          },
          orderBy: { created_at: "asc" },
        });
      });

      it("should return empty array when no price lists", async () => {
        mockPrisma.priceList.findMany.mockResolvedValue([]);

        const result = await priceListService.getAll();

        expect(result).toEqual([]);
      });
    });

    describe("getById", () => {
      it("should return price list by id", async () => {
        mockPrisma.priceList.findUnique.mockResolvedValue(mockPriceList);

        const result = await priceListService.getById("pricelist-1");

        expect(result.id).toBe("pricelist-1");
        expect(mockPrisma.priceList.findUnique).toHaveBeenCalledWith({
          where: { id: "pricelist-1", deleted_at: null },
          include: { items: true },
        });
      });

      it("should return null when not found", async () => {
        mockPrisma.priceList.findUnique.mockResolvedValue(null);

        const result = await priceListService.getById("non-existent");

        expect(result).toBeNull();
      });
    });

    describe("create", () => {
      it("should create price list", async () => {
        mockPrisma.priceList.create.mockResolvedValue(mockPriceList);

        const result = await priceListService.create({
          name: "Standard Preisliste",
          is_standard: true,
        });

        expect(result.id).toBe("pricelist-1");
        expect(mockPrisma.priceList.create).toHaveBeenCalled();
      });

      it("should create price list with connected items", async () => {
        mockPrisma.priceList.create.mockResolvedValue(mockPriceList);

        await priceListService.create({
          name: "Standard Preisliste",
          items: ["item-1", "item-2"],
        });

        expect(mockPrisma.priceList.create).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({
              items: { connect: [{ id: "item-1" }, { id: "item-2" }] },
            }),
          })
        );
      });

      it("should create price list with connected students", async () => {
        mockPrisma.priceList.create.mockResolvedValue(mockPriceList);

        await priceListService.create({
          name: "Standard Preisliste",
          students: ["student-1", "student-2"],
        });

        expect(mockPrisma.priceList.create).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({
              students: { connect: [{ id: "student-1" }, { id: "student-2" }] },
            }),
          })
        );
      });
    });

    describe("update", () => {
      it("should update price list", async () => {
        mockPrisma.priceList.update.mockResolvedValue({
          ...mockPriceList,
          name: "Updated Preisliste",
        });

        const result = await priceListService.update({
          id: "pricelist-1",
          name: "Updated Preisliste",
        });

        expect(result.name).toBe("Updated Preisliste");
      });

      it("should update with new items", async () => {
        mockPrisma.priceList.update.mockResolvedValue(mockPriceList);

        await priceListService.update({
          id: "pricelist-1",
          items: ["item-1", "item-2"],
        });

        expect(mockPrisma.priceList.update).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({
              items: { set: [{ id: "item-1" }, { id: "item-2" }] },
            }),
          })
        );
      });
    });

    describe("deleteByIds", () => {
      it("should soft delete price lists", async () => {
        mockPrisma.priceList.updateMany.mockResolvedValue({ count: 2 });

        const result = await priceListService.deleteByIds(["pricelist-1", "pricelist-2"]);

        expect(result).toBe(true);
        expect(mockPrisma.priceList.updateMany).toHaveBeenCalledWith({
          where: { id: { in: ["pricelist-1", "pricelist-2"] } },
          data: { deleted_at: expect.any(Date) },
        });
      });
    });

    describe("exists", () => {
      it("should return true when price list exists", async () => {
        mockPrisma.priceList.findUnique.mockResolvedValue(mockPriceList);

        const result = await priceListService.exists("pricelist-1");

        expect(result).toBe(true);
      });

      it("should return false when price list does not exist", async () => {
        mockPrisma.priceList.findUnique.mockResolvedValue(null);

        const result = await priceListService.exists("non-existent");

        expect(result).toBe(false);
      });
    });
  });

  describe("PriceListItemService", () => {
    let priceListItemService: any;

    beforeAll(() => {
      priceListItemService = new PriceListItemService();
    });

    describe("getAll", () => {
      it("should return all price list items", async () => {
        mockPrisma.priceListItem.findMany.mockResolvedValue([mockPriceListItem]);

        const result = await priceListItemService.getAll();

        expect(result).toHaveLength(1);
        expect(result[0].id).toBe("item-1");
      });

      it("should only include items with active classes", async () => {
        mockPrisma.priceListItem.findMany.mockResolvedValue([]);

        await priceListItemService.getAll();

        expect(mockPrisma.priceListItem.findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              class: {
                is_active: true,
                deleted_at: null,
              },
            }),
          })
        );
      });
    });

    describe("getById", () => {
      it("should return price list item by id", async () => {
        mockPrisma.priceListItem.findUnique.mockResolvedValue(mockPriceListItem);

        const result = await priceListItemService.getById("item-1");

        expect(result.id).toBe("item-1");
      });

      it("should throw NotFoundError when not found", async () => {
        mockPrisma.priceListItem.findUnique.mockResolvedValue(null);

        await expect(priceListItemService.getById("non-existent")).rejects.toThrow(/not found/i);
      });
    });

    describe("create", () => {
      it("should create price list item", async () => {
        mockPrisma.priceList.findUnique.mockResolvedValue({
          id: "pricelist-1",
          name: "Standard",
          archived_at: null,
        });
        mockPrisma.priceListItem.findFirst.mockResolvedValue(null);
        mockPrisma.priceListItem.create.mockResolvedValue(mockPriceListItem);

        const result = await priceListItemService.create({
          class_id: "class-1",
          entry_type_id: "entry-1",
          description: "Normale Fahrstunde",
          main_class_price: 50,
          tax_rate_id: "tax-1",
          price_list_id: "pricelist-1",
          print_contract: true,
        });

        expect(result.id).toBe("item-1");
      });

      it("should throw NotFoundError when price list not found", async () => {
        mockPrisma.priceList.findUnique.mockResolvedValue(null);

        await expect(
          priceListItemService.create({
            class_id: "class-1",
            entry_type_id: "entry-1",
            description: "Test",
            main_class_price: 50,
            tax_rate_id: "tax-1",
            price_list_id: "non-existent",
            print_contract: true,
          })
        ).rejects.toThrow(/not found/i);
      });

      it("should throw BadRequestError when price list is archived", async () => {
        mockPrisma.priceList.findUnique.mockResolvedValue({
          id: "pricelist-1",
          name: "Archived",
          archived_at: new Date(),
        });

        await expect(
          priceListItemService.create({
            class_id: "class-1",
            entry_type_id: "entry-1",
            description: "Test",
            main_class_price: 50,
            tax_rate_id: "tax-1",
            price_list_id: "pricelist-1",
            print_contract: true,
          })
        ).rejects.toThrow(/archiviert/i);
      });

      it("should throw ConflictError when duplicate exists", async () => {
        mockPrisma.priceList.findUnique.mockResolvedValue({
          id: "pricelist-1",
          name: "Standard",
          archived_at: null,
        });
        mockPrisma.priceListItem.findFirst.mockResolvedValue(mockPriceListItem);
        mockPrisma.priceListEntryType.findUnique.mockResolvedValue({
          id: "entry-1",
          name: "Fahrstunde",
        });
        mockPrisma.class.findUnique.mockResolvedValue({ id: "class-1", name: "B" });

        await expect(
          priceListItemService.create({
            class_id: "class-1",
            entry_type_id: "entry-1",
            description: "Test",
            main_class_price: 50,
            tax_rate_id: "tax-1",
            price_list_id: "pricelist-1",
            print_contract: true,
          })
        ).rejects.toThrow(/bereits.*erstellt/i);
      });
    });

    describe("update", () => {
      it("should update price list item", async () => {
        mockPrisma.priceListItem.findUnique.mockResolvedValue(mockPriceListItem);
        mockPrisma.priceListItem.findFirst.mockResolvedValue(null);
        mockPrisma.priceListItem.update.mockResolvedValue({
          ...mockPriceListItem,
          main_class_price: 60,
        });

        const result = await priceListItemService.update({
          id: "item-1",
          main_class_price: 60,
        });

        expect(result.main_class_price).toBe(60);
      });

      it("should throw BadRequestError when id not provided", async () => {
        await expect(
          priceListItemService.update({
            main_class_price: 60,
          })
        ).rejects.toThrow(/ID.*required/i);
      });

      it("should throw NotFoundError when item not found", async () => {
        mockPrisma.priceListItem.findUnique.mockResolvedValue(null);

        await expect(
          priceListItemService.update({
            id: "non-existent",
            main_class_price: 60,
          })
        ).rejects.toThrow(/not found/i);
      });

      it("should throw ConflictError when update creates duplicate", async () => {
        mockPrisma.priceListItem.findUnique.mockResolvedValue(mockPriceListItem);
        mockPrisma.priceListItem.findFirst.mockResolvedValue({
          ...mockPriceListItem,
          id: "item-2",
        });

        await expect(
          priceListItemService.update({
            id: "item-1",
            entry_type_id: "entry-2",
          })
        ).rejects.toThrow(/bereits.*erstellt/i);
      });
    });

    describe("deleteByIds", () => {
      it("should delete price list items", async () => {
        mockPrisma.priceListItem.deleteMany.mockResolvedValue({ count: 2 });

        const result = await priceListItemService.deleteByIds(["item-1", "item-2"]);

        expect(result).toBe(true);
        expect(mockPrisma.priceListItem.deleteMany).toHaveBeenCalledWith({
          where: { id: { in: ["item-1", "item-2"] } },
        });
      });
    });

    describe("exists", () => {
      it("should return true when item exists", async () => {
        mockPrisma.priceListItem.findUnique.mockResolvedValue(mockPriceListItem);

        const result = await priceListItemService.exists("item-1");

        expect(result).toBe(true);
      });

      it("should return false when item does not exist", async () => {
        mockPrisma.priceListItem.findUnique.mockResolvedValue(null);

        const result = await priceListItemService.exists("non-existent");

        expect(result).toBe(false);
      });
    });
  });

  describe("PriceListEntryTypeService", () => {
    describe("getAll", () => {
      it("should return all entry types", async () => {
        mockPrisma.priceListEntryType.findMany.mockResolvedValue([mockEntryType]);

        const result = await priceListEntryTypeService.getAll();

        expect(result).toHaveLength(1);
        expect(result[0].id).toBe("entry-1");
      });

      it("should filter by id", async () => {
        mockPrisma.priceListEntryType.findMany.mockResolvedValue([mockEntryType]);

        await priceListEntryTypeService.getAll({ id: "entry-1" });

        expect(mockPrisma.priceListEntryType.findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              id: "entry-1",
            }),
          })
        );
      });

      it("should filter by category", async () => {
        mockPrisma.priceListEntryType.findMany.mockResolvedValue([mockEntryType]);

        await priceListEntryTypeService.getAll({ category: "PRACTICE" });

        expect(mockPrisma.priceListEntryType.findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              category: "PRACTICE",
            }),
          })
        );
      });

      it("should filter by multiple categories", async () => {
        mockPrisma.priceListEntryType.findMany.mockResolvedValue([mockEntryType]);

        await priceListEntryTypeService.getAll({ categories: ["PRACTICE", "SPECIAL_TRIP"] });

        expect(mockPrisma.priceListEntryType.findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              category: { in: ["PRACTICE", "SPECIAL_TRIP"] },
            }),
          })
        );
      });

      it("should filter by name", async () => {
        mockPrisma.priceListEntryType.findMany.mockResolvedValue([mockEntryType]);

        await priceListEntryTypeService.getAll({ name: "Fahrstunde" });

        expect(mockPrisma.priceListEntryType.findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              name: { contains: "Fahrstunde", mode: "insensitive" },
            }),
          })
        );
      });

      it("should search by name or description", async () => {
        mockPrisma.priceListEntryType.findMany.mockResolvedValue([mockEntryType]);

        await priceListEntryTypeService.getAll({ search: "driving" });

        expect(mockPrisma.priceListEntryType.findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              OR: [
                { name: { contains: "driving", mode: "insensitive" } },
                { description: { contains: "driving", mode: "insensitive" } },
              ],
            }),
          })
        );
      });

      it("should include items when requested", async () => {
        mockPrisma.priceListEntryType.findMany.mockResolvedValue([
          { ...mockEntryType, price_list_items: [mockPriceListItem] },
        ]);

        await priceListEntryTypeService.getAll({ includeItems: true });

        expect(mockPrisma.priceListEntryType.findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            include: expect.objectContaining({
              price_list_items: expect.any(Object),
            }),
          })
        );
      });
    });

    describe("getById", () => {
      it("should return entry type by id", async () => {
        mockPrisma.priceListEntryType.findUnique.mockResolvedValue(mockEntryType);

        const result = await priceListEntryTypeService.getById("entry-1");

        expect(result.id).toBe("entry-1");
      });

      it("should return null when not found", async () => {
        mockPrisma.priceListEntryType.findUnique.mockResolvedValue(null);

        const result = await priceListEntryTypeService.getById("non-existent");

        expect(result).toBeNull();
      });
    });

    describe("create", () => {
      it("should create entry type", async () => {
        mockPrisma.priceListEntryType.create.mockResolvedValue(mockEntryType);

        const result = await priceListEntryTypeService.create({
          name: "Fahrstunde",
          description: "Standard driving lesson",
          category: "PRACTICE",
        });

        expect(result.id).toBe("entry-1");
      });

      it("should use OTHER as default category", async () => {
        mockPrisma.priceListEntryType.create.mockResolvedValue({
          ...mockEntryType,
          category: "OTHER",
        });

        await priceListEntryTypeService.create({
          name: "Custom Entry",
        });

        expect(mockPrisma.priceListEntryType.create).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({
              category: "OTHER",
            }),
          })
        );
      });
    });

    describe("update", () => {
      it("should update entry type", async () => {
        mockPrisma.priceListEntryType.update.mockResolvedValue({
          ...mockEntryType,
          name: "Updated Name",
        });

        const result = await priceListEntryTypeService.update("entry-1", {
          name: "Updated Name",
        });

        expect(result.name).toBe("Updated Name");
      });

      it("should update category", async () => {
        mockPrisma.priceListEntryType.update.mockResolvedValue({
          ...mockEntryType,
          category: "SPECIAL_TRIP",
        });

        await priceListEntryTypeService.update("entry-1", {
          category: "SPECIAL_TRIP",
        });

        expect(mockPrisma.priceListEntryType.update).toHaveBeenCalledWith({
          where: { id: "entry-1" },
          data: expect.objectContaining({
            category: "SPECIAL_TRIP",
          }),
        });
      });

      it("should update archived_at", async () => {
        const archivedAt = new Date();
        mockPrisma.priceListEntryType.update.mockResolvedValue({
          ...mockEntryType,
          archived_at: archivedAt,
        });

        await priceListEntryTypeService.update("entry-1", {
          archived_at: archivedAt,
        });

        expect(mockPrisma.priceListEntryType.update).toHaveBeenCalledWith({
          where: { id: "entry-1" },
          data: expect.objectContaining({
            archived_at: archivedAt,
          }),
        });
      });
    });

    describe("delete", () => {
      it("should soft delete entry type", async () => {
        mockPrisma.priceListEntryType.update.mockResolvedValue({
          ...mockEntryType,
          deleted_at: expect.any(Date),
        });

        const result = await priceListEntryTypeService.delete("entry-1");

        expect(result).toBe(true);
        expect(mockPrisma.priceListEntryType.update).toHaveBeenCalledWith({
          where: { id: "entry-1" },
          data: { deleted_at: expect.any(Date) },
        });
      });
    });

    describe("exists", () => {
      it("should return true when entry type exists", async () => {
        mockPrisma.priceListEntryType.findUnique.mockResolvedValue(mockEntryType);

        const result = await priceListEntryTypeService.exists("entry-1");

        expect(result).toBe(true);
      });

      it("should return false when entry type does not exist", async () => {
        mockPrisma.priceListEntryType.findUnique.mockResolvedValue(null);

        const result = await priceListEntryTypeService.exists("non-existent");

        expect(result).toBe(false);
      });
    });
  });
});
