/**
 * Product Routes Integration Tests
 *
 * Tests the product and category API endpoints for:
 * - Product CRUD operations
 * - Category CRUD operations
 * - Authentication and validation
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

// Mock product controllers
const mockGetProducts = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: { products: [], total: 0 } })
);
const mockGetProduct = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockCreateProduct = jest.fn((req: any, res: any) =>
  res.status(201).json({ success: true })
);
const mockUpdateProduct = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockDeleteProducts = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockGetCategories = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: { categories: [], total: 0 } })
);
const mockGetCategory = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockCreateCategory = jest.fn((req: any, res: any) =>
  res.status(201).json({ success: true })
);
const mockUpdateCategory = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockDeleteCategory = jest.fn((req: any, res: any) => res.json({ success: true }));

jest.unstable_mockModule("../../../../src/controllers/standalone/product-controller.js", () => ({
  __esModule: true,
  getProductsController: mockGetProducts,
  getProductController: mockGetProduct,
  createProductController: mockCreateProduct,
  updateProductController: mockUpdateProduct,
  deleteProductsController: mockDeleteProducts,
  getCategoriesController: mockGetCategories,
  getCategoryController: mockGetCategory,
  createCategoryController: mockCreateCategory,
  updateCategoryController: mockUpdateCategory,
  deleteCategoryController: mockDeleteCategory,
}));

// Mock validators
jest.unstable_mockModule(
  "../../../../src/middleware/validators/fahrschule/validateExactFields.js",
  () => ({
    __esModule: true,
    default: jest.fn(() => (req: any, res: any, next: any) => next()),
  })
);

jest.unstable_mockModule(
  "../../../../src/middleware/validators/standalone/product-validation.js",
  () => ({
    __esModule: true,
    createProductValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    updateProductValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    deleteProductsValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    createCategoryValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    updateCategoryValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
  })
);

// Control flags for middleware behavior
let shouldAuthenticate = true;

// Mock account auth middleware
const mockAuthenticateAccount = jest.fn((req: any, res: any, next: any) => {
  if (!shouldAuthenticate) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }
  req.account = {
    id: "account-123",
    entity_type: "ADMIN",
    entity_id: "admin-123",
  };
  next();
});

jest.unstable_mockModule("../../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: mockAuthenticateAccount,
}));

describe("Product Routes Integration Tests", () => {
  let app: express.Express;
  let productRoutes: any;

  beforeAll(async () => {
    // Import route after mocks are set up
    const routeModule = await import("../../../../src/routes/standalone/product-routes.js");
    productRoutes = routeModule.default;

    // Set up Express app
    app = express();
    app.use(express.json());
    app.use("/api/v1/standalone/products", productRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldAuthenticate = true;
  });

  describe("Authentication", () => {
    it("should return 401 for unauthenticated requests", async () => {
      shouldAuthenticate = false;

      await request(app).get("/api/v1/standalone/products").expect(401);
    });

    it("should allow authenticated requests", async () => {
      mockGetProducts.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { products: [], total: 0 } });
      });

      const response = await request(app)
        .get("/api/v1/standalone/products?business_id=business-123")
        .expect(200);

      expect(response.body.success).toBe(true);
    });
  });

  // ============================================================
  // Product Tests
  // ============================================================

  describe("GET /products", () => {
    it("should get all products for a business", async () => {
      const mockData = {
        products: [
          {
            id: "product-1",
            name: "Fahrstunde",
            unit_price: 5500,
            product_type: "SERVICE",
          },
          {
            id: "product-2",
            name: "Lehrmaterial",
            unit_price: 2500,
            product_type: "PHYSICAL",
          },
        ],
        total: 2,
        page: 1,
        limit: 50,
      };
      mockGetProducts.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app)
        .get("/api/v1/standalone/products?business_id=business-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.products).toHaveLength(2);
      expect(response.body.data.total).toBe(2);
      expect(mockGetProducts).toHaveBeenCalled();
    });

    it("should return 400 when business_id is missing", async () => {
      mockGetProducts.mockImplementation((req: any, res: any) => {
        if (!req.query.business_id) {
          return res.status(400).json({ success: false, message: "business_id is required" });
        }
        res.json({ success: true, data: { products: [], total: 0 } });
      });

      const response = await request(app).get("/api/v1/standalone/products").expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe("business_id is required");
    });

    it("should support search query parameter", async () => {
      mockGetProducts.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { products: [] }, query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/standalone/products?business_id=business-123&search=Fahrstunde")
        .expect(200);

      expect(response.body.query.search).toBe("Fahrstunde");
    });

    it("should support status filter", async () => {
      mockGetProducts.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { products: [] }, query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/standalone/products?business_id=business-123&status=ACTIVE")
        .expect(200);

      expect(response.body.query.status).toBe("ACTIVE");
    });

    it("should support category_id filter", async () => {
      mockGetProducts.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { products: [] }, query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/standalone/products?business_id=business-123&category_id=category-123")
        .expect(200);

      expect(response.body.query.category_id).toBe("category-123");
    });

    it("should support pagination parameters", async () => {
      mockGetProducts.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { products: [], total: 100, page: 2, limit: 10 },
          query: req.query,
        });
      });

      const response = await request(app)
        .get("/api/v1/standalone/products?business_id=business-123&page=2&limit=10")
        .expect(200);

      expect(response.body.query.page).toBe("2");
      expect(response.body.query.limit).toBe("10");
    });
  });

  describe("GET /products/:id", () => {
    it("should get a single product", async () => {
      const mockProduct = {
        id: "product-123",
        business_id: "business-123",
        name: "Fahrstunde",
        description: "45 Minuten Fahrstunde",
        unit_price: 5500,
        currency: "EUR",
        tax_rate: 19,
        sku: "FS-001",
        unit: "Stück",
        product_type: "SERVICE",
        status: "ACTIVE",
      };
      mockGetProduct.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockProduct });
      });

      const response = await request(app)
        .get("/api/v1/standalone/products/product-123?business_id=business-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe("product-123");
      expect(response.body.data.name).toBe("Fahrstunde");
      expect(mockGetProduct).toHaveBeenCalled();
    });

    it("should return 400 when business_id is missing", async () => {
      mockGetProduct.mockImplementation((req: any, res: any) => {
        if (!req.query.business_id) {
          return res.status(400).json({ success: false, message: "business_id is required" });
        }
        res.json({ success: true, data: {} });
      });

      const response = await request(app)
        .get("/api/v1/standalone/products/product-123")
        .expect(400);

      expect(response.body.success).toBe(false);
    });

    it("should return 404 for non-existent product", async () => {
      mockGetProduct.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "Product not found" });
      });

      const response = await request(app)
        .get("/api/v1/standalone/products/non-existent?business_id=business-123")
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe("POST /products", () => {
    it("should create a new product", async () => {
      const productData = {
        business_id: "business-123",
        name: "Neue Fahrstunde",
        description: "60 Minuten Fahrstunde",
        unit_price: 6500,
        currency: "EUR",
        tax_rate: 19,
        product_type: "SERVICE",
      };

      const mockCreated = { id: "product-new", ...productData, status: "ACTIVE" };
      mockCreateProduct.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: mockCreated });
      });

      const response = await request(app)
        .post("/api/v1/standalone/products")
        .send(productData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe("Neue Fahrstunde");
      expect(mockCreateProduct).toHaveBeenCalled();
    });

    it("should create recurring product", async () => {
      const productData = {
        business_id: "business-123",
        name: "Monatliches Abo",
        unit_price: 9900,
        product_type: "SERVICE",
        is_recurring: true,
        default_frequency: "MONTHLY",
      };

      mockCreateProduct.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: { id: "product-new", ...productData } });
      });

      const response = await request(app)
        .post("/api/v1/standalone/products")
        .send(productData)
        .expect(201);

      expect(response.body.data.is_recurring).toBe(true);
      expect(response.body.data.default_frequency).toBe("MONTHLY");
    });

    it("should create product with all optional fields", async () => {
      const productData = {
        business_id: "business-123",
        name: "Complete Product",
        description: "A fully configured product",
        unit_price: 12500,
        currency: "EUR",
        tax_rate: 19,
        sku: "CP-001",
        unit: "Stück",
        category_id: "category-123",
        product_type: "PHYSICAL",
        is_recurring: false,
      };

      mockCreateProduct.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: { id: "product-new", ...productData } });
      });

      const response = await request(app)
        .post("/api/v1/standalone/products")
        .send(productData)
        .expect(201);

      expect(response.body.data.sku).toBe("CP-001");
      expect(response.body.data.category_id).toBe("category-123");
    });
  });

  describe("PATCH /products/:id", () => {
    it("should update a product", async () => {
      const updateData = { business_id: "business-123", name: "Updated Product", unit_price: 7000 };
      mockUpdateProduct.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "product-123", ...updateData } });
      });

      const response = await request(app)
        .patch("/api/v1/standalone/products/product-123")
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe("Updated Product");
      expect(mockUpdateProduct).toHaveBeenCalled();
    });

    it("should update product status", async () => {
      const updateData = { business_id: "business-123", status: "INACTIVE" };
      mockUpdateProduct.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "product-123", status: "INACTIVE" } });
      });

      const response = await request(app)
        .patch("/api/v1/standalone/products/product-123")
        .send(updateData)
        .expect(200);

      expect(response.body.data.status).toBe("INACTIVE");
    });

    it("should return 400 when business_id is missing", async () => {
      mockUpdateProduct.mockImplementation((req: any, res: any) => {
        if (!req.body.business_id) {
          return res.status(400).json({ success: false, message: "business_id is required" });
        }
        res.json({ success: true, data: {} });
      });

      const response = await request(app)
        .patch("/api/v1/standalone/products/product-123")
        .send({ name: "Test" })
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe("DELETE /products", () => {
    it("should delete products by IDs", async () => {
      mockDeleteProducts.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { count: 2 } });
      });

      const response = await request(app)
        .delete("/api/v1/standalone/products")
        .send({ ids: ["product-1", "product-2"], business_id: "business-123" })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.count).toBe(2);
      expect(mockDeleteProducts).toHaveBeenCalled();
    });

    it("should return 400 when business_id is missing", async () => {
      mockDeleteProducts.mockImplementation((req: any, res: any) => {
        if (!req.body.business_id) {
          return res.status(400).json({ success: false, message: "business_id is required" });
        }
        res.json({ success: true, data: { count: 0 } });
      });

      const response = await request(app)
        .delete("/api/v1/standalone/products")
        .send({ ids: ["product-1"] })
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  // ============================================================
  // Category Tests
  // ============================================================

  describe("GET /products/categories", () => {
    it("should get all categories for a business", async () => {
      const mockData = {
        categories: [
          { id: "category-1", name: "Fahrstunden", description: "Alle Fahrstunden" },
          { id: "category-2", name: "Lehrmaterial", description: "Bücher und Videos" },
        ],
        total: 2,
      };
      mockGetCategories.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app)
        .get("/api/v1/standalone/products/categories?business_id=business-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.categories).toHaveLength(2);
      expect(mockGetCategories).toHaveBeenCalled();
    });

    it("should return 400 when business_id is missing", async () => {
      mockGetCategories.mockImplementation((req: any, res: any) => {
        if (!req.query.business_id) {
          return res.status(400).json({ success: false, message: "business_id is required" });
        }
        res.json({ success: true, data: { categories: [], total: 0 } });
      });

      const response = await request(app)
        .get("/api/v1/standalone/products/categories")
        .expect(400);

      expect(response.body.success).toBe(false);
    });

    it("should support parent_id filter for subcategories", async () => {
      mockGetCategories.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { categories: [] }, query: req.query });
      });

      const response = await request(app)
        .get(
          "/api/v1/standalone/products/categories?business_id=business-123&parent_id=category-parent"
        )
        .expect(200);

      expect(response.body.query.parent_id).toBe("category-parent");
    });
  });

  describe("GET /products/categories/:id", () => {
    it("should get a single category", async () => {
      const mockCategory = {
        id: "category-123",
        business_id: "business-123",
        name: "Fahrstunden",
        description: "Alle Arten von Fahrstunden",
        parent_id: null,
      };
      mockGetCategory.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockCategory });
      });

      const response = await request(app)
        .get("/api/v1/standalone/products/categories/category-123?business_id=business-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe("category-123");
      expect(response.body.data.name).toBe("Fahrstunden");
      expect(mockGetCategory).toHaveBeenCalled();
    });

    it("should return 400 when business_id is missing", async () => {
      mockGetCategory.mockImplementation((req: any, res: any) => {
        if (!req.query.business_id) {
          return res.status(400).json({ success: false, message: "business_id is required" });
        }
        res.json({ success: true, data: {} });
      });

      const response = await request(app)
        .get("/api/v1/standalone/products/categories/category-123")
        .expect(400);

      expect(response.body.success).toBe(false);
    });

    it("should return 404 for non-existent category", async () => {
      mockGetCategory.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "Category not found" });
      });

      const response = await request(app)
        .get("/api/v1/standalone/products/categories/non-existent?business_id=business-123")
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe("POST /products/categories", () => {
    it("should create a new category", async () => {
      const categoryData = {
        business_id: "business-123",
        name: "Neue Kategorie",
        description: "Eine neue Produktkategorie",
      };

      const mockCreated = { id: "category-new", ...categoryData };
      mockCreateCategory.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: mockCreated });
      });

      const response = await request(app)
        .post("/api/v1/standalone/products/categories")
        .send(categoryData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe("Neue Kategorie");
      expect(mockCreateCategory).toHaveBeenCalled();
    });

    it("should create subcategory with parent_id", async () => {
      const categoryData = {
        business_id: "business-123",
        name: "Unterkategorie",
        description: "Eine Unterkategorie",
        parent_id: "category-parent",
      };

      mockCreateCategory.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: { id: "category-new", ...categoryData } });
      });

      const response = await request(app)
        .post("/api/v1/standalone/products/categories")
        .send(categoryData)
        .expect(201);

      expect(response.body.data.parent_id).toBe("category-parent");
    });
  });

  describe("PATCH /products/categories/:id", () => {
    it("should update a category", async () => {
      const updateData = {
        business_id: "business-123",
        name: "Updated Category",
        description: "Updated description",
      };
      mockUpdateCategory.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "category-123", ...updateData } });
      });

      const response = await request(app)
        .patch("/api/v1/standalone/products/categories/category-123")
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe("Updated Category");
      expect(mockUpdateCategory).toHaveBeenCalled();
    });

    it("should return 400 when business_id is missing", async () => {
      mockUpdateCategory.mockImplementation((req: any, res: any) => {
        if (!req.body.business_id) {
          return res.status(400).json({ success: false, message: "business_id is required" });
        }
        res.json({ success: true, data: {} });
      });

      const response = await request(app)
        .patch("/api/v1/standalone/products/categories/category-123")
        .send({ name: "Test" })
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe("DELETE /products/categories/:id", () => {
    it("should delete a category", async () => {
      mockDeleteCategory.mockImplementation((req: any, res: any) => {
        res.json({ success: true });
      });

      const response = await request(app)
        .delete("/api/v1/standalone/products/categories/category-123?business_id=business-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockDeleteCategory).toHaveBeenCalled();
    });

    it("should return 400 when business_id is missing", async () => {
      mockDeleteCategory.mockImplementation((req: any, res: any) => {
        if (!req.query.business_id) {
          return res.status(400).json({ success: false, message: "business_id is required" });
        }
        res.json({ success: true });
      });

      const response = await request(app)
        .delete("/api/v1/standalone/products/categories/category-123")
        .expect(400);

      expect(response.body.success).toBe(false);
    });

    it("should return 404 for non-existent category", async () => {
      mockDeleteCategory.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "Category not found" });
      });

      const response = await request(app)
        .delete("/api/v1/standalone/products/categories/non-existent?business_id=business-123")
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe("Route Parameter Validation", () => {
    it("should pass product ID correctly to controller", async () => {
      mockGetProduct.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .get("/api/v1/standalone/products/test-product-id?business_id=business-123")
        .expect(200);

      expect(response.body.params.id).toBe("test-product-id");
    });

    it("should pass category ID correctly to controller", async () => {
      mockGetCategory.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .get("/api/v1/standalone/products/categories/test-category-id?business_id=business-123")
        .expect(200);

      expect(response.body.params.id).toBe("test-category-id");
    });
  });

  describe("Response Format", () => {
    it("should return consistent success response format for products", async () => {
      mockGetProducts.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { products: [], total: 0, page: 1, limit: 50 },
        });
      });

      const response = await request(app)
        .get("/api/v1/standalone/products?business_id=business-123")
        .expect(200);

      expect(response.body).toHaveProperty("success");
      expect(response.body).toHaveProperty("data");
    });

    it("should return consistent success response format for categories", async () => {
      mockGetCategories.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { categories: [], total: 0 },
        });
      });

      const response = await request(app)
        .get("/api/v1/standalone/products/categories?business_id=business-123")
        .expect(200);

      expect(response.body).toHaveProperty("success");
      expect(response.body).toHaveProperty("data");
    });

    it("should return consistent error response format", async () => {
      shouldAuthenticate = false;

      const response = await request(app).get("/api/v1/standalone/products").expect(401);

      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });
  });

  describe("Authentication for All Endpoints", () => {
    it("should return 401 for unauthenticated GET /products/:id", async () => {
      shouldAuthenticate = false;
      await request(app).get("/api/v1/standalone/products/product-123").expect(401);
    });

    it("should return 401 for unauthenticated POST /products", async () => {
      shouldAuthenticate = false;
      await request(app).post("/api/v1/standalone/products").send({}).expect(401);
    });

    it("should return 401 for unauthenticated PATCH /products/:id", async () => {
      shouldAuthenticate = false;
      await request(app).patch("/api/v1/standalone/products/product-123").send({}).expect(401);
    });

    it("should return 401 for unauthenticated DELETE /products", async () => {
      shouldAuthenticate = false;
      await request(app).delete("/api/v1/standalone/products").send({ ids: [] }).expect(401);
    });

    it("should return 401 for unauthenticated GET /products/categories", async () => {
      shouldAuthenticate = false;
      await request(app).get("/api/v1/standalone/products/categories").expect(401);
    });

    it("should return 401 for unauthenticated GET /products/categories/:id", async () => {
      shouldAuthenticate = false;
      await request(app).get("/api/v1/standalone/products/categories/category-123").expect(401);
    });

    it("should return 401 for unauthenticated POST /products/categories", async () => {
      shouldAuthenticate = false;
      await request(app).post("/api/v1/standalone/products/categories").send({}).expect(401);
    });

    it("should return 401 for unauthenticated PATCH /products/categories/:id", async () => {
      shouldAuthenticate = false;
      await request(app)
        .patch("/api/v1/standalone/products/categories/category-123")
        .send({})
        .expect(401);
    });

    it("should return 401 for unauthenticated DELETE /products/categories/:id", async () => {
      shouldAuthenticate = false;
      await request(app)
        .delete("/api/v1/standalone/products/categories/category-123")
        .expect(401);
    });
  });

  describe("Middleware Execution Order", () => {
    it("should call authentication middleware before controller", async () => {
      shouldAuthenticate = false;

      await request(app).get("/api/v1/standalone/products").expect(401);

      expect(mockAuthenticateAccount).toHaveBeenCalled();
      expect(mockGetProducts).not.toHaveBeenCalled();
    });
  });
});
