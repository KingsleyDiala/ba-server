/**
 * Price List Routes Integration Tests
 *
 * Tests the price list API endpoints for:
 * - CRUD operations on price lists
 * - CRUD operations on price list items
 * - CRUD operations on price list entry types
 * - Permission-based access control
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import request from "supertest";
import express from "express";

// Mock express-rate-limit
jest.unstable_mockModule("express-rate-limit", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn((fn: any) => fn),
}));

// Mock audit log middleware
jest.unstable_mockModule("../../../../src/middleware/auditLogMiddleware.js", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock validateExactFields
jest.unstable_mockModule(
  "../../../../src/middleware/validators/fahrschule/validateExactFields.js",
  () => ({
    __esModule: true,
    default: jest.fn(() => (req: any, res: any, next: any) => next()),
  })
);

// Mock price list controller
const mockGetPriceLists = jest.fn();
const mockGetPriceList = jest.fn();
const mockCreatePriceList = jest.fn();
const mockUpdatePriceList = jest.fn();
const mockDeletePriceList = jest.fn();
const mockGetPriceListItems = jest.fn();
const mockGetPriceListItem = jest.fn();
const mockRegisterPriceListItem = jest.fn();
const mockUpdatePriceListItem = jest.fn();
const mockDeletePriceListItems = jest.fn();
const mockGetPriceListEntryTypes = jest.fn();
const mockRegisterPriceListEntryType = jest.fn();
const mockUpdatePriceListEntryType = jest.fn();
const mockDeletePriceListEntryType = jest.fn();

jest.unstable_mockModule("../../../../src/controllers/fahrschule/priceListController.js", () => ({
  __esModule: true,
  getPriceLists: mockGetPriceLists,
  getPriceList: mockGetPriceList,
  registerPriceList: mockCreatePriceList,
  updatePriceList: mockUpdatePriceList,
  deletePriceList: mockDeletePriceList,
  getPriceListItems: mockGetPriceListItems,
  getPriceListItem: mockGetPriceListItem,
  registerPriceListItem: mockRegisterPriceListItem,
  updatePriceListItem: mockUpdatePriceListItem,
  deletePriceListItems: mockDeletePriceListItems,
  getPriceListEntryTypes: mockGetPriceListEntryTypes,
  registerPriceListEntryType: mockRegisterPriceListEntryType,
  updatePriceListEntryType: mockUpdatePriceListEntryType,
  deletePriceListEntryType: mockDeletePriceListEntryType,
}));

// Mock validators
jest.unstable_mockModule(
  "../../../../src/middleware/validators/fahrschule/priceListMiddleware.js",
  () => ({
    __esModule: true,
    createPriceListValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    updatePriceListValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    createPriceListItemValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    updatePriceListItemValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
  })
);

// Track middleware calls
let authenticatedAccount: any = null;
let hasRequiredPermission = true;

// Mock authentication middleware
jest.unstable_mockModule("../../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: jest.fn((req: any, res: any, next: any) => {
    if (!authenticatedAccount) {
      return res.status(401).json({ success: false, message: "Authentication required" });
    }
    req.account = authenticatedAccount;
    next();
  }),
  requirePermissions: jest.fn(
    (...requiredPermissions: string[]) =>
      (req: any, res: any, next: any) => {
        if (!hasRequiredPermission) {
          return res.status(403).json({
            success: false,
            message: "Insufficient permissions",
            required: requiredPermissions,
          });
        }
        next();
      }
  ),
}));

// Import after mocks
let priceListRouter: any;
let priceListItemsRouter: any;
let priceListEntryTypesRouter: any;

describe("Price List Routes Integration Tests", () => {
  let app: express.Application;

  const mockPriceList = {
    id: "pl-1",
    name: "Standard Preisliste",
    is_standard: true,
    created_at: new Date().toISOString(),
  };

  const mockPriceListItem = {
    id: "pli-1",
    price_list_id: "pl-1",
    class_id: "class-1",
    entry_type_id: "et-1",
    description: "Fahrstunde B",
    main_class_price: 50,
    tax_rate_id: "tax-1",
  };

  const mockEntryType = {
    id: "et-1",
    name: "Fahrstunde",
    description: "Standard Fahrstunde",
    category: "LESSON",
  };

  beforeAll(async () => {
    const module = await import("../../../../src/routes/fahrschule/priceListRoutes.js");
    priceListRouter = module.default;
    priceListItemsRouter = module.priceListItemsRoutes;
    priceListEntryTypesRouter = module.priceListEntryProductsRoutes;
  });

  beforeEach(() => {
    jest.clearAllMocks();

    // Reset authentication state
    authenticatedAccount = {
      id: "admin-account-id",
      entity_type: "ADMIN",
      entity_id: "test-admin-id",
      fahrschule_id: "test-fahrschule-id",
      permissions: ["READ_INVOICES", "CREATE_INVOICES", "UPDATE_INVOICES", "DELETE_INVOICES"],
    };
    hasRequiredPermission = true;

    // Set up express app
    app = express();
    app.use(express.json());
    app.use("/api/v1/fahrschule/price-lists", priceListRouter);
    app.use("/api/v1/fahrschule/price-list-items", priceListItemsRouter);
    app.use("/api/v1/fahrschule/price-list-entry-types", priceListEntryTypesRouter);

    // Set up default mock implementations
    setupDefaultMocks();
  });

  function setupDefaultMocks() {
    mockGetPriceLists.mockImplementation((req: any, res: any) =>
      res.status(200).json([mockPriceList])
    );
    mockGetPriceList.mockImplementation((req: any, res: any) =>
      res.status(200).json(mockPriceList)
    );
    mockCreatePriceList.mockImplementation((req: any, res: any) =>
      res.status(201).json(mockPriceList)
    );
    mockUpdatePriceList.mockImplementation((req: any, res: any) =>
      res.status(200).json({ ...mockPriceList, ...req.body })
    );
    mockDeletePriceList.mockImplementation((req: any, res: any) =>
      res.status(200).json({ deleted: { count: 1 }, message: "Deleted" })
    );
    mockGetPriceListItems.mockImplementation((req: any, res: any) =>
      res.status(200).json([mockPriceListItem])
    );
    mockGetPriceListItem.mockImplementation((req: any, res: any) =>
      res.status(200).json(mockPriceListItem)
    );
    mockRegisterPriceListItem.mockImplementation((req: any, res: any) =>
      res.status(201).json(mockPriceListItem)
    );
    mockUpdatePriceListItem.mockImplementation((req: any, res: any) =>
      res.status(200).json({ ...mockPriceListItem, ...req.body })
    );
    mockDeletePriceListItems.mockImplementation((req: any, res: any) =>
      res.status(200).json({ deleted: 1, message: "Deleted" })
    );
    mockGetPriceListEntryTypes.mockImplementation((req: any, res: any) =>
      res.status(200).json([mockEntryType])
    );
    mockRegisterPriceListEntryType.mockImplementation((req: any, res: any) =>
      res.status(201).json(mockEntryType)
    );
    mockUpdatePriceListEntryType.mockImplementation((req: any, res: any) =>
      res.status(200).json({ ...mockEntryType, ...req.body })
    );
    mockDeletePriceListEntryType.mockImplementation((req: any, res: any) =>
      res.status(200).json({ message: "Entry type deleted" })
    );
  }

  // ==========================================================================
  // PRICE LIST ROUTES
  // ==========================================================================

  describe("Price List Routes", () => {
    describe("GET /price-lists", () => {
      it("should return all price lists with 200 status", async () => {
        const response = await request(app).get("/api/v1/fahrschule/price-lists").expect(200);

        expect(Array.isArray(response.body)).toBe(true);
        expect(mockGetPriceLists).toHaveBeenCalledTimes(1);
      });

      it("should return 401 when not authenticated", async () => {
        authenticatedAccount = null;
        await request(app).get("/api/v1/fahrschule/price-lists").expect(401);
      });

      it("should return 403 when missing permission", async () => {
        hasRequiredPermission = false;
        await request(app).get("/api/v1/fahrschule/price-lists").expect(403);
      });
    });

    describe("GET /price-lists/:id", () => {
      it("should return single price list with 200 status", async () => {
        const response = await request(app).get("/api/v1/fahrschule/price-lists/pl-1").expect(200);

        expect(response.body.id).toBe("pl-1");
        expect(mockGetPriceList).toHaveBeenCalledTimes(1);
      });

      it("should return 404 when price list not found", async () => {
        mockGetPriceList.mockImplementation((req: any, res: any) =>
          res.status(404).json({ success: false, message: "Price list not found" })
        );

        await request(app).get("/api/v1/fahrschule/price-lists/non-existent").expect(404);
      });
    });

    describe("POST /price-lists", () => {
      const validPayload = {
        name: "New Price List",
        is_standard: false,
      };

      it("should create price list with 201 status", async () => {
        const response = await request(app)
          .post("/api/v1/fahrschule/price-lists")
          .send(validPayload)
          .expect(201);

        expect(mockCreatePriceList).toHaveBeenCalledTimes(1);
      });

      it("should return 401 when not authenticated", async () => {
        authenticatedAccount = null;
        await request(app).post("/api/v1/fahrschule/price-lists").send(validPayload).expect(401);
      });
    });

    describe("PATCH /price-lists/:id", () => {
      it("should update price list with 200 status", async () => {
        await request(app)
          .patch("/api/v1/fahrschule/price-lists/pl-1")
          .send({ name: "Updated Name" })
          .expect(200);

        expect(mockUpdatePriceList).toHaveBeenCalledTimes(1);
      });
    });

    describe("DELETE /price-lists", () => {
      it("should delete price lists with 200 status", async () => {
        await request(app)
          .delete("/api/v1/fahrschule/price-lists")
          .send({ ids: ["pl-1"] })
          .expect(200);

        expect(mockDeletePriceList).toHaveBeenCalledTimes(1);
      });
    });
  });

  // ==========================================================================
  // PRICE LIST ITEM ROUTES
  // ==========================================================================

  describe("Price List Item Routes", () => {
    describe("GET /price-list-items", () => {
      it("should return all price list items with 200 status", async () => {
        const response = await request(app)
          .get("/api/v1/fahrschule/price-list-items")
          .expect(200);

        expect(Array.isArray(response.body)).toBe(true);
        expect(mockGetPriceListItems).toHaveBeenCalledTimes(1);
      });

      it("should return 401 when not authenticated", async () => {
        authenticatedAccount = null;
        await request(app).get("/api/v1/fahrschule/price-list-items").expect(401);
      });
    });

    describe("GET /price-list-items/:id", () => {
      it("should return single price list item with 200 status", async () => {
        const response = await request(app)
          .get("/api/v1/fahrschule/price-list-items/pli-1")
          .expect(200);

        expect(response.body.id).toBe("pli-1");
        expect(mockGetPriceListItem).toHaveBeenCalledTimes(1);
      });
    });

    describe("POST /price-list-items", () => {
      const validPayload = {
        price_list_id: "pl-1",
        class_id: "class-1",
        entry_type_id: "et-1",
        description: "New Item",
        main_class_price: 60,
        tax_rate_id: "tax-1",
        print_contract: true,
      };

      it("should create price list item with 201 status", async () => {
        await request(app)
          .post("/api/v1/fahrschule/price-list-items")
          .send(validPayload)
          .expect(201);

        expect(mockRegisterPriceListItem).toHaveBeenCalledTimes(1);
      });
    });

    describe("PATCH /price-list-items/:id", () => {
      it("should update price list item with 200 status", async () => {
        await request(app)
          .patch("/api/v1/fahrschule/price-list-items/pli-1")
          .send({ main_class_price: 55 })
          .expect(200);

        expect(mockUpdatePriceListItem).toHaveBeenCalledTimes(1);
      });
    });

    describe("DELETE /price-list-items", () => {
      it("should delete price list items with 200 status", async () => {
        await request(app)
          .delete("/api/v1/fahrschule/price-list-items")
          .send({ ids: ["pli-1"] })
          .expect(200);

        expect(mockDeletePriceListItems).toHaveBeenCalledTimes(1);
      });
    });
  });

  // ==========================================================================
  // PRICE LIST ENTRY TYPE ROUTES
  // ==========================================================================

  describe("Price List Entry Type Routes", () => {
    describe("GET /price-list-entry-types", () => {
      it("should return all entry types with 200 status", async () => {
        const response = await request(app)
          .get("/api/v1/fahrschule/price-list-entry-types")
          .expect(200);

        expect(Array.isArray(response.body)).toBe(true);
        expect(mockGetPriceListEntryTypes).toHaveBeenCalledTimes(1);
      });

      it("should return 401 when not authenticated", async () => {
        authenticatedAccount = null;
        await request(app).get("/api/v1/fahrschule/price-list-entry-types").expect(401);
      });
    });

    describe("POST /price-list-entry-types", () => {
      const validPayload = {
        name: "Sonderfahrt",
        description: "Spezielle Fahrten",
        category: "SPECIAL_DRIVE",
      };

      it("should create entry type with 201 status", async () => {
        await request(app)
          .post("/api/v1/fahrschule/price-list-entry-types")
          .send(validPayload)
          .expect(201);

        expect(mockRegisterPriceListEntryType).toHaveBeenCalledTimes(1);
      });
    });

    describe("PATCH /price-list-entry-types/:id", () => {
      it("should update entry type with 200 status", async () => {
        await request(app)
          .patch("/api/v1/fahrschule/price-list-entry-types/et-1")
          .send({ name: "Updated Entry Type" })
          .expect(200);

        expect(mockUpdatePriceListEntryType).toHaveBeenCalledTimes(1);
      });
    });

    describe("DELETE /price-list-entry-types/:id", () => {
      it("should delete entry type with 200 status", async () => {
        await request(app).delete("/api/v1/fahrschule/price-list-entry-types/et-1").expect(200);

        expect(mockDeletePriceListEntryType).toHaveBeenCalledTimes(1);
      });
    });
  });
});
