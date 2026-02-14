import { jest, describe, it, expect, beforeAll, beforeEach, afterAll } from "@jest/globals";
import type { Request, Response, NextFunction } from "express";

// Silence console.warn and console.error during tests
const originalWarn = console.warn;
const originalError = console.error;
beforeAll(() => {
  console.warn = jest.fn();
  console.error = jest.fn();
});
afterAll(() => {
  console.warn = originalWarn;
  console.error = originalError;
});

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock Prisma client
const mockTransaction = jest.fn();
const mockPriceListUpdateMany = jest.fn();
const mockPriceListCreate = jest.fn();
const mockPriceListUpdate = jest.fn();
const mockPriceListFindUnique = jest.fn();
const mockPriceListItemUpdateMany = jest.fn();

jest.unstable_mockModule("@prisma/client", () => ({
  __esModule: true,
  PrismaClient: jest.fn().mockImplementation(() => ({
    $transaction: mockTransaction,
    priceList: {
      updateMany: mockPriceListUpdateMany,
      create: mockPriceListCreate,
      update: mockPriceListUpdate,
      findUnique: mockPriceListFindUnique,
    },
    priceListItem: {
      updateMany: mockPriceListItemUpdateMany,
    },
  })),
  PriceListItemStatus: {
    ACTIVE: "ACTIVE",
    ARCHIVED: "ARCHIVED",
  },
}));

// Mock price list service
const mockPriceListServiceGetAll = jest.fn();
const mockPriceListServiceExists = jest.fn();
const mockPriceListServiceGetById = jest.fn();
const mockPriceListServiceDeleteByIds = jest.fn();

const mockPriceListItemServiceGetAll = jest.fn();
const mockPriceListItemServiceExists = jest.fn();
const mockPriceListItemServiceGetById = jest.fn();
const mockPriceListItemServiceCreate = jest.fn();
const mockPriceListItemServiceUpdate = jest.fn();
const mockPriceListItemServiceDeleteByIds = jest.fn();

const mockEntryTypeServiceGetAll = jest.fn();
const mockEntryTypeServiceExists = jest.fn();
const mockEntryTypeServiceCreate = jest.fn();
const mockEntryTypeServiceUpdate = jest.fn();
const mockEntryTypeServiceDelete = jest.fn();

jest.unstable_mockModule("../../../../src/services/db/fahrschule/priceLists.js", () => ({
  __esModule: true,
  default: {
    getAll: mockPriceListServiceGetAll,
    exists: mockPriceListServiceExists,
    getById: mockPriceListServiceGetById,
    deleteByIds: mockPriceListServiceDeleteByIds,
  },
  PriceListItemService: jest.fn().mockImplementation(() => ({
    getAll: mockPriceListItemServiceGetAll,
    exists: mockPriceListItemServiceExists,
    getById: mockPriceListItemServiceGetById,
    create: mockPriceListItemServiceCreate,
    update: mockPriceListItemServiceUpdate,
    deleteByIds: mockPriceListItemServiceDeleteByIds,
  })),
  priceListEntryTypeService: {
    getAll: mockEntryTypeServiceGetAll,
    exists: mockEntryTypeServiceExists,
    create: mockEntryTypeServiceCreate,
    update: mockEntryTypeServiceUpdate,
    delete: mockEntryTypeServiceDelete,
  },
}));

// Mock AppError
jest.unstable_mockModule("../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  NotFoundError: class NotFoundError extends Error {
    constructor(message: string) {
      super(message);
      this.name = "NotFoundError";
    }
  },
}));

// Mock response translation helper
jest.unstable_mockModule("../../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn().mockReturnValue("de"),
  createResponseMessages: jest.fn().mockReturnValue({
    general: {
      recordDeleted: () => "Datensatz gelöscht",
      recordsDeleted: () => "Datensätze gelöscht",
      entryTypeDeleted: () => "Eintragstyp gelöscht",
    },
  }),
}));

