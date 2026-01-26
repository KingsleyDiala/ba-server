import { jest, describe, it, expect, beforeEach } from "@jest/globals";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn((fn) => fn),
}));

// Mock product service
jest.unstable_mockModule("../../../../src/services/db/standalone/productService.js", () => ({
  __esModule: true,
  getAllProductsService: jest.fn(),
  getProductService: jest.fn(),
  createProductService: jest.fn(),
  updateProductService: jest.fn(),
  deleteProductsService: jest.fn(),
  getAllCategoriesService: jest.fn(),
  getCategoryService: jest.fn(),
  createCategoryService: jest.fn(),
  updateCategoryService: jest.fn(),
  deleteCategoryService: jest.fn(),
}));

// Mock translation helpers
jest.unstable_mockModule("../../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn(() => "en"),
}));

// Import mocked services
const productService = (await import(
  "../../../../src/services/db/standalone/productService.js"
)) as any;

// Import controller functions after mocks
const {
  getProductsController,
  getProductController,
  createProductController,
  updateProductController,
  deleteProductsController,
  getCategoriesController,
  getCategoryController,
  createCategoryController,
  updateCategoryController,
  deleteCategoryController,
} = await import("../../../../src/controllers/standalone/product-controller.js");

describe("Product Controller Tests", () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  const mockProduct = {
    id: "prod-1",
    name: "Test Product",
    unit_price: 99.99,
    currency: "EUR",
    tax_rate: 0.19,
    business_id: "biz-1",
    status: "ACTIVE",
    product_type: "SERVICE",
  };

  const mockCategory = {
    id: "cat-1",
    name: "Services",
    business_id: "biz-1",
    parent_id: null,
  };

  beforeEach(() => {
    jest.clearAllMocks();

    mockReq = {
      body: {},
      params: {},
      query: {},
      headers: {},
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    mockNext = jest.fn();
  });

  // ================================================================
  // Product Controller Tests
  // ================================================================
  describe("getProductsController", () => {
    it("should return products successfully", async () => {
      mockReq.query = { business_id: "biz-1", limit: "10", offset: "0" };

      const mockResult = {
        data: [mockProduct],
        total: 1,
      };

      productService.getAllProductsService.mockResolvedValue(mockResult);

      await getProductsController(mockReq, mockRes, mockNext);

      expect(productService.getAllProductsService).toHaveBeenCalledWith(
        expect.objectContaining({
          business_id: "biz-1",
          limit: 10,
          offset: 0,
        }),
        "en"
      );

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: expect.objectContaining({
            products: [mockProduct],
            total: 1,
          }),
        })
      );
    });

    it("should return 400 if business_id is missing", async () => {
      mockReq.query = { limit: "10" };

      await getProductsController(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "business_id is required",
      });
    });

    it("should handle filters", async () => {
      mockReq.query = {
        business_id: "biz-1",
        search: "widget",
        status: "ACTIVE",
        category_id: "cat-1",
      };

      productService.getAllProductsService.mockResolvedValue({ data: [], total: 0 });

      await getProductsController(mockReq, mockRes, mockNext);

      expect(productService.getAllProductsService).toHaveBeenCalledWith(
        expect.objectContaining({
          search: "widget",
          status: "ACTIVE",
          category_id: "cat-1",
        }),
        "en"
      );
    });

    it("should call next on error", async () => {
      mockReq.query = { business_id: "biz-1" };
      const error = new Error("Database error");
      productService.getAllProductsService.mockRejectedValue(error);

      await getProductsController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe("getProductController", () => {
    it("should return a single product by ID", async () => {
      mockReq.params = { id: "prod-1" };
      mockReq.query = { business_id: "biz-1" };

      productService.getProductService.mockResolvedValue(mockProduct);

      await getProductController(mockReq, mockRes, mockNext);

      expect(productService.getProductService).toHaveBeenCalledWith("prod-1", "biz-1", "en");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockProduct,
      });
    });

    it("should return 400 if business_id is missing", async () => {
      mockReq.params = { id: "prod-1" };
      mockReq.query = {};

      await getProductController(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "business_id is required",
      });
    });

    it("should call next on error", async () => {
      mockReq.params = { id: "prod-1" };
      mockReq.query = { business_id: "biz-1" };
      const error = new Error("Not found");
      productService.getProductService.mockRejectedValue(error);

      await getProductController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe("createProductController", () => {
    it("should create a product successfully", async () => {
      mockReq.body = {
        business_id: "biz-1",
        name: "New Product",
        unit_price: 49.99,
      };

      const newProduct = { ...mockProduct, id: "prod-new", name: "New Product" };
      productService.createProductService.mockResolvedValue(newProduct);

      await createProductController(mockReq, mockRes, mockNext);

      expect(productService.createProductService).toHaveBeenCalledWith(mockReq.body, "en");
      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: newProduct,
      });
    });

    it("should call next on error", async () => {
      mockReq.body = { business_id: "biz-1", name: "New Product" };
      const error = new Error("Validation error");
      productService.createProductService.mockRejectedValue(error);

      await createProductController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe("updateProductController", () => {
    it("should update a product successfully", async () => {
      mockReq.params = { id: "prod-1" };
      mockReq.body = { business_id: "biz-1", name: "Updated Name" };

      const updatedProduct = { ...mockProduct, name: "Updated Name" };
      productService.updateProductService.mockResolvedValue(updatedProduct);

      await updateProductController(mockReq, mockRes, mockNext);

      expect(productService.updateProductService).toHaveBeenCalledWith(
        "prod-1",
        "biz-1",
        { name: "Updated Name" },
        "en"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: updatedProduct,
      });
    });

    it("should return 400 if business_id is missing", async () => {
      mockReq.params = { id: "prod-1" };
      mockReq.body = { name: "Updated Name" };

      await updateProductController(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "business_id is required",
      });
    });

    it("should call next on error", async () => {
      mockReq.params = { id: "non-existent" };
      mockReq.body = { business_id: "biz-1", name: "Updated Name" };
      const error = new Error("Not found");
      productService.updateProductService.mockRejectedValue(error);

      await updateProductController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe("deleteProductsController", () => {
    it("should delete products successfully", async () => {
      mockReq.body = { ids: ["prod-1", "prod-2"], business_id: "biz-1" };

      productService.deleteProductsService.mockResolvedValue({ count: 2 });

      await deleteProductsController(mockReq, mockRes, mockNext);

      expect(productService.deleteProductsService).toHaveBeenCalledWith(
        ["prod-1", "prod-2"],
        "biz-1",
        "en"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: { count: 2 },
      });
    });

    it("should return 400 if business_id is missing", async () => {
      mockReq.body = { ids: ["prod-1", "prod-2"] };

      await deleteProductsController(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "business_id is required",
      });
    });

    it("should call next on error", async () => {
      mockReq.body = { ids: [], business_id: "biz-1" };
      const error = new Error("IDs required");
      productService.deleteProductsService.mockRejectedValue(error);

      await deleteProductsController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  // ================================================================
  // Category Controller Tests
  // ================================================================
  describe("getCategoriesController", () => {
    it("should return categories successfully", async () => {
      mockReq.query = { business_id: "biz-1" };

      const mockCategories = [mockCategory];
      productService.getAllCategoriesService.mockResolvedValue(mockCategories);

      await getCategoriesController(mockReq, mockRes, mockNext);

      expect(productService.getAllCategoriesService).toHaveBeenCalledWith(
        { business_id: "biz-1", parent_id: undefined },
        "en"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: {
          categories: mockCategories,
          total: 1,
        },
      });
    });

    it("should filter by parent_id", async () => {
      mockReq.query = { business_id: "biz-1", parent_id: "cat-parent" };

      productService.getAllCategoriesService.mockResolvedValue([]);

      await getCategoriesController(mockReq, mockRes, mockNext);

      expect(productService.getAllCategoriesService).toHaveBeenCalledWith(
        { business_id: "biz-1", parent_id: "cat-parent" },
        "en"
      );
    });

    it("should return 400 if business_id is missing", async () => {
      mockReq.query = {};

      await getCategoriesController(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "business_id is required",
      });
    });

    it("should call next on error", async () => {
      mockReq.query = { business_id: "biz-1" };
      const error = new Error("Database error");
      productService.getAllCategoriesService.mockRejectedValue(error);

      await getCategoriesController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe("getCategoryController", () => {
    it("should return a single category by ID", async () => {
      mockReq.params = { id: "cat-1" };
      mockReq.query = { business_id: "biz-1" };

      productService.getCategoryService.mockResolvedValue(mockCategory);

      await getCategoryController(mockReq, mockRes, mockNext);

      expect(productService.getCategoryService).toHaveBeenCalledWith("cat-1", "biz-1", "en");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockCategory,
      });
    });

    it("should return 400 if business_id is missing", async () => {
      mockReq.params = { id: "cat-1" };
      mockReq.query = {};

      await getCategoryController(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "business_id is required",
      });
    });

    it("should call next on error", async () => {
      mockReq.params = { id: "cat-1" };
      mockReq.query = { business_id: "biz-1" };
      const error = new Error("Not found");
      productService.getCategoryService.mockRejectedValue(error);

      await getCategoryController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe("createCategoryController", () => {
    it("should create a category successfully", async () => {
      mockReq.body = {
        business_id: "biz-1",
        name: "New Category",
      };

      const newCategory = { ...mockCategory, id: "cat-new", name: "New Category" };
      productService.createCategoryService.mockResolvedValue(newCategory);

      await createCategoryController(mockReq, mockRes, mockNext);

      expect(productService.createCategoryService).toHaveBeenCalledWith(mockReq.body, "en");
      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: newCategory,
      });
    });

    it("should call next on error", async () => {
      mockReq.body = { business_id: "biz-1", name: "Duplicate" };
      const error = new Error("Category exists");
      productService.createCategoryService.mockRejectedValue(error);

      await createCategoryController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe("updateCategoryController", () => {
    it("should update a category successfully", async () => {
      mockReq.params = { id: "cat-1" };
      mockReq.body = { business_id: "biz-1", name: "Updated Category" };

      const updatedCategory = { ...mockCategory, name: "Updated Category" };
      productService.updateCategoryService.mockResolvedValue(updatedCategory);

      await updateCategoryController(mockReq, mockRes, mockNext);

      expect(productService.updateCategoryService).toHaveBeenCalledWith(
        "cat-1",
        "biz-1",
        { name: "Updated Category" },
        "en"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: updatedCategory,
      });
    });

    it("should return 400 if business_id is missing", async () => {
      mockReq.params = { id: "cat-1" };
      mockReq.body = { name: "Updated Category" };

      await updateCategoryController(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "business_id is required",
      });
    });

    it("should call next on error", async () => {
      mockReq.params = { id: "non-existent" };
      mockReq.body = { business_id: "biz-1", name: "Updated" };
      const error = new Error("Not found");
      productService.updateCategoryService.mockRejectedValue(error);

      await updateCategoryController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe("deleteCategoryController", () => {
    it("should delete a category successfully", async () => {
      mockReq.params = { id: "cat-1" };
      mockReq.query = { business_id: "biz-1" };

      productService.deleteCategoryService.mockResolvedValue(undefined);

      await deleteCategoryController(mockReq, mockRes, mockNext);

      expect(productService.deleteCategoryService).toHaveBeenCalledWith("cat-1", "biz-1", "en");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
      });
    });

    it("should return 400 if business_id is missing", async () => {
      mockReq.params = { id: "cat-1" };
      mockReq.query = {};

      await deleteCategoryController(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "business_id is required",
      });
    });

    it("should call next on error", async () => {
      mockReq.params = { id: "cat-1" };
      mockReq.query = { business_id: "biz-1" };
      const error = new Error("Category has products");
      productService.deleteCategoryService.mockRejectedValue(error);

      await deleteCategoryController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });
});