// Helper to create mock request/response
function createMockReqRes(
  overrides: {
    params?: Record<string, string>;
    query?: Record<string, any>;
    body?: Record<string, any>;
  } = {}
) {
  const req = {
    params: overrides.params || {},
    query: overrides.query || {},
    body: overrides.body || {},
    ip: "127.0.0.1",
    get: jest.fn().mockReturnValue("test-user-agent"),
    headers: { "accept-language": "de" },
  } as unknown as Request;

  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
    send: jest.fn().mockReturnThis(),
  } as unknown as Response;

  const next = jest.fn() as NextFunction;

  return { req, res, next };
}

// ============================================================================
// Price List Controller Tests
// ============================================================================

describe("Price List Controller", () => {
  let controller: any;

  const mockPriceList = {
    id: "1",
    name: "Standard Preisliste",
    is_standard: true,
    archived_at: null,
    deleted_at: null,
    created_at: new Date("2025-01-15T10:00:00Z"),
    updated_at: new Date("2025-01-15T10:00:00Z"),
  };

  const mockPriceList2 = {
    id: "2",
    name: "Sonderpreisliste",
    is_standard: false,
    archived_at: null,
    deleted_at: null,
    created_at: new Date("2025-01-15T11:00:00Z"),
    updated_at: new Date("2025-01-15T11:00:00Z"),
  };

  const mockPriceListItem = {
    id: "1",
    class_id: "class-1",
    entry_type_id: "entry-1",
    description: "Fahrstunde",
    main_class_price: 50.0,
    additional_class_price: 40.0,
    upgrade_price: null,
    tax_rate_id: "tax-1",
    status: "ACTIVE",
    price_list_id: "1",
    print_contract: true,
  };

  const mockEntryType = {
    id: "1",
    name: "Fahrstunde",
    description: "Normale Fahrstunde",
    category: "PRACTICAL",
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    controller = await import("../../../../src/controllers/fahrschule/priceListController.js");
  });

  // ==========================================================================
  // Price List CRUD Tests
  // ==========================================================================

  describe("getPriceLists", () => {
    it("should return all price lists with 200 status", async () => {
      const { req, res, next } = createMockReqRes();
      const mockPriceLists = [mockPriceList, mockPriceList2];

      mockPriceListServiceGetAll.mockResolvedValue(mockPriceLists);

      await controller.getPriceLists(req, res, next);

      expect(mockPriceListServiceGetAll).toHaveBeenCalledTimes(1);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockPriceLists);
      expect(next).not.toHaveBeenCalled();
    });

    it("should return empty array when no price lists exist", async () => {
      const { req, res, next } = createMockReqRes();

      mockPriceListServiceGetAll.mockResolvedValue([]);

      await controller.getPriceLists(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith([]);
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes();
      const error = new Error("Database error");

      mockPriceListServiceGetAll.mockRejectedValue(error);

      await controller.getPriceLists(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  describe("getPriceList", () => {
    it("should return single price list with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "1" },
      });

      mockPriceListServiceExists.mockResolvedValue(true);
      mockPriceListServiceGetById.mockResolvedValue(mockPriceList);

      await controller.getPriceList(req, res, next);

      expect(mockPriceListServiceExists).toHaveBeenCalledWith("1");
      expect(mockPriceListServiceGetById).toHaveBeenCalledWith("1");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockPriceList);
    });

    it("should call next with NotFoundError when price list not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "999" },
      });

      mockPriceListServiceExists.mockResolvedValue(false);

      await controller.getPriceList(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.message).toBe("Price list not found");
    });
  });

  describe("registerPriceList", () => {
    it("should create price list and return 201", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          name: "New Price List",
          is_standard: false,
        },
      });

      mockTransaction.mockImplementation(async (callback: any) => {
        const mockTx = {
          priceList: {
            updateMany: mockPriceListUpdateMany,
            create: mockPriceListCreate.mockResolvedValue(mockPriceList2),
          },
        };
        return callback(mockTx);
      });

      await controller.registerPriceList(req, res, next);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(mockPriceList2);
    });

    it("should unset other standard price lists when creating a standard one", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          name: "New Standard Price List",
          is_standard: true,
        },
      });

      mockTransaction.mockImplementation(async (callback: any) => {
        const mockTx = {
          priceList: {
            updateMany: mockPriceListUpdateMany,
            create: mockPriceListCreate.mockResolvedValue({ ...mockPriceList, name: "New Standard Price List" }),
          },
        };
        return callback(mockTx);
      });

      await controller.registerPriceList(req, res, next);

      expect(mockPriceListUpdateMany).toHaveBeenCalledWith({
        where: { is_standard: true },
        data: { is_standard: false },
      });
      expect(res.status).toHaveBeenCalledWith(201);
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        body: { name: "New Price List" },
      });
      const error = new Error("Database error");

      mockTransaction.mockRejectedValue(error);

      await controller.registerPriceList(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  describe("updatePriceList", () => {
    it("should update price list and return 200", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "1" },
        body: { name: "Updated Price List" },
      });

      mockPriceListServiceExists.mockResolvedValue(true);
      mockTransaction.mockImplementation(async (callback: any) => {
        const mockTx = {
          priceList: {
            updateMany: mockPriceListUpdateMany,
            findUnique: mockPriceListFindUnique.mockResolvedValue(mockPriceList),
            update: mockPriceListUpdate.mockResolvedValue({ ...mockPriceList, name: "Updated Price List" }),
          },
          priceListItem: {
            updateMany: mockPriceListItemUpdateMany,
          },
        };
        return callback(mockTx);
      });

      await controller.updatePriceList(req, res, next);

      expect(mockPriceListServiceExists).toHaveBeenCalledWith("1");
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it("should call next with NotFoundError when price list not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "999" },
        body: { name: "Updated" },
      });

      mockPriceListServiceExists.mockResolvedValue(false);

      await controller.updatePriceList(req, res, next);

      expect(next).toHaveBeenCalled();
      const error = (next as jest.Mock).mock.calls[0][0];
      expect(error.message).toContain("not found");
    });
  });

  describe("deletePriceList", () => {
    it("should delete price lists and return success message", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: ["1", "2"] },
      });

      mockPriceListServiceExists.mockResolvedValue(true);
      mockPriceListServiceDeleteByIds.mockResolvedValue({ count: 2 });

      await controller.deletePriceList(req, res, next);

      expect(mockPriceListServiceDeleteByIds).toHaveBeenCalledWith(["1", "2"]);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        deleted: { count: 2 },
        message: "Datensätze gelöscht",
      });
    });

    it("should return singular message for single deletion", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: ["1"] },
      });

      mockPriceListServiceExists.mockResolvedValue(true);
      mockPriceListServiceDeleteByIds.mockResolvedValue({ count: 1 });

      await controller.deletePriceList(req, res, next);

      expect(res.json).toHaveBeenCalledWith({
        deleted: { count: 1 },
        message: "Datensatz gelöscht",
      });
    });

    it("should call next with error for invalid IDs array", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: [] },
      });

      await controller.deletePriceList(req, res, next);

      expect(next).toHaveBeenCalled();
    });

    it("should call next with error for non-numeric IDs", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: ["abc", "def"] },
      });

      await controller.deletePriceList(req, res, next);

      expect(next).toHaveBeenCalled();
    });
  });

  // ==========================================================================
  // Price List Item CRUD Tests
  // ==========================================================================

  describe("getPriceListItems", () => {
    it("should return all price list items with 200 status", async () => {
      const { req, res, next } = createMockReqRes();

      mockPriceListItemServiceGetAll.mockResolvedValue([mockPriceListItem]);

      await controller.getPriceListItems(req, res, next);

      expect(mockPriceListItemServiceGetAll).toHaveBeenCalledTimes(1);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith([mockPriceListItem]);
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes();
      const error = new Error("Database error");

      mockPriceListItemServiceGetAll.mockRejectedValue(error);

      await controller.getPriceListItems(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  describe("getPriceListItem", () => {
    it("should return single price list item with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "1" },
      });

      mockPriceListItemServiceExists.mockResolvedValue(true);
      mockPriceListItemServiceGetById.mockResolvedValue(mockPriceListItem);

      await controller.getPriceListItem(req, res, next);

      expect(mockPriceListItemServiceExists).toHaveBeenCalledWith("1");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockPriceListItem);
    });

    it("should call next with NotFoundError when item not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "999" },
      });

      mockPriceListItemServiceExists.mockResolvedValue(false);

      await controller.getPriceListItem(req, res, next);

      expect(next).toHaveBeenCalled();
    });
  });

  describe("registerPriceListItem", () => {
    it("should create price list item and return 201", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          class_id: "class-1",
          entry_type_id: "entry-1",
          description: "Fahrstunde",
          main_class_price: 50.0,
          tax_rate_id: "tax-1",
          price_list_id: "1",
          print_contract: true,
        },
      });

      mockPriceListItemServiceCreate.mockResolvedValue(mockPriceListItem);

      await controller.registerPriceListItem(req, res, next);

      expect(mockPriceListItemServiceCreate).toHaveBeenCalledWith(req.body);
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(mockPriceListItem);
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        body: { class_id: "class-1" },
      });
      const error = new Error("Validation error");

      mockPriceListItemServiceCreate.mockRejectedValue(error);

      await controller.registerPriceListItem(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  describe("updatePriceListItem", () => {
    it("should update price list item and return 200", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "1" },
        body: { main_class_price: 55.0 },
      });
      const updatedItem = { ...mockPriceListItem, main_class_price: 55.0 };

      mockPriceListItemServiceExists.mockResolvedValue(true);
      mockPriceListItemServiceUpdate.mockResolvedValue(updatedItem);

      await controller.updatePriceListItem(req, res, next);

      expect(mockPriceListItemServiceUpdate).toHaveBeenCalledWith({
        main_class_price: 55.0,
        id: "1",
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(updatedItem);
    });

    it("should call next with NotFoundError when item not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "999" },
        body: { main_class_price: 55.0 },
      });

      mockPriceListItemServiceExists.mockResolvedValue(false);

      await controller.updatePriceListItem(req, res, next);

      expect(next).toHaveBeenCalled();
    });
  });

  describe("deletePriceListItems", () => {
    it("should delete price list items and return success", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: ["1", "2"] },
      });

      mockPriceListItemServiceExists.mockResolvedValue(true);
      mockPriceListItemServiceDeleteByIds.mockResolvedValue(undefined);

      await controller.deletePriceListItems(req, res, next);

      expect(mockPriceListItemServiceDeleteByIds).toHaveBeenCalledWith(["1", "2"]);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        deleted: 2,
        message: "Datensätze gelöscht",
      });
    });

    it("should call next with error for invalid IDs", async () => {
      const { req, res, next } = createMockReqRes({
        body: { ids: [] },
      });

      await controller.deletePriceListItems(req, res, next);

      expect(next).toHaveBeenCalled();
    });
  });

  // ==========================================================================
  // Price List Entry Type Tests
  // ==========================================================================

  describe("getPriceListEntryTypes", () => {
    it("should return all entry types with 200 status", async () => {
      const { req, res, next } = createMockReqRes();

      mockEntryTypeServiceGetAll.mockResolvedValue([mockEntryType]);

      await controller.getPriceListEntryTypes(req, res, next);

      expect(mockEntryTypeServiceGetAll).toHaveBeenCalledWith({});
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith([mockEntryType]);
    });

    it("should pass filters to service", async () => {
      const { req, res, next } = createMockReqRes({
        query: {
          category: "PRACTICAL",
          name: "Fahrstunde",
          search: "fahr",
          includeItems: "true",
        },
      });

      mockEntryTypeServiceGetAll.mockResolvedValue([mockEntryType]);

      await controller.getPriceListEntryTypes(req, res, next);

      expect(mockEntryTypeServiceGetAll).toHaveBeenCalledWith({
        category: "PRACTICAL",
        name: "Fahrstunde",
        search: "fahr",
        includeItems: true,
      });
    });

    it("should handle categories as array", async () => {
      const { req, res, next } = createMockReqRes({
        query: {
          categories: ["PRACTICAL", "THEORY"],
        },
      });

      mockEntryTypeServiceGetAll.mockResolvedValue([mockEntryType]);

      await controller.getPriceListEntryTypes(req, res, next);

      expect(mockEntryTypeServiceGetAll).toHaveBeenCalledWith({
        categories: ["PRACTICAL", "THEORY"],
      });
    });

    it("should handle categories as comma-separated string", async () => {
      const { req, res, next } = createMockReqRes({
        query: {
          categories: "PRACTICAL,THEORY",
        },
      });

      mockEntryTypeServiceGetAll.mockResolvedValue([mockEntryType]);

      await controller.getPriceListEntryTypes(req, res, next);

      expect(mockEntryTypeServiceGetAll).toHaveBeenCalledWith({
        categories: ["PRACTICAL", "THEORY"],
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes();
      const error = new Error("Database error");

      mockEntryTypeServiceGetAll.mockRejectedValue(error);

      await controller.getPriceListEntryTypes(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  describe("registerPriceListEntryType", () => {
    it("should create entry type and return 201", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          name: "Fahrstunde",
          description: "Normale Fahrstunde",
          category: "PRACTICAL",
        },
      });

      mockEntryTypeServiceCreate.mockResolvedValue(mockEntryType);

      await controller.registerPriceListEntryType(req, res, next);

      expect(mockEntryTypeServiceCreate).toHaveBeenCalledWith({
        name: "Fahrstunde",
        description: "Normale Fahrstunde",
        category: "PRACTICAL",
      });
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(mockEntryType);
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        body: { name: "Test" },
      });
      const error = new Error("Validation error");

      mockEntryTypeServiceCreate.mockRejectedValue(error);

      await controller.registerPriceListEntryType(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  describe("updatePriceListEntryType", () => {
    it("should update entry type and return 200", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "1" },
        body: { name: "Updated Entry Type" },
      });
      const updatedType = { ...mockEntryType, name: "Updated Entry Type" };

      mockEntryTypeServiceExists.mockResolvedValue(true);
      mockEntryTypeServiceUpdate.mockResolvedValue(updatedType);

      await controller.updatePriceListEntryType(req, res, next);

      expect(mockEntryTypeServiceUpdate).toHaveBeenCalledWith("1", { name: "Updated Entry Type" });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(updatedType);
    });

    it("should call next with NotFoundError when entry type not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "999" },
        body: { name: "Updated" },
      });

      mockEntryTypeServiceExists.mockResolvedValue(false);

      await controller.updatePriceListEntryType(req, res, next);

      expect(next).toHaveBeenCalled();
    });
  });

  describe("deletePriceListEntryType", () => {
    it("should delete entry type and return success message", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "1" },
      });

      mockEntryTypeServiceExists.mockResolvedValue(true);
      mockEntryTypeServiceDelete.mockResolvedValue(undefined);

      await controller.deletePriceListEntryType(req, res, next);

      expect(mockEntryTypeServiceDelete).toHaveBeenCalledWith("1");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        message: "Eintragstyp gelöscht",
      });
    });

    it("should call next with NotFoundError when entry type not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "999" },
      });

      mockEntryTypeServiceExists.mockResolvedValue(false);

      await controller.deletePriceListEntryType(req, res, next);

      expect(next).toHaveBeenCalled();
    });
  });
});
